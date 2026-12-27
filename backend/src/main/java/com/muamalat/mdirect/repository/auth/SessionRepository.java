package com.muamalat.mdirect.repository.auth;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static org.jooq.impl.DSL.*;

import java.time.*;
import java.util.UUID;
import org.jooq.DSLContext;
import org.springframework.stereotype.Repository;

@Repository
public class SessionRepository {
  private final DSLContext dsl;

  public SessionRepository(DSLContext dsl) {
    this.dsl = dsl;
  }

  public void create(UUID user, String hash, Instant now, Instant expires) {
    dsl.insertInto(LOGINS)
        .set(LOGINS.USER_ID, user)
        .set(LOGINS.SESSION_TOKEN_HASH, hash)
        .set(LOGINS.LOGGED_IN_AT, now.atOffset(ZoneOffset.UTC))
        .set(LOGINS.EXPIRES_AT, expires.atOffset(ZoneOffset.UTC))
        .set(LOGINS.LAST_SEEN_AT, now.atOffset(ZoneOffset.UTC))
        .execute();
  }

  public boolean validateAndTouch(UUID user, String hash, Instant now) {
    return dsl.update(LOGINS)
            .set(LOGINS.LAST_SEEN_AT, now.atOffset(ZoneOffset.UTC))
            .where(
                LOGINS
                    .USER_ID
                    .eq(user)
                    .and(LOGINS.SESSION_TOKEN_HASH.eq(hash))
                    .and(LOGINS.LOGGED_OUT_AT.isNull())
                    .and(LOGINS.REVOKED_AT.isNull())
                    .and(LOGINS.EXPIRES_AT.gt(now.atOffset(ZoneOffset.UTC)))
                    .and(
                        exists(
                            selectOne()
                                .from(USERS)
                                .where(USERS.ID.eq(user).and(USERS.IS_ACTIVE.isTrue())))))
            .execute()
        > 0;
  }

  public void logout(UUID user, String hash, Instant now) {
    dsl.update(LOGINS)
        .set(LOGINS.LOGGED_OUT_AT, now.atOffset(ZoneOffset.UTC))
        .where(
            LOGINS
                .USER_ID
                .eq(user)
                .and(LOGINS.SESSION_TOKEN_HASH.eq(hash))
                .and(LOGINS.LOGGED_OUT_AT.isNull()))
        .execute();
  }
}
