-- R__pg_logic.sql: Flyway Repeatable Migration — Working-Day Functions & Core Views
SET search_path = public;

-- ============================================================================
-- 1. Working-Day Functions (Monday-Friday ONLY, excluding Saturday & Sunday)
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_count_working_days(p_start date, p_end date)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN p_start IS NULL OR p_end IS NULL OR p_start > p_end THEN 0
        ELSE COALESCE((
            SELECT COUNT(*)::integer
            FROM generate_series(p_start, p_end, interval '1 day') AS d
            WHERE EXTRACT(ISODOW FROM d) BETWEEN 1 AND 5
        ), 0)
    END;
$$;

CREATE OR REPLACE FUNCTION fn_count_user_working_days(
    p_user_id uuid,
    p_start date,
    p_end date
)
RETURNS integer
LANGUAGE sql
STABLE
AS $$
    SELECT CASE
        WHEN p_user_id IS NULL OR p_start IS NULL OR p_end IS NULL OR p_start > p_end THEN 0
        ELSE GREATEST(
            0,
            fn_count_working_days(p_start, p_end) - COALESCE((
                SELECT COUNT(DISTINCT leave_day)::integer
                FROM (
                    SELECT a.business_date AS leave_day
                    FROM attendance a
                    JOIN work_modes wm ON wm.id = a.work_mode_id
                    WHERE a.user_id = p_user_id
                      AND wm.code = 'CUTI'
                      AND a.business_date BETWEEN p_start AND p_end
                      AND EXTRACT(ISODOW FROM a.business_date) BETWEEN 1 AND 5
                    UNION
                    SELECT d::date AS leave_day
                    FROM leave_requests lr
                    JOIN leave_statuses ls ON ls.id = lr.status_id
                    CROSS JOIN LATERAL generate_series(
                        GREATEST(lr.start_date, p_start),
                        LEAST(lr.end_date, p_end),
                        interval '1 day'
                    ) AS d
                    WHERE lr.applicant_user_id = p_user_id
                      AND ls.code = 'APPROVED'
                      AND lr.start_date <= p_end
                      AND lr.end_date >= p_start
                      AND EXTRACT(ISODOW FROM d) BETWEEN 1 AND 5
                ) weekday_cuti
            ), 0)
        )
    END;
$$;

-- ============================================================================
-- 2. Core Views (Single Source of Truth in PostgreSQL)
-- ============================================================================

-- 2.1 v_user_profiles
CREATE OR REPLACE VIEW v_user_profiles AS
SELECT
    u.id AS user_id,
    u.username,
    u.sales_account,
    u.full_name,
    u.avatar_object_key,
    u.is_active,
    pa.assignment_id,
    pa.position_id,
    pa.position_code,
    pa.position_name,
    pa.organization_unit_id AS unit_id,
    pa.unit_code,
    pa.unit_name,
    pa.region,
    COALESCE(pa.work_start_time, '08:00') AS work_start_time,
    COALESCE(pa.cutoff_time, '17:00') AS cutoff_time,
    COALESCE(pa.timezone, 'Asia/Jakarta') AS timezone,
    pa.supervisor_user_id,
    pa.supervisor_sales_account,
    pa.supervisor_name,
    pa.supervisor_position_name,
    COALESCE(ur_agg.role_codes, ARRAY[]::text[]) AS role_codes,
    COALESCE(ur_agg.is_branch_manager, FALSE) AS is_branch_manager,
    att_today.work_mode_code AS attendance_today,
    att_today.checked_in_at AS attendance_checked_in_at,
    COALESCE(unread_agg.unread_count, 0)::integer AS unread_content_count
FROM users u
LEFT JOIN LATERAL (
    SELECT
        ua.id AS assignment_id,
        p.id AS position_id,
        p.code AS position_code,
        p.name AS position_name,
        ou.id AS organization_unit_id,
        ou.code AS unit_code,
        ou.name AS unit_name,
        ou.region,
        ou.work_start_time,
        ou.cutoff_time,
        ou.timezone,
        sup_u.id AS supervisor_user_id,
        sup_u.sales_account AS supervisor_sales_account,
        sup_u.full_name AS supervisor_name,
        sup_p.name AS supervisor_position_name
    FROM user_assignments ua
    JOIN positions p ON p.id = ua.position_id AND p.is_active = TRUE
    JOIN organization_units ou ON ou.id = p.organization_unit_id AND ou.is_active = TRUE
    LEFT JOIN positions sup_p ON sup_p.id = p.reports_to_position_id AND sup_p.is_active = TRUE
    LEFT JOIN user_assignments sup_ua
           ON sup_ua.position_id = sup_p.id
          AND sup_ua.valid_from <= CURRENT_TIMESTAMP
          AND (sup_ua.valid_until IS NULL OR sup_ua.valid_until > CURRENT_TIMESTAMP)
    LEFT JOIN users sup_u ON sup_u.id = sup_ua.user_id AND sup_u.is_active = TRUE
    WHERE ua.user_id = u.id
      AND ua.valid_from <= CURRENT_TIMESTAMP
      AND (ua.valid_until IS NULL OR ua.valid_until > CURRENT_TIMESTAMP)
    ORDER BY ua.is_primary DESC, ua.valid_from DESC, ua.id
    LIMIT 1
) pa ON TRUE
LEFT JOIN LATERAL (
    SELECT
        ARRAY_AGG(r.code::text ORDER BY r.code) AS role_codes,
        BOOL_OR(r.is_branch_manager) AS is_branch_manager
    FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id AND r.is_active = TRUE
    WHERE ur.user_id = u.id
) ur_agg ON TRUE
LEFT JOIN LATERAL (
    SELECT
        wm.code AS work_mode_code,
        a.created_at AS checked_in_at
    FROM attendance a
    JOIN work_modes wm ON wm.id = a.work_mode_id
    WHERE a.user_id = u.id
      AND a.business_date = (CURRENT_TIMESTAMP AT TIME ZONE COALESCE(pa.timezone, 'Asia/Jakarta'))::date
    ORDER BY a.created_at DESC
    LIMIT 1
) att_today ON TRUE
LEFT JOIN LATERAL (
    SELECT COUNT(*)::integer AS unread_count
    FROM content_deliveries cd
    WHERE cd.user_id = u.id
      AND cd.is_read = FALSE
) unread_agg ON TRUE;

-- 2.2 v_leads_enriched
CREATE OR REPLACE VIEW v_leads_enriched AS
SELECT
    l.id AS lead_id,
    c.id AS customer_id,
    c.reference_no,
    c.name AS client_name,
    cc.id AS customer_category_id,
    cc.code AS customer_category_code,
    cc.name AS customer_category,
    cc.is_priority AS is_priority_customer,
    lt.id AS lead_type_id,
    lt.code AS lead_type_code,
    lt.name AS leads_type,
    seg.id AS segment_id,
    seg.code AS segment_code,
    seg.name AS segment,
    p.id AS product_id,
    p.code AS product_code,
    p.name AS product,
    ou.id AS organization_unit_id,
    ou.code AS unit_code,
    ou.name AS unit_name,
    ou.region AS unit_region,
    l.amount,
    l.currency_code,
    CASE sc.code
        WHEN 'CLOSED' THEN 'Closed'
        WHEN 'PENDING' THEN 'Pending'
        ELSE 'Open'
    END AS status,
    sc.code AS status_class_code,
    st.code AS status_code,
    st.name AS status_name,
    st.outcome_type,
    st.outcome_label,
    l.due_date,
    l.expired_date,
    l.closed_at,
    COALESCE(l.remarks, '') AS remarks,
    u.id AS assigned_to_user_id,
    u.sales_account AS owner_sales_account,
    u.full_name AS owner_name,
    EXISTS (
        SELECT 1
        FROM lead_activities la_t
        JOIN activities a_t ON a_t.id = la_t.activity_id
        WHERE la_t.lead_id = l.id
          AND (a_t.occurred_at AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
    ) AS actioned_today,
    vis.location_address AS last_visit_location,
    vis.latitude::double precision AS last_visit_lat,
    vis.longitude::double precision AS last_visit_lng,
    COALESCE(
        last_act.summary,
        CASE WHEN sc.code = 'CLOSED' THEN 'Closed — ' || st.name ELSE 'System — Lead Dibuat' END
    ) AS last_activity_summary,
    COALESCE(act_stats.photo_count, 0)::integer AS photo_count,
    COALESCE(cmt_stats.comment_count, 0)::integer AS comment_count,
    CASE WHEN sc.code = 'CLOSED' THEN st.name ELSE NULL END AS closed_result,
    l.created_at,
    l.updated_at,
    (sc.code <> 'CLOSED' AND l.due_date IS NOT NULL AND l.due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date) AS is_overdue,
    (sc.code = 'CLOSED' AND st.outcome_type = 'SYSTEM') AS is_closed_by_system,
    (sc.code = 'CLOSED' AND st.outcome_type = 'WON') AS is_closed_won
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
    SELECT COALESCE(SUM(COALESCE(array_length(a.photo_keys, 1), 0)), 0)::integer AS photo_count
    FROM lead_activities la
    JOIN activities a ON a.id = la.activity_id
    WHERE la.lead_id = l.id
) act_stats ON TRUE
LEFT JOIN LATERAL (
    SELECT COUNT(*)::integer AS comment_count
    FROM lead_comments lc
    WHERE lc.lead_id = l.id
) cmt_stats ON TRUE;

-- 2.3 v_lead_pipeline
CREATE OR REPLACE VIEW v_lead_pipeline AS
SELECT
    a.id AS entry_id,
    la.lead_id,
    'ACTIVITY'::varchar(16) AS entry_source,
    at.code AS type_code,
    at.name AS title,
    st.name AS detail,
    CASE sc.code
        WHEN 'CLOSED' THEN 'Closed'
        WHEN 'PENDING' THEN 'Pending'
        ELSE 'Open'
    END AS status_after,
    sc.code AS status_class_code,
    st.outcome_type,
    u.sales_account AS actor_sales_account,
    u.full_name AS actor_name,
    COALESCE(la.remarks, a.description) AS remarks,
    la.next_action_date,
    a.photo_keys,
    a.location_address AS visit_location,
    a.latitude::double precision AS visit_lat,
    a.longitude::double precision AS visit_lng,
    at.requires_geotag,
    at.kpi_channel,
    a.occurred_at,
    a.created_at
FROM lead_activities la
JOIN activities a ON a.id = la.activity_id
JOIN activity_types at ON at.id = a.activity_type_id
JOIN statuses st ON st.id = la.status_id
JOIN status_classes sc ON sc.id = st.status_class_id
JOIN users u ON u.id = a.performed_by
UNION ALL
SELECT
    e.id AS entry_id,
    e.lead_id,
    'EVENT'::varchar(16) AS entry_source,
    et.code AS type_code,
    et.name AS title,
    CASE
        WHEN e.previous_owner_id IS NOT NULL AND e.new_owner_id IS NOT NULL
            THEN COALESCE(prev_u.full_name, '') || ' -> ' || COALESCE(new_u.full_name, '')
        ELSE st.name
    END AS detail,
    CASE sc.code
        WHEN 'CLOSED' THEN 'Closed'
        WHEN 'PENDING' THEN 'Pending'
        ELSE 'Open'
    END AS status_after,
    sc.code AS status_class_code,
    COALESCE(st.outcome_type, 'NEUTRAL') AS outcome_type,
    u.sales_account AS actor_sales_account,
    COALESCE(u.full_name, 'System') AS actor_name,
    e.remarks,
    NULL::date AS next_action_date,
    ARRAY[]::text[] AS photo_keys,
    NULL::text AS visit_location,
    NULL::double precision AS visit_lat,
    NULL::double precision AS visit_lng,
    FALSE AS requires_geotag,
    'OTHER'::varchar(16) AS kpi_channel,
    e.occurred_at,
    e.created_at
FROM lead_events e
JOIN lead_event_types et ON et.id = e.event_type_id
LEFT JOIN users u ON u.id = e.actor_user_id
LEFT JOIN users prev_u ON prev_u.id = e.previous_owner_id
LEFT JOIN users new_u ON new_u.id = e.new_owner_id
LEFT JOIN statuses st ON st.id = e.new_status_id
LEFT JOIN status_classes sc ON sc.id = st.status_class_id;

-- 2.4 v_visit_points
CREATE OR REPLACE VIEW v_visit_points AS
SELECT
    (a.id::text || '-' || l.id::text) AS visit_point_id,
    a.id AS activity_id,
    l.id AS lead_id,
    l.assigned_to_user_id,
    l.organization_unit_id,
    c.name AS client_name,
    u.id AS rm_user_id,
    u.sales_account AS rm_sales_account,
    u.full_name AS rm_name,
    ou.id AS branch_id,
    ou.code AS branch_code,
    ou.name AS branch_name,
    ou.region AS branch_region,
    bm.bm_name,
    p.name AS product,
    CASE lsc.code
        WHEN 'CLOSED' THEN 'Closed'
        ELSE 'Pending'
    END AS status,
    lst.code AS status_code,
    lst.name AS status_name,
    lst.outcome_type,
    CASE WHEN lsc.code = 'CLOSED' THEN lst.name ELSE NULL END AS closed_result,
    l.amount,
    at.code AS activity_type_code,
    at.name AS activity_type,
    at.kpi_channel,
    COALESCE(ast.name, lst.name) AS activity_result,
    COALESCE(NULLIF(BTRIM(a.location_address), ''), 'Lokasi Visit Terverifikasi') AS visit_location,
    a.latitude::double precision AS lat,
    a.longitude::double precision AS lng,
    a.occurred_at AS visited_at,
    (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date AS visited_date,
    a.photo_keys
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
      AND bm_r.is_branch_manager = TRUE
    ORDER BY bm_ua.is_primary DESC, bm_ua.valid_from DESC
    LIMIT 1
) bm ON TRUE
WHERE a.latitude IS NOT NULL
  AND a.longitude IS NOT NULL
  AND at.requires_geotag = TRUE
  AND lsc.code IN ('PENDING', 'CLOSED');

-- 2.5 v_leave_requests_enriched
CREATE OR REPLACE VIEW v_leave_requests_enriched AS
SELECT
    lr.id AS leave_request_id,
    lr.applicant_user_id,
    app_u.full_name AS applicant_name,
    app_u.sales_account AS applicant_sales_account,
    app_pos.name AS applicant_position,
    app_ou.id AS applicant_unit_id,
    app_ou.name AS applicant_unit_name,
    lr.approver_position_id,
    approver_pos.name AS approver_position_name,
    lt.id AS leave_type_id,
    lt.code AS leave_type_code,
    lt.name AS leave_type_name,
    ls.id AS status_id,
    ls.code AS status_code,
    ls.name AS status_name,
    lr.start_date,
    lr.end_date,
    fn_count_working_days(lr.start_date, lr.end_date) AS working_days,
    lr.reason,
    lr.attachment_keys,
    lr.submitted_at,
    dec_u.full_name AS decided_by_name,
    lr.decided_at
FROM leave_requests lr
JOIN users app_u ON app_u.id = lr.applicant_user_id
JOIN user_assignments app_ua ON app_ua.id = lr.applicant_assignment_id
JOIN positions app_pos ON app_pos.id = app_ua.position_id
JOIN organization_units app_ou ON app_ou.id = app_pos.organization_unit_id
JOIN positions approver_pos ON approver_pos.id = lr.approver_position_id
JOIN leave_types lt ON lt.id = lr.leave_type_id
JOIN leave_statuses ls ON ls.id = lr.status_id
LEFT JOIN users dec_u ON dec_u.id = lr.decided_by;

-- 2.6 v_leads_report (17-column report Single Source of Truth + filter metadata)
CREATE OR REPLACE VIEW v_leads_report AS
SELECT
    l.id AS lead_id,
    l.assigned_to_user_id,
    l.organization_unit_id,
    l.lead_type_id,
    lt.code AS lead_type_code,
    sc.code AS status_class_code,
    st.outcome_type,
    (sc.code <> 'CLOSED' OR (sc.code = 'CLOSED' AND st.outcome_type = 'WON')) AS is_pipeline_amount,
    l.created_at,
    (COALESCE(l.closed_at, l.updated_at, l.created_at) AT TIME ZONE 'Asia/Jakarta')::date AS effective_close_date,
    COALESCE(
        (last_act.occurred_at AT TIME ZONE 'Asia/Jakarta')::date,
        (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
    ) AS record_date,
    u.sales_account,
    COALESCE(sup.sales_account, u.sales_account) AS upline,
    c.reference_no,
    c.name AS client_name,
    lt.name AS leads_type,
    COALESCE(last_act.activity_name, 'System') AS activity,
    CASE WHEN sc.code = 'CLOSED' THEN st.name ELSE COALESCE(last_act.result_name, st.name) END AS result,
    (l.created_at AT TIME ZONE 'Asia/Jakarta')::date AS created_date,
    l.expired_date,
    CASE
        WHEN sc.code = 'CLOSED' THEN (COALESCE(l.closed_at, l.updated_at) AT TIME ZONE 'Asia/Jakarta')::date
        ELSE NULL
    END AS close_date,
    p.name AS product,
    seg.name AS product_category,
    COALESCE(l.amount, 0) AS amount,
    CASE sc.code
        WHEN 'CLOSED' THEN 'Closed'
        WHEN 'PENDING' THEN 'Pending'
        ELSE 'Open'
    END AS status,
    GREATEST(
        0,
        ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date - (l.created_at AT TIME ZONE 'Asia/Jakarta')::date)
    )::integer AS aging,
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
    SELECT at.name AS activity_name, ast.name AS result_name, a.occurred_at AS occurred_at
    FROM lead_activities la
    JOIN activities a ON a.id = la.activity_id
    JOIN activity_types at ON at.id = a.activity_type_id
    JOIN statuses ast ON ast.id = la.status_id
    WHERE la.lead_id = l.id
    ORDER BY a.occurred_at DESC, a.created_at DESC
    LIMIT 1
) last_act ON TRUE;
