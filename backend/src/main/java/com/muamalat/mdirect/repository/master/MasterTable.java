package com.muamalat.mdirect.repository.master;

import static com.muamalat.mdirect.jooq.generated.Tables.*;

import java.util.UUID;
import org.jooq.Field;
import org.jooq.Table;

public enum MasterTable {
  CUSTOMER_CATEGORY(CUSTOMER_CATEGORIES),
  SEGMENT(SEGMENTS),
  PRODUCT(PRODUCTS),
  LEAD_TYPE(LEAD_TYPES),
  STATUS(STATUSES),
  ACTIVITY_TYPE(ACTIVITY_TYPES),
  EVENT_TYPE(LEAD_EVENT_TYPES),
  WORK_MODE(WORK_MODES),
  LEAVE_TYPE(LEAVE_TYPES),
  LEAVE_STATUS(LEAVE_STATUSES);
  private final Table<?> table;

  MasterTable(Table<?> table) {
    this.table = table;
  }

  public Table<?> table() {
    return table;
  }

  public Field<UUID> id() {
    return table.field("id", UUID.class);
  }

  public Field<String> code() {
    return table.field("code", String.class);
  }

  public Field<String> nameField() {
    return table.field("name", String.class);
  }

  public Field<Boolean> active() {
    return table.field("is_active", Boolean.class);
  }
}
