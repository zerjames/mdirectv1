package com.muamalat.mdirect.repository.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static org.jooq.impl.DSL.*;

import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.exception.BusinessException;
import java.util.*;
import org.jooq.*;
import org.springframework.stereotype.Repository;

/** Tables and writable fields are supplied by services, never by an HTTP field/table name. */
@Repository
public class AdminRepository {
  private final DSLContext dsl;

  public AdminRepository(DSLContext dsl) { this.dsl = dsl; }

  public static Map<Field<?>, Object> values(Object... pairs) {
    var values = new LinkedHashMap<Field<?>, Object>();
    for (int i = 0; i < pairs.length; i += 2) values.put((Field<?>) pairs[i], pairs[i + 1]);
    return values;
  }

  private Field<UUID> id(Table<?> table) { return table.field("id", UUID.class); }

  public org.jooq.Record lock(Table<?> table, UUID key) {
    return dsl.selectFrom(table).where(id(table).eq(key)).forUpdate().fetchOptional()
        .orElseThrow(() -> BusinessException.notFound("Data tidak ditemukan."));
  }

  public AdminRecordResponse get(Table<?> table, UUID key) {
    return dsl.selectFrom(table).where(id(table).eq(key)).fetchOptional().map(this::response)
        .orElseThrow(() -> BusinessException.notFound("Data tidak ditemukan."));
  }

  public List<AdminRecordResponse> list(Table<?> table, Condition condition, int offset, int limit) {
    if (offset < 0 || limit < 1 || limit > 200)
      throw BusinessException.badRequest("offset >= 0; limit antara 1 dan 200.");
    return dsl.selectFrom(table).where(condition).orderBy(id(table)).limit(limit).offset(offset)
        .fetch(this::response);
  }

  public AdminRecordResponse create(Table<?> table, Map<Field<?>, Object> values) {
    return response(dsl.insertInto(table).set(values).returning().fetchOne());
  }

  public AdminRecordResponse update(Table<?> table, UUID key, Map<Field<?>, Object> values) {
    var row = dsl.update(table).set(values).where(id(table).eq(key)).returning().fetchOne();
    if (row == null) throw BusinessException.notFound("Data tidak ditemukan.");
    return response(row);
  }

  public void delete(Table<?> table, UUID key) {
    if (dsl.deleteFrom(table).where(id(table).eq(key)).execute() == 0)
      throw BusinessException.notFound("Data tidak ditemukan.");
  }

  public AdminRecordResponse response(org.jooq.Record row) {
    var data = new LinkedHashMap<String, Object>();
    for (var field : row.fields()) {
      String name = field.getName();
      if (Set.of("id", "password_hash", "session_token_hash").contains(name)) continue;
      var parts = name.split("_");
      var camel = new StringBuilder(parts[0]);
      for (int i = 1; i < parts.length; i++)
        camel.append(Character.toUpperCase(parts[i].charAt(0))).append(parts[i].substring(1));
      data.put(camel.toString(), row.get(field));
    }
    return new AdminRecordResponse(row.get("id", UUID.class), data);
  }

  public void replaceLinks(Table<?> table, Field<UUID> ownerField, UUID owner,
      Field<UUID> targetField, Set<UUID> targets) {
    dsl.deleteFrom(table).where(ownerField.eq(owner).and(targetField.notIn(targets))).execute();
    for (UUID target : targets)
      dsl.insertInto(table).set(ownerField, owner).set(targetField, target)
          .onConflictDoNothing().execute();
  }

  public Set<UUID> links(Table<?> table, Field<UUID> ownerField, UUID owner, Field<UUID> targetField) {
    return Set.copyOf(dsl.select(targetField).from(table).where(ownerField.eq(owner)).fetch(targetField));
  }
}
