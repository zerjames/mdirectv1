package com.muamalat.mdirect.repository.report;

import static com.muamalat.mdirect.repository.JdbcRows.date;

import com.muamalat.mdirect.model.organization.AccessScope;
import com.muamalat.mdirect.model.report.ReportRow;
import com.muamalat.mdirect.repository.lead.LeadScopeSql;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ReportRepository {
  private final NamedParameterJdbcTemplate jdbc;

  public ReportRepository(NamedParameterJdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public List<ReportRow> leads(AccessScope scope, LocalDate today) {
    return jdbc.query(
        """
SELECT
    CAST(:today AS date)::text AS record_date,
    u.sales_account AS sales_account,
    COALESCE(sup.sales_account, u.sales_account) AS upline,
    c.reference_no AS reference_no,
    c.name AS client_name,
    lt.name AS leads_type,
    COALESCE(last_act.activity_name, 'System') AS activity,
    COALESCE(last_act.result_name, st.name) AS result,
    (l.created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS created_date,
    l.expired_date::text AS expired_date,
    CASE WHEN l.closed_at IS NOT NULL THEN (l.closed_at AT TIME ZONE 'Asia/Jakarta')::date::text ELSE NULL END AS close_date,
    p.name AS product,
    seg.name AS segment,
    COALESCE(l.amount, 0) AS amount,
    CASE sc.code
        WHEN 'CLOSED' THEN 'Closed'
        WHEN 'PENDING' THEN 'Pending'
        ELSE 'Open'
    END AS status,
    GREATEST(0, (CAST(:today AS date) - (l.created_at AT TIME ZONE 'Asia/Jakarta')::date)) AS aging,
    COALESCE(l.remarks, '') AS remarks
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN users u ON u.id = l.assigned_to_user_id
JOIN lead_types lt ON lt.id = l.lead_type_id
JOIN products p ON p.id = l.product_id
JOIN segments seg ON seg.id = l.segment_id
JOIN statuses st ON st.id = l.current_status_id
JOIN status_classes sc ON sc.id = st.status_class_id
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
    SELECT at.name AS activity_name, ast.name AS result_name
    FROM lead_activities la
    JOIN activities a ON a.id = la.activity_id
    JOIN activity_types at ON at.id = a.activity_type_id
    JOIN statuses ast ON ast.id = la.status_id
    WHERE la.lead_id = l.id
    ORDER BY a.occurred_at DESC, a.created_at DESC
    LIMIT 1
) last_act ON TRUE
WHERE %s
ORDER BY u.sales_account ASC, l.created_at DESC
"""
            .formatted(LeadScopeSql.condition(scope)),
        LeadScopeSql.parameters(scope).addValue("today", today),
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
                r.getString("segment"),
                r.getBigDecimal("amount"),
                r.getString("status"),
                r.getInt("aging"),
                r.getString("remarks")));
  }
}
