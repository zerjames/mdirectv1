package com.muamalat.mdirect.repository.user;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static org.jooq.impl.DSL.*;

import com.muamalat.mdirect.model.user.*;
import java.util.*;
import org.jooq.DSLContext;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {
  private final DSLContext dsl;

  public UserRepository(DSLContext dsl) {
    this.dsl = dsl;
  }

  private UserAccount account(org.jooq.Record r) {
    return new UserAccount(
        r.get(USERS.ID),
        r.get(USERS.USERNAME),
        r.get(USERS.SALES_ACCOUNT),
        r.get(USERS.FULL_NAME),
        r.get(USERS.PASSWORD_HASH),
        r.get(USERS.AVATAR_OBJECT_KEY),
        Boolean.TRUE.equals(r.get(USERS.IS_ACTIVE)));
  }

  public Optional<UserAccount> activeByIdentifier(String identifier) {
    var rows =
        dsl.selectFrom(USERS)
            .where(
                USERS
                    .IS_ACTIVE
                    .isTrue()
                    .and(
                        lower(USERS.USERNAME)
                            .eq(identifier.toLowerCase(Locale.ROOT))
                            .or(
                                lower(USERS.SALES_ACCOUNT)
                                    .eq(identifier.toLowerCase(Locale.ROOT)))))
            .limit(2)
            .fetch(this::account);
    return rows.size() == 1 ? Optional.of(rows.getFirst()) : Optional.empty();
  }

  public Optional<UserAccount> active(UUID id) {
    return dsl.selectFrom(USERS)
        .where(USERS.ID.eq(id).and(USERS.IS_ACTIVE.isTrue()))
        .fetchOptional(this::account);
  }

  public Map<UUID, UserAccount> active(Collection<UUID> ids) {
    if (ids.isEmpty()) return Map.of();
    var result = new LinkedHashMap<UUID, UserAccount>();
    dsl.selectFrom(USERS)
        .where(USERS.ID.in(ids).and(USERS.IS_ACTIVE.isTrue()))
        .orderBy(USERS.FULL_NAME, USERS.ID)
        .fetch(this::account)
        .forEach(u -> result.put(u.id(), u));
    return result;
  }

  public List<UUID> activeIds() {
    return dsl.select(USERS.ID).from(USERS).where(USERS.IS_ACTIVE.isTrue()).fetch(USERS.ID);
  }

  public Optional<UUID> resolveKey(String key) {
    try {
      UUID id = UUID.fromString(key);
      if (active(id).isPresent()) return Optional.of(id);
    } catch (IllegalArgumentException ignored) {
    }
    return activeByIdentifier(key).map(UserAccount::id);
  }

  public Map<UUID, List<String>> roles(Collection<UUID> ids) {
    return dsl.select(USER_ROLES.USER_ID, ROLES.CODE)
        .from(USER_ROLES)
        .join(ROLES)
        .on(ROLES.ID.eq(USER_ROLES.ROLE_ID))
        .where(USER_ROLES.USER_ID.in(ids).and(ROLES.IS_ACTIVE.isTrue()))
        .orderBy(ROLES.CODE)
        .fetchGroups(USER_ROLES.USER_ID, ROLES.CODE);
  }

  public Map<UUID, List<Target>> targets(Collection<UUID> ids) {
    return dsl.select(
            USER_TARGETS.USER_ID,
            TARGETS.ID,
            TARGETS.NAME,
            TARGETS.TARGET_VALUE,
            TARGETS.DESCRIPTION)
        .from(USER_TARGETS)
        .join(TARGETS)
        .on(TARGETS.ID.eq(USER_TARGETS.TARGET_ID))
        .where(USER_TARGETS.USER_ID.in(ids).and(TARGETS.IS_ACTIVE.isTrue()))
        .orderBy(TARGETS.NAME)
        .fetchGroups(
            r -> r.get(USER_TARGETS.USER_ID),
            r ->
                new Target(
                    r.get(TARGETS.ID),
                    r.get(TARGETS.NAME),
                    r.get(TARGETS.TARGET_VALUE),
                    r.get(TARGETS.DESCRIPTION)));
  }

  public Map<UUID, Integer> unread(Collection<UUID> ids) {
    return dsl.select(CONTENT_DELIVERIES.USER_ID, count())
        .from(CONTENT_DELIVERIES)
        .where(CONTENT_DELIVERIES.USER_ID.in(ids).and(CONTENT_DELIVERIES.IS_READ.isFalse()))
        .groupBy(CONTENT_DELIVERIES.USER_ID)
        .fetchMap(CONTENT_DELIVERIES.USER_ID, count());
  }
}
