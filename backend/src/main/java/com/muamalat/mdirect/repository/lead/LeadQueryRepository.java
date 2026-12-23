package com.muamalat.mdirect.repository.lead;

import com.muamalat.mdirect.model.activity.ActivityView;
import com.muamalat.mdirect.model.lead.*;
import com.muamalat.mdirect.model.organization.AccessScope;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class LeadQueryRepository {
  private final NamedParameterJdbcTemplate jdbc;
  private static final String BASE_SQL =
      """
SELECT l.id::text AS "leadId",
       c.id::text AS "customerId",
       c.reference_no AS "referenceNo",
       c.name AS "clientName",
       cc.name AS "customerCategory",
       cc.code AS "customerCategoryCode",
       lt.name AS "leadsType",
       lt.code AS "leadTypeCode",


       seg.name AS "segment",
       seg.code AS "segmentCode",
       p.name AS "product",
       p.code AS "productCode",
       ou.id::text AS "unitId",
       ou.code AS "unitCode",
       ou.name AS "unitName",
       ou.region AS "unitRegion",
       l.amount,
       l.currency_code AS "currencyCode",
       CASE sc.code
           WHEN 'CLOSED' THEN 'Closed'
           WHEN 'PENDING' THEN 'Pending'
           ELSE 'Open'
       END AS "status",
       sc.code AS "statusClassCode",
       st.code AS "statusCode",
       st.name AS "statusName",
       l.due_date::text AS "dueDate",
       l.expired_date::text AS "expiredDate",
       l.closed_at AS "closedAt",
       COALESCE(l.remarks, '') AS "remarks",
       u.id::text AS "ownerUserId",
       u.sales_account AS "ownerSalesAccount",
       u.full_name AS "ownerName",
       EXISTS (
           SELECT 1
           FROM lead_activities la_t
           JOIN activities a_t ON a_t.id = la_t.activity_id
           WHERE la_t.lead_id = l.id
             AND (a_t.occurred_at AT TIME ZONE 'Asia/Jakarta')::date = :today
       ) AS "actionedToday",
       vis.location_address AS "lastVisitLocation",
       vis.latitude::double precision AS "lastVisitLat",
       vis.longitude::double precision AS "lastVisitLng",
       COALESCE(
           last_act.summary,
           CASE WHEN sc.code = 'CLOSED' THEN 'Closed — ' || st.name ELSE 'System — Lead Dibuat' END
       ) AS "lastActivitySummary",
       COALESCE(act_stats.photo_count, 0) AS "photoCount",
       COALESCE(cmt_stats.comment_count, 0) AS "commentCount",
       CASE WHEN sc.code = 'CLOSED' THEN st.name ELSE NULL END AS "closedResult",
       l.created_at AS "createdAt",
       (sc.code <> 'CLOSED' AND l.due_date IS NOT NULL AND l.due_date < :today) AS "isOverdue",
       (sc.code = 'CLOSED' AND st.code = 'CLOSED_BY_SYSTEM') AS "isClosedBySystem"
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN customer_categories cc ON cc.id = c.customer_category_id
JOIN segments seg ON seg.id = l.segment_id
JOIN products p ON p.id = l.product_id
JOIN organization_units ou ON ou.id = l.organization_unit_id
JOIN lead_types lt ON lt.id = l.lead_type_id

JOIN users u ON u.id = l.assigned_to_user_id
JOIN statuses st ON st.id = l.current_status_id
JOIN status_classes sc ON sc.id = st.status_class_id
LEFT JOIN LATERAL (
    SELECT a.location_address, a.latitude, a.longitude
    FROM lead_activities la
    JOIN activities a ON a.id = la.activity_id
    WHERE la.lead_id = l.id
      AND (a.latitude IS NOT NULL OR NULLIF(BTRIM(COALESCE(a.location_address, '')), '') IS NOT NULL)
    ORDER BY a.occurred_at DESC, a.created_at DESC
    LIMIT 1
) vis ON TRUE
LEFT JOIN LATERAL (
    SELECT atype.name || ' — ' || ast.name AS summary
    FROM lead_activities la
    JOIN activities a ON a.id = la.activity_id
    JOIN activity_types atype ON atype.id = a.activity_type_id
    JOIN statuses ast ON ast.id = la.status_id
    WHERE la.lead_id = l.id
    ORDER BY a.occurred_at DESC, a.created_at DESC
    LIMIT 1
) last_act ON TRUE
LEFT JOIN LATERAL (
    SELECT COALESCE(SUM(COALESCE(array_length(a.photo_keys, 1), 0)), 0)::int AS photo_count
    FROM lead_activities la
    JOIN activities a ON a.id = la.activity_id
    WHERE la.lead_id = l.id
) act_stats ON TRUE
LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS comment_count
    FROM lead_comments lc
    WHERE lc.lead_id = l.id
) cmt_stats ON TRUE
""";

  public LeadQueryRepository(NamedParameterJdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public List<LeadView> list(
      AccessScope scope,
      UUID owner,
      String status,
      String reference,
      String client,
      LocalDate today) {
    var params = new MapSqlParameterSource("owners", scope.ownerIds()).addValue("today", today);
    StringBuilder query =
        new StringBuilder(BASE_SQL).append(" WHERE (l.assigned_to_user_id IN (:owners)");
    if (!scope.unitIds().isEmpty()) {
      query.append(" OR l.organization_unit_id IN (:units)");
      params.addValue("units", scope.unitIds());
    }
    query.append(")");
    if (owner != null) {
      query.append(" AND l.assigned_to_user_id=:owner");
      params.addValue("owner", owner);
    }
    if (status != null && !status.isBlank() && !status.equalsIgnoreCase("ALL")) {
      String code = status.toUpperCase(Locale.ROOT);
      if (code.equals("ACTIVE")) query.append(" AND sc.code<>'CLOSED'");
      else {
        query.append(" AND sc.code=:status");
        params.addValue("status", code);
      }
    }
    if (reference != null && !reference.isBlank()) {
      query.append(" AND c.reference_no ILIKE :reference");
      params.addValue("reference", "%" + reference.trim() + "%");
    }
    if (client != null && !client.isBlank()) {
      query.append(" AND c.name ILIKE :client");
      params.addValue("client", "%" + client.trim() + "%");
    }
    query.append(" ORDER BY l.due_date ASC NULLS LAST,l.id DESC");
    return jdbc.query(query.toString(), params, LeadRows::lead);
  }

  public Optional<LeadView> detail(UUID id, LocalDate today) {
    return jdbc
        .query(BASE_SQL + " WHERE l.id=:id", Map.of("id", id, "today", today), LeadRows::lead)
        .stream()
        .findFirst();
  }

  public List<ActivityView> activities(UUID id) {
    return jdbc.query(
        """
        SELECT a.id::text AS "leadActivityId",
               la.lead_id::text AS "leadId",
               u.sales_account AS "actorNik",
               u.full_name AS "actorName",
               at.code AS "activityTypeCode",
               at.name AS "activityType",
               st.code AS "statusCode",
               st.name AS "activityResult",
               CASE sc.code
                   WHEN 'CLOSED' THEN 'Closed'
                   WHEN 'PENDING' THEN 'Pending'
                   ELSE 'Open'
               END AS "statusAfter",
               sc.code AS "statusClassCode",
               la.next_action_date::text AS "nextActionDate",
               COALESCE(la.remarks, a.description) AS "remarks",
               a.photo_keys AS "photoKeys",
               a.location_address AS "visitLocation",
               a.latitude::double precision AS "visitLat",
               a.longitude::double precision AS "visitLng",
               a.occurred_at AS "occurredAt",
               a.created_at AS "createdAt"
        FROM lead_activities la
        JOIN activities a ON a.id = la.activity_id
        JOIN activity_types at ON at.id = a.activity_type_id
        JOIN statuses st ON st.id = la.status_id
        JOIN status_classes sc ON sc.id = st.status_class_id
        JOIN users u ON u.id = a.performed_by
        WHERE la.lead_id = :id
        ORDER BY a.occurred_at ASC, a.created_at ASC, a.id ASC
        """,
        Map.of("id", id),
        LeadRows::activity);
  }

  public List<LeadEventView> events(UUID id) {
    return jdbc.query(
        """
        SELECT e.id::text AS "eventId",
               e.lead_id::text AS "leadId",
               et.code AS "eventTypeCode",
               et.name AS "eventTypeName",
               u.sales_account AS "actorNik",
               COALESCE(u.full_name, 'System') AS "actorName",
               prev_u.full_name AS "previousOwnerName",
               prev_u.sales_account AS "previousOwnerSalesAccount",
               new_u.full_name AS "newOwnerName",
               new_u.sales_account AS "newOwnerSalesAccount",
               st.name AS "newStatusName",
               CASE sc.code
                   WHEN 'CLOSED' THEN 'Closed'
                   WHEN 'PENDING' THEN 'Pending'
                   ELSE 'Open'
               END AS "statusAfter",
               e.remarks,
               e.occurred_at AS "occurredAt",
               e.created_at AS "createdAt"
        FROM lead_events e
        JOIN lead_event_types et ON et.id = e.event_type_id
        LEFT JOIN users u ON u.id = e.actor_user_id
        LEFT JOIN users prev_u ON prev_u.id = e.previous_owner_id
        LEFT JOIN users new_u ON new_u.id = e.new_owner_id
        LEFT JOIN statuses st ON st.id = e.new_status_id
        LEFT JOIN status_classes sc ON sc.id = st.status_class_id
        WHERE e.lead_id = :id
        ORDER BY e.occurred_at ASC, e.created_at ASC, e.id ASC
        """,
        Map.of("id", id),
        LeadRows::event);
  }

  public List<CommentView> comments(UUID id) {
    return jdbc.query(
        """
        SELECT lc.id::text AS "leadCommentId",
               lc.lead_id::text AS "leadId",
               u.sales_account AS "authorNik",
               u.full_name AS "authorName",
               COALESCE(
                   (SELECT p.name
                    FROM user_assignments ua
                    JOIN positions p ON p.id = ua.position_id
                    WHERE ua.user_id = u.id
                      AND ua.valid_from <= CURRENT_TIMESTAMP
                      AND (ua.valid_until IS NULL OR ua.valid_until > CURRENT_TIMESTAMP)
                    ORDER BY ua.is_primary DESC LIMIT 1),
                   'Staff'
               ) AS "authorRole",
               lc.body AS "commentText",
               lc.created_at AS "createdAt"
        FROM lead_comments lc
        JOIN users u ON u.id = lc.author_user_id
        WHERE lc.lead_id = :id
        ORDER BY lc.created_at DESC, lc.id DESC
        """,
        Map.of("id", id),
        LeadRows::comment);
  }
}
