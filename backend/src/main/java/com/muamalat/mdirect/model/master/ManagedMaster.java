package com.muamalat.mdirect.model.master;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import com.muamalat.mdirect.exception.BusinessException;
import org.jooq.Table;

public enum ManagedMaster {
  CUSTOMER_CATEGORIES("customer-categories", com.muamalat.mdirect.jooq.generated.Tables.CUSTOMER_CATEGORIES),
  SEGMENTS("segments", com.muamalat.mdirect.jooq.generated.Tables.SEGMENTS),
  PRODUCTS("products", com.muamalat.mdirect.jooq.generated.Tables.PRODUCTS),
  LEAD_TYPES("lead-types", com.muamalat.mdirect.jooq.generated.Tables.LEAD_TYPES),
  STATUS_CLASSES("status-classes", com.muamalat.mdirect.jooq.generated.Tables.STATUS_CLASSES),
  STATUSES("statuses", com.muamalat.mdirect.jooq.generated.Tables.STATUSES),
  ACTIVITY_TYPES("activity-types", com.muamalat.mdirect.jooq.generated.Tables.ACTIVITY_TYPES),
  LEAD_EVENT_TYPES("lead-event-types", com.muamalat.mdirect.jooq.generated.Tables.LEAD_EVENT_TYPES),
  WORK_MODES("work-modes", com.muamalat.mdirect.jooq.generated.Tables.WORK_MODES),
  LEAVE_TYPES("leave-types", com.muamalat.mdirect.jooq.generated.Tables.LEAVE_TYPES),
  LEAVE_STATUSES("leave-statuses", com.muamalat.mdirect.jooq.generated.Tables.LEAVE_STATUSES),
  CONTENT_TYPES("content-types", com.muamalat.mdirect.jooq.generated.Tables.CONTENT_TYPES),
  CONTENT_CATEGORIES("content-categories", com.muamalat.mdirect.jooq.generated.Tables.CONTENT_CATEGORIES),
  ROLES("roles", com.muamalat.mdirect.jooq.generated.Tables.ROLES);

  public final String path;
  public final Table<?> table;
  ManagedMaster(String path, Table<?> table) { this.path = path; this.table = table; }
  public static ManagedMaster parse(String path) {
    for (var value : values()) if (value.path.equals(path)) return value;
    throw BusinessException.notFound("Jenis master tidak ditemukan.");
  }
}
