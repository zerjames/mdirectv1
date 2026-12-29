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

  public Map<UUID, LeadCounts> counts(
      AccessScope scope, Set<UUID> members, LocalDate today, LocalDate start, LocalDate end) {
    if (members.isEmpty()) return Map.of();
    var params =
        LeadScopeSql.parameters(scope)
            .addValue("members", members)
            .addValue("today", today)
            .addValue("startDate", start)
            .addValue("endDate", end);
    var rows =
        jdbc.query(
            """
SELECT l.assigned_to_user_id AS user_id,
  COUNT(*) FILTER (WHERE sc.code<>'CLOSED' AND EXISTS(SELECT 1 FROM lead_activities la JOIN activities a ON a.id=la.activity_id WHERE la.lead_id=l.id AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date=:today))::int AS actioned,
  COUNT(*)::int AS total_leads,
  COUNT(*) FILTER (WHERE sc.code<>'CLOSED')::int AS active,
  COUNT(*) FILTER (WHERE sc.code='CLOSED')::int AS closed,
  COUNT(*) FILTER (
    WHERE sc.code='CLOSED'
      AND st.code<>'CLOSED_BY_SYSTEM'
      AND (st.code || ' ' || st.name) !~* '(closed.?by.?system|auto.?close|expired|tidak.?tertarik|not.?interested|tidak.?eligible|out.?of.?coverage|batal|cancel|tolak|reject|gagal|tidak.?bisa.?dihubungi|nomor.?invalid|tulalit|salah.?sambung|sudah.?punya.?produk|tidak.?lanjut|closed.?lost)'
      AND (st.code || ' ' || st.name) ~* '(closing|booking.?pembiayaan|akad.?pks|akad.?pembiayaan|pendaftaran.?pks.?berhasil|submit.?form|kbih_submit_form|pencairan|disburse|produk.?terjual|sold|(^|[^a-z])won([^a-z]|$))'
  )::int AS closed_won,
  COUNT(*) FILTER (WHERE sc.code<>'CLOSED' AND l.due_date<:today)::int AS overdue
FROM leads l JOIN statuses st ON st.id=l.current_status_id JOIN status_classes sc ON sc.id=st.status_class_id
WHERE l.assigned_to_user_id IN (:members)
  AND %s
  AND (
    (sc.code<>'CLOSED' AND (l.created_at AT TIME ZONE 'Asia/Jakarta')::date<=:endDate)
    OR (
      sc.code='CLOSED'
      AND (COALESCE(l.closed_at, l.updated_at, l.created_at) AT TIME ZONE 'Asia/Jakarta')::date>=:startDate
      AND (COALESCE(l.closed_at, l.updated_at, l.created_at) AT TIME ZONE 'Asia/Jakarta')::date<=:endDate
    )
  )
GROUP BY l.assigned_to_user_id
"""
                .formatted(LeadScopeSql.condition(scope)),
            params,
            (r, n) ->
                new LeadCounts(
                    uuid(r, "user_id"),
                    r.getInt("actioned"),
                    r.getInt("total_leads"),
                    r.getInt("active"),
                    r.getInt("closed"),
                    r.getInt("closed_won"),
                    r.getInt("overdue")));
    var result = new HashMap<UUID, LeadCounts>();
    rows.forEach(row -> result.put(row.userId(), row));
    return result;
  }

  public List<UserActivityCount> activityCountsByUser(
      Set<UUID> users, LocalDate start, LocalDate end) {
    if (users.isEmpty()) return List.of();
    return jdbc.query(
        """
SELECT a.performed_by AS user_id, at.code, at.name, COUNT(DISTINCT a.id)::int AS count
FROM activities a JOIN activity_types at ON at.id=a.activity_type_id
WHERE a.performed_by IN (:users) AND a.occurred_at>=:start AND a.occurred_at<:end
GROUP BY a.performed_by, at.code, at.name
""",
        bounds(users, start, end),
        (r, n) ->
            new UserActivityCount(
                uuid(r, "user_id"),
                r.getString("code"),
                r.getString("name"),
                r.getInt("count")));
  }

  public int workingDays(LocalDate start, LocalDate end) {
    Integer days =
        jdbc.queryForObject(
            "SELECT fn_count_working_days(CAST(:startDate AS date), CAST(:endDate AS date))",
            new MapSqlParameterSource("startDate", start).addValue("endDate", end),
            Integer.class);
    return days == null ? 0 : days;
  }

  public Map<UUID, Integer> workingDaysByUser(Set<UUID> users, LocalDate start, LocalDate end) {
    if (users.isEmpty()) return Map.of();
    var result = new HashMap<UUID, Integer>();
    jdbc.query(
        """
SELECT u.id AS user_id,
       fn_count_user_working_days(u.id, CAST(:startDate AS date), CAST(:endDate AS date)) AS working_days
FROM users u
WHERE u.id IN (:users)
""",
        new MapSqlParameterSource("users", users)
            .addValue("startDate", start)
            .addValue("endDate", end),
        (r, n) -> {
          result.put(uuid(r, "user_id"), r.getInt("working_days"));
          return null;
        });
    return result;
  }

  public Map<UUID, Integer> cutiDaysByUser(Set<UUID> users, LocalDate start, LocalDate end) {
    if (users.isEmpty()) return Map.of();
    var result = new HashMap<UUID, Integer>();
    jdbc.query(
        """
SELECT user_id, COUNT(DISTINCT leave_day)::int AS days
FROM (
  SELECT a.user_id, a.business_date AS leave_day
  FROM attendance a
  JOIN work_modes w ON w.id=a.work_mode_id
  WHERE a.user_id IN (:users)
    AND w.code='CUTI'
    AND a.business_date>=:startDate
    AND a.business_date<=:endDate
    AND EXTRACT(ISODOW FROM a.business_date) BETWEEN 1 AND 5
  UNION
  SELECT lr.applicant_user_id AS user_id, d::date AS leave_day
  FROM leave_requests lr
  JOIN leave_statuses ls ON ls.id=lr.status_id
  CROSS JOIN LATERAL generate_series(
    GREATEST(lr.start_date, CAST(:startDate AS date)),
    LEAST(lr.end_date, CAST(:endDate AS date)),
    interval '1 day'
  ) d
  WHERE lr.applicant_user_id IN (:users)
    AND ls.code='APPROVED'
    AND lr.start_date<=:endDate
    AND lr.end_date>=:startDate
    AND EXTRACT(ISODOW FROM d) BETWEEN 1 AND 5
) cuti
GROUP BY user_id
""",
        new MapSqlParameterSource("users", users)
            .addValue("startDate", start)
            .addValue("endDate", end),
        (r, n) -> {
          result.put(uuid(r, "user_id"), r.getInt("days"));
          return null;
        });
    return result;
  }

  public Set<UUID> approvedLeaveUsersOnDate(Set<UUID> users, LocalDate date) {
    if (users.isEmpty()) return Set.of();
    var result = new HashSet<UUID>();
    jdbc.query(
        """
SELECT DISTINCT user_id
FROM (
  SELECT a.user_id
  FROM attendance a
  JOIN work_modes w ON w.id=a.work_mode_id
  WHERE a.user_id IN (:users)
    AND w.code='CUTI'
    AND a.business_date=:today
  UNION
  SELECT lr.applicant_user_id AS user_id
  FROM leave_requests lr
  JOIN leave_statuses ls ON ls.id=lr.status_id
  WHERE lr.applicant_user_id IN (:users)
    AND ls.code='APPROVED'
    AND lr.start_date<=:today
    AND lr.end_date>=:today
) on_leave
""",
        new MapSqlParameterSource("users", users).addValue("today", date),
        (r, n) -> {
          result.add(uuid(r, "user_id"));
          return null;
        });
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
            + " a.business_date<=:endDate AND EXTRACT(ISODOW FROM a.business_date) BETWEEN 1 AND 5",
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
       CASE lsc.code
           WHEN 'CLOSED' THEN 'Closed'
           ELSE 'Pending'
       END AS "status",
       lst.code AS "statusCode",
       lst.name AS "statusName",
       CASE
           WHEN lsc.code = 'CLOSED' THEN lst.name
           ELSE NULL
       END AS "closedResult",
       l.amount,
       at.code AS "activityTypeCode",
       at.name AS "activityType",
       COALESCE(ast.name, lst.name) AS "activityResult",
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
JOIN statuses lst ON lst.id = l.current_status_id
JOIN status_classes lsc ON lsc.id = lst.status_class_id
LEFT JOIN statuses ast ON ast.id = la.status_id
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
  AND lsc.code IN ('PENDING', 'CLOSED')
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
                r.getString("statusCode"),
                r.getString("statusName"),
                r.getString("closedResult"),
                r.getBigDecimal("amount"),
                r.getString("activityTypeCode"),
                r.getString("activityType"),
                r.getString("activityResult"),
                r.getString("visitLocation"),
                decimal(r, "lat"),
                decimal(r, "lng"),
                instant(r, "visitedAt"),
                strings(r, "photoKeys")));
  }
}
