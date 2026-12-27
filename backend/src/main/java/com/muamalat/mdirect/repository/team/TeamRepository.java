package com.muamalat.mdirect.repository.team;

import static com.muamalat.mdirect.repository.JdbcRows.*;

import com.muamalat.mdirect.model.organization.AccessScope;
import com.muamalat.mdirect.model.team.*;
import com.muamalat.mdirect.repository.lead.LeadScopeSql;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class TeamRepository {
  private final NamedParameterJdbcTemplate jdbc;

  public TeamRepository(NamedParameterJdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public Map<UUID, LeadCounts> counts(AccessScope scope, Set<UUID> members, LocalDate today) {
    if (members.isEmpty()) return Map.of();
    var params =
        LeadScopeSql.parameters(scope).addValue("members", members).addValue("today", today);
    var rows =
        jdbc.query(
            """
SELECT l.assigned_to_user_id AS user_id,
  COUNT(*) FILTER (WHERE sc.code<>'CLOSED' AND EXISTS(SELECT 1 FROM lead_activities la JOIN activities a ON a.id=la.activity_id WHERE la.lead_id=l.id AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date=:today))::int AS actioned,
  COUNT(*) FILTER (WHERE sc.code<>'CLOSED')::int AS active,
  COUNT(*) FILTER (WHERE sc.code='CLOSED')::int AS closed,
  COUNT(*) FILTER (WHERE sc.code<>'CLOSED' AND l.due_date<:today)::int AS overdue
FROM leads l JOIN statuses st ON st.id=l.current_status_id JOIN status_classes sc ON sc.id=st.status_class_id
WHERE l.assigned_to_user_id IN (:members) AND %s GROUP BY l.assigned_to_user_id
"""
                .formatted(LeadScopeSql.condition(scope)),
            params,
            (r, n) ->
                new LeadCounts(
                    uuid(r, "user_id"),
                    r.getInt("actioned"),
                    r.getInt("active"),
                    r.getInt("closed"),
                    r.getInt("overdue")));
    var result = new HashMap<UUID, LeadCounts>();
    rows.forEach(row -> result.put(row.userId(), row));
    return result;
  }

  public List<TrendCount> trend(Set<UUID> users, LocalDate start, LocalDate end) {
    return jdbc.query(
        """
SELECT (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date AS day,at.code,at.name,COUNT(DISTINCT a.id)::int AS count
FROM activities a JOIN activity_types at ON at.id=a.activity_type_id
WHERE a.performed_by IN (:users) AND a.occurred_at>=:start AND a.occurred_at<:end GROUP BY 1,2,3
""",
        bounds(users, start, end),
        (r, n) ->
            new TrendCount(
                date(r, "day"), r.getString("code"), r.getString("name"), r.getInt("count")));
  }

  public int cutiDays(Set<UUID> users, LocalDate start, LocalDate end) {
    return jdbc.queryForObject(
        "SELECT COUNT(*)::int FROM attendance a JOIN work_modes w ON w.id=a.work_mode_id WHERE"
            + " a.user_id IN (:users) AND w.code='CUTI' AND a.business_date>=:startDate AND"
            + " a.business_date<=:endDate",
        new MapSqlParameterSource("users", users)
            .addValue("startDate", start)
            .addValue("endDate", end),
        Integer.class);
  }

  public DailyCounts daily(Set<UUID> users, LocalDate today) {
    return jdbc.queryForObject(
        """
SELECT (SELECT COUNT(*) FROM leads l WHERE l.created_by IN (:users) AND l.created_at>=:start AND l.created_at<:end) AS created,
       (SELECT COUNT(DISTINCT a.id) FROM activities a WHERE a.performed_by IN (:users) AND a.occurred_at>=:start AND a.occurred_at<:end) AS activities,
       (SELECT COUNT(DISTINCT la.lead_id) FROM activities a JOIN lead_activities la ON la.activity_id=a.id WHERE a.performed_by IN (:users) AND a.occurred_at>=:start AND a.occurred_at<:end) AS leads
""",
        bounds(users, today, today),
        (r, n) ->
            new DailyCounts(r.getLong("created"), r.getLong("activities"), r.getLong("leads")));
  }

  private MapSqlParameterSource bounds(Set<UUID> users, LocalDate start, LocalDate end) {
    var zone = ZoneId.of("Asia/Jakarta");
    return new MapSqlParameterSource("users", users)
        .addValue("start", start.atStartOfDay(zone).toOffsetDateTime())
        .addValue("end", end.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
  }

  public List<VisitView> visits(AccessScope scope, LocalDate start, LocalDate end) {
    StringBuilder query =
        new StringBuilder(
            """
SELECT (a.id::text || '-' || l.id::text) AS "id",
       l.id::text AS "leadId",
       c.name AS "clientName",
       u.id::text AS "rmUserId",
       u.sales_account AS "rmNik",
       u.full_name AS "rmName",
       ou.id::text AS "branchId",
       ou.code AS "branchCode",
       ou.name AS "branchName",
       ou.region AS "branchRegion",
       bm.bm_name AS "bmName",
       p.name AS "product",
       CASE sc.code
           WHEN 'CLOSED' THEN 'Closed'
           ELSE 'Pending'
       END AS "status",
       l.amount,
       at.name AS "activityType",
       st.name AS "activityResult",
       COALESCE(NULLIF(BTRIM(a.location_address), ''), 'Lokasi Visit Terverifikasi') AS "visitLocation",
       a.latitude::double precision AS "lat",
       a.longitude::double precision AS "lng",
       a.occurred_at AS "visitedAt",
       a.photo_keys AS "photoKeys"
FROM activities a
JOIN lead_activities la ON la.activity_id = a.id
JOIN leads l ON l.id = la.lead_id
JOIN customers c ON c.id = l.customer_id
JOIN products p ON p.id = l.product_id
JOIN organization_units ou ON ou.id = l.organization_unit_id
JOIN users u ON u.id = a.performed_by
JOIN activity_types at ON at.id = a.activity_type_id
JOIN statuses st ON st.id = la.status_id
JOIN status_classes sc ON sc.id = st.status_class_id
LEFT JOIN LATERAL (
    SELECT bm_u.full_name AS bm_name
    FROM positions bm_pos
    JOIN user_assignments bm_ua
           ON bm_ua.position_id = bm_pos.id
          AND bm_ua.valid_from <= CURRENT_TIMESTAMP
          AND (bm_ua.valid_until IS NULL OR bm_ua.valid_until > CURRENT_TIMESTAMP)
    JOIN users bm_u ON bm_u.id = bm_ua.user_id AND bm_u.is_active = TRUE
    JOIN user_roles bm_ur ON bm_ur.user_id = bm_u.id
    JOIN roles bm_r ON bm_r.id = bm_ur.role_id AND bm_r.is_active = TRUE
    WHERE bm_pos.organization_unit_id = ou.id
      AND bm_pos.is_active = TRUE
      AND (
          UPPER(bm_r.code) LIKE '%%SUPERVISOR%%'
          OR UPPER(bm_r.code) LIKE '%%SPV%%'
          OR UPPER(bm_r.code) LIKE '%%HEAD%%'
          OR UPPER(bm_r.code) LIKE '%%BM%%'
      )
    ORDER BY bm_ua.is_primary DESC, bm_ua.valid_from DESC
    LIMIT 1
) bm ON TRUE
WHERE a.latitude IS NOT NULL
  AND a.longitude IS NOT NULL
  AND sc.code IN ('PENDING', 'CLOSED')
  AND %s
"""
                .formatted(LeadScopeSql.condition(scope)));
    var params = LeadScopeSql.parameters(scope);
    if (start != null) {
      query.append(" AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date>=:start");
      params.addValue("start", start);
    }
    if (end != null) {
      query.append(" AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date<=:end");
      params.addValue("end", end);
    }
    query.append(" ORDER BY a.occurred_at DESC,a.created_at DESC,a.id,l.id LIMIT 300");
    return jdbc.query(
        query.toString(),
        params,
        (r, n) ->
            new VisitView(
                r.getString("id"),
                uuid(r, "leadId"),
                r.getString("clientName"),
                uuid(r, "rmUserId"),
                r.getString("rmNik"),
                r.getString("rmName"),
                uuid(r, "branchId"),
                r.getString("branchCode"),
                r.getString("branchName"),
                r.getString("branchRegion"),
                r.getString("bmName"),
                r.getString("product"),
                r.getString("status"),
                r.getBigDecimal("amount"),
                r.getString("activityType"),
                r.getString("activityResult"),
                r.getString("visitLocation"),
                decimal(r, "lat"),
                decimal(r, "lng"),
                instant(r, "visitedAt"),
                strings(r, "photoKeys")));
  }
}
