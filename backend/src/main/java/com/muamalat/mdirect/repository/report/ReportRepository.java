package com.muamalat.mdirect.repository.report;

import static com.muamalat.mdirect.repository.JdbcRows.date;

import com.muamalat.mdirect.model.organization.AccessScope;
import com.muamalat.mdirect.model.report.ReportRow;
import com.muamalat.mdirect.model.report.ReportSummary;
import com.muamalat.mdirect.repository.lead.LeadScopeSql;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ReportRepository {
  private static final String SELECT_COLUMNS =
      """
SELECT
    COALESCE((last_act.occurred_at AT TIME ZONE 'Asia/Jakarta')::date, CAST(:today AS date))::text AS record_date,
    u.sales_account AS sales_account,
    COALESCE(sup.sales_account, u.sales_account) AS upline,
    c.reference_no AS reference_no,
    c.name AS client_name,
    lt.name AS leads_type,
    COALESCE(last_act.activity_name, 'System') AS activity,
    CASE WHEN sc.code = 'CLOSED' THEN st.name ELSE COALESCE(last_act.result_name, st.name) END AS result,
    (l.created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS created_date,
    l.expired_date::text AS expired_date,
    CASE WHEN sc.code = 'CLOSED' THEN (COALESCE(l.closed_at, l.updated_at) AT TIME ZONE 'Asia/Jakarta')::date::text ELSE NULL END AS close_date,
    p.name AS product,
    seg.name AS product_category,
    COALESCE(l.amount, 0) AS amount,
    CASE sc.code
        WHEN 'CLOSED' THEN 'Closed'
        WHEN 'PENDING' THEN 'Pending'
        ELSE 'Open'
    END AS status,
    GREATEST(0, (CAST(:today AS date) - (l.created_at AT TIME ZONE 'Asia/Jakarta')::date)) AS aging,
    COALESCE(l.remarks, '') AS remarks
""";

  private static final String CORE_FROM =
      """
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN users u ON u.id = l.assigned_to_user_id
JOIN lead_types lt ON lt.id = l.lead_type_id
JOIN products p ON p.id = l.product_id
JOIN segments seg ON seg.id = l.segment_id
JOIN statuses st ON st.id = l.current_status_id
JOIN status_classes sc ON sc.id = st.status_class_id
""";

  private static final String LATERAL_JOINS =
      """
LEFT JOIN LATERAL (
    SELECT sup_u.sales_account
    FROM user_assignments ua
    JOIN positions pos ON pos.id = ua.position_id
    JOIN positions sup_pos ON sup_pos.id = pos.reports_to_position_id
    JOIN user_assignments sup_ua
           ON sup_ua.position_id = sup_pos.id
          AND sup_ua.valid_from <= CURRENT_TIMESTAMP
          AND (sup_ua.valid_until IS NULL OR sup_ua.valid_until > CURRENT_TIMESTAMP)
    JOIN users sup_u ON sup_u.id = sup_ua.user_id
    WHERE ua.user_id = u.id
      AND ua.valid_from <= CURRENT_TIMESTAMP
      AND (ua.valid_until IS NULL OR ua.valid_until > CURRENT_TIMESTAMP)
    ORDER BY ua.is_primary DESC, ua.valid_from DESC
    LIMIT 1
) sup ON TRUE
LEFT JOIN LATERAL (
    SELECT at.name AS activity_name, ast.name AS result_name, a.occurred_at AS occurred_at
    FROM lead_activities la
    JOIN activities a ON a.id = la.activity_id
    JOIN activity_types at ON at.id = a.activity_type_id
    JOIN statuses ast ON ast.id = la.status_id
    WHERE la.lead_id = l.id
    ORDER BY a.occurred_at DESC, a.created_at DESC
    LIMIT 1
) last_act ON TRUE
""";

  private static final String ORDER_BY = " ORDER BY u.sales_account ASC, l.created_at DESC, l.id ASC";

  private static final RowMapper<ReportRow> ROW_MAPPER =
      (r, n) ->
          new ReportRow(
              date(r, "record_date"),
              r.getString("sales_account"),
              r.getString("upline"),
              r.getString("reference_no"),
              r.getString("client_name"),
              r.getString("leads_type"),
              r.getString("activity"),
              r.getString("result"),
              date(r, "created_date"),
              date(r, "expired_date"),
              date(r, "close_date"),
              r.getString("product"),
              r.getString("product_category"),
              r.getBigDecimal("amount"),
              r.getString("status"),
              r.getInt("aging"),
              r.getString("remarks"));

  private final NamedParameterJdbcTemplate jdbc;

  public ReportRepository(NamedParameterJdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public List<ReportRow> leads(
      AccessScope scope,
      LocalDate today,
      LocalDate startDate,
      LocalDate endDate,
      UUID leadTypeId,
      UUID rmUserId) {
    return leads(scope, today, startDate, endDate, leadTypeId, null, rmUserId);
  }

  public List<ReportRow> leads(
      AccessScope scope,
      LocalDate today,
      LocalDate startDate,
      LocalDate endDate,
      UUID leadTypeId,
      String leadsType,
      UUID rmUserId) {
    var filter = buildFilter(scope, today, startDate, endDate, leadTypeId, leadsType, rmUserId);
    String sql = SELECT_COLUMNS + CORE_FROM + LATERAL_JOINS + filter.whereSql() + ORDER_BY;
    return jdbc.query(sql, filter.params(), ROW_MAPPER);
  }

  public List<ReportRow> leadsPage(
      AccessScope scope,
      LocalDate today,
      LocalDate startDate,
      LocalDate endDate,
      UUID leadTypeId,
      String leadsType,
      UUID rmUserId,
      int page,
      int size) {
    var filter = buildFilter(scope, today, startDate, endDate, leadTypeId, leadsType, rmUserId);
    filter.params().addValue("limit", size).addValue("offset", (long) page * size);
    String sql =
        SELECT_COLUMNS
            + CORE_FROM
            + LATERAL_JOINS
            + filter.whereSql()
            + ORDER_BY
            + " LIMIT :limit OFFSET :offset";
    return jdbc.query(sql, filter.params(), ROW_MAPPER);
  }

  public ReportSummary summary(
      AccessScope scope,
      LocalDate today,
      LocalDate startDate,
      LocalDate endDate,
      UUID leadTypeId,
      String leadsType,
      UUID rmUserId) {
    var filter = buildFilter(scope, today, startDate, endDate, leadTypeId, leadsType, rmUserId);
    String sql =
        """
SELECT
    COUNT(*) AS total_rows,
    COALESCE(SUM(COALESCE(l.amount, 0)) FILTER (
        WHERE sc.code <> 'CLOSED'
           OR (
             sc.code = 'CLOSED'
             AND st.code <> 'CLOSED_BY_SYSTEM'
             AND (st.code || ' ' || st.name) !~* '(closed.?by.?system|auto.?close|system.?close|expired|tidak.?tertarik|not.?interested|tidak.?eligible|out.?of.?coverage|batal|cancel|tolak|reject|gagal|tidak.?bisa.?dihubungi|nomor.?invalid|tulalit|salah.?sambung|sudah.?punya.?produk|tidak.?lanjut|closed.?lost|(^|[^a-z])lost([^a-z]|$))'
             AND (st.code || ' ' || st.name) ~* '(closing|booking.?pembiayaan|akad.?pks|akad.?pembiayaan|pendaftaran.?pks.?berhasil|submit.?form|kbih_submit_form|pencairan|disburse|berhasil.?closing|produk.?terjual|(^|[^a-z])sold([^a-z]|$)|(^|[^a-z])won([^a-z]|$))'
           )
    ), 0) AS total_amount
"""
            + CORE_FROM
            + filter.whereSql();
    var result =
        jdbc.queryForObject(
            sql,
            filter.params(),
            (r, n) -> {
              BigDecimal sum = r.getBigDecimal("total_amount");
              return new ReportSummary(
                  r.getLong("total_rows"), sum == null ? BigDecimal.ZERO : sum);
            });
    return result == null ? new ReportSummary(0L, BigDecimal.ZERO) : result;
  }

  private FilterQuery buildFilter(
      AccessScope scope,
      LocalDate today,
      LocalDate startDate,
      LocalDate endDate,
      UUID leadTypeId,
      String leadsType,
      UUID rmUserId) {
    var params = LeadScopeSql.parameters(scope).addValue("today", today);
    var where = new StringBuilder("WHERE ").append(LeadScopeSql.condition(scope));
    if (endDate != null) {
      where.append(" AND (l.created_at AT TIME ZONE 'Asia/Jakarta')::date <= :endDate");
      params.addValue("endDate", endDate);
    }
    if (startDate != null) {
      where.append(
          " AND (sc.code <> 'CLOSED' OR (COALESCE(l.closed_at, l.updated_at, l.created_at) AT TIME"
              + " ZONE 'Asia/Jakarta')::date >= :startDate)");
      params.addValue("startDate", startDate);
    }
    if (leadTypeId != null) {
      where.append(" AND l.lead_type_id = :leadTypeId");
      params.addValue("leadTypeId", leadTypeId);
    }
    if (leadsType != null && !leadsType.isBlank()) {
      where.append(" AND (LOWER(lt.code) = LOWER(:leadsType) OR LOWER(lt.name) = LOWER(:leadsType))");
      params.addValue("leadsType", leadsType.trim());
    }
    if (rmUserId != null) {
      where.append(" AND l.assigned_to_user_id = :rmUserId");
      params.addValue("rmUserId", rmUserId);
    }
    return new FilterQuery(where.toString(), params);
  }

  private record FilterQuery(String whereSql, MapSqlParameterSource params) {}
}
