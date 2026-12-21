-- $1 uuid = lead id, after checking the caller's permitted lead scope.
WITH pipeline AS (
    SELECT a.id, 'ACTIVITY'::text AS source,
           a.occurred_at,a.created_at,a.performed_by AS actor_user_id,
           t.name::text AS event_name,la.status_id,
           la.next_action_date,la.remarks
    FROM lead_activities la JOIN activities a ON a.id=la.activity_id
    JOIN activity_types t ON t.id=a.activity_type_id
    WHERE la.lead_id=$1::uuid
    UNION ALL
    SELECT e.id,'EVENT'::text,e.occurred_at,e.created_at,e.actor_user_id,
           t.name::text,e.new_status_id,NULL::date,e.remarks
    FROM lead_events e JOIN lead_event_types t ON t.id=e.event_type_id
    WHERE e.lead_id=$1::uuid
)
SELECT p.*,u.full_name AS actor_name,s.name AS status_description,
       c.code AS status_class
FROM pipeline p LEFT JOIN users u ON u.id=p.actor_user_id
LEFT JOIN statuses s ON s.id=p.status_id
LEFT JOIN status_classes c ON c.id=s.status_class_id
ORDER BY p.occurred_at,p.created_at,p.source,p.id;
-- Events contain non-follow-up incidents only, so there is no duplicate
-- follow-up event to filter. Status for a shared activity comes from its
-- lead_activities row, not from the shared activities record.
