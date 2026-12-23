package com.muamalat.mdirect.repository.lead;

import static com.muamalat.mdirect.repository.JdbcRows.*;

import com.muamalat.mdirect.model.activity.ActivityView;
import com.muamalat.mdirect.model.lead.*;
import java.sql.*;

final class LeadRows {
  private LeadRows() {}

  static LeadView lead(ResultSet r, int index) throws SQLException {
    return new LeadView(
        uuid(r, "leadId"),
        uuid(r, "customerId"),
        r.getString("referenceNo"),
        r.getString("clientName"),
        r.getString("customerCategory"),
        r.getString("customerCategoryCode"),
        r.getString("leadsType"),
        r.getString("leadTypeCode"),
        r.getString("segment"),
        r.getString("segmentCode"),
        r.getString("product"),
        r.getString("productCode"),
        uuid(r, "unitId"),
        r.getString("unitCode"),
        r.getString("unitName"),
        r.getString("unitRegion"),
        r.getBigDecimal("amount"),
        r.getString("currencyCode"),
        r.getString("status"),
        r.getString("statusClassCode"),
        r.getString("statusCode"),
        r.getString("statusName"),
        date(r, "dueDate"),
        date(r, "expiredDate"),
        instant(r, "closedAt"),
        r.getString("remarks"),
        uuid(r, "ownerUserId"),
        r.getString("ownerSalesAccount"),
        r.getString("ownerName"),
        r.getBoolean("actionedToday"),
        r.getString("lastVisitLocation"),
        decimal(r, "lastVisitLat"),
        decimal(r, "lastVisitLng"),
        r.getString("lastActivitySummary"),
        r.getInt("photoCount"),
        r.getInt("commentCount"),
        r.getString("closedResult"),
        instant(r, "createdAt"),
        r.getBoolean("isOverdue"),
        r.getBoolean("isClosedBySystem"));
  }

  static ActivityView activity(ResultSet r, int index) throws SQLException {
    return new ActivityView(
        uuid(r, "leadActivityId"),
        uuid(r, "leadId"),
        r.getString("actorNik"),
        r.getString("actorName"),
        r.getString("activityTypeCode"),
        r.getString("activityType"),
        r.getString("statusCode"),
        r.getString("activityResult"),
        r.getString("statusAfter"),
        r.getString("statusClassCode"),
        date(r, "nextActionDate"),
        r.getString("remarks"),
        strings(r, "photoKeys"),
        r.getString("visitLocation"),
        decimal(r, "visitLat"),
        decimal(r, "visitLng"),
        instant(r, "occurredAt"),
        instant(r, "createdAt"));
  }

  static LeadEventView event(ResultSet r, int index) throws SQLException {
    return new LeadEventView(
        uuid(r, "eventId"),
        uuid(r, "leadId"),
        r.getString("eventTypeCode"),
        r.getString("eventTypeName"),
        r.getString("actorNik"),
        r.getString("actorName"),
        r.getString("previousOwnerName"),
        r.getString("previousOwnerSalesAccount"),
        r.getString("newOwnerName"),
        r.getString("newOwnerSalesAccount"),
        r.getString("newStatusName"),
        r.getString("statusAfter"),
        r.getString("remarks"),
        instant(r, "occurredAt"),
        instant(r, "createdAt"));
  }

  static CommentView comment(ResultSet r, int index) throws SQLException {
    return new CommentView(
        uuid(r, "leadCommentId"),
        uuid(r, "leadId"),
        r.getString("authorNik"),
        r.getString("authorName"),
        r.getString("authorRole"),
        r.getString("commentText"),
        instant(r, "createdAt"));
  }
}
