-- PostgreSQL SELECT example, not an authorization implementation.
-- $1 uuid = authenticated actor, $2 date = Jakarta business date (NULL=today),
-- $3 boolean = include current position descendants, server-authorized only.
-- Current team attribution uses current assignments, not historical employment.
WITH RECURSIVE
input AS (
    SELECT $1::uuid AS actor_id,
           COALESCE($2::date,(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date) AS business_date,
           COALESCE($3::boolean,FALSE) AS include_team,
           CURRENT_TIMESTAMP AS as_of
),
active_assignments AS (
    SELECT a.user_id,a.position_id
    FROM user_assignments a JOIN users u ON u.id=a.user_id
    JOIN positions s ON s.id=a.position_id CROSS JOIN input p
    WHERE u.is_active AND s.is_active AND a.valid_from<=p.as_of
      AND (a.valid_until IS NULL OR a.valid_until>p.as_of)
),
report_positions(position_id) AS (
    SELECT a.position_id FROM active_assignments a CROSS JOIN input p
    WHERE a.user_id=p.actor_id
    UNION
    SELECT s.id FROM positions s
    JOIN report_positions parent ON s.reports_to_position_id=parent.position_id
    CROSS JOIN input p WHERE p.include_team AND s.is_active
),
actors(user_id) AS (
    SELECT actor_id FROM input
    UNION
    SELECT a.user_id FROM active_assignments a
    JOIN report_positions p ON p.position_id=a.position_id
    CROSS JOIN input i WHERE i.include_team
),
bounds AS (
    SELECT business_date,
           business_date::timestamp AT TIME ZONE 'Asia/Jakarta' AS start_at,
           (business_date+1)::timestamp AT TIME ZONE 'Asia/Jakarta' AS end_at
    FROM input
),
lead_counts AS (
    SELECT COUNT(*) AS leads_created
    FROM leads l JOIN actors a ON a.user_id=l.created_by CROSS JOIN bounds b
    WHERE l.created_at>=b.start_at AND l.created_at<b.end_at
),
activity_counts AS (
    SELECT COUNT(DISTINCT a.id) AS follow_up_activities,
           COUNT(*) AS lead_follow_up_records,
           COUNT(DISTINCT la.lead_id) AS leads_followed_up
    FROM activities a JOIN actors actor ON actor.user_id=a.performed_by
    JOIN lead_activities la ON la.activity_id=a.id CROSS JOIN bounds b
    WHERE a.occurred_at>=b.start_at AND a.occurred_at<b.end_at
)
SELECT b.business_date,l.leads_created,a.follow_up_activities,
       a.lead_follow_up_records,a.leads_followed_up
FROM bounds b CROSS JOIN lead_counts l CROSS JOIN activity_counts a;

-- One shared visit for two leads = 1 activity, 2 lead records, 2 distinct leads.
-- User creations use created_by, not current assigned_to_user_id.
-- System creations with created_by NULL are not attributed to a user.
-- Headquarters unit-scope reporting is a separate filter on organization_units
-- descendants and leads.organization_unit_id; no global access is implied here.
