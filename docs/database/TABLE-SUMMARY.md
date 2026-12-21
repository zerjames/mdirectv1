# Ringkasan tabel dan field

36 tabel. Penghubung tanpa timestamp: user_roles, user_monitoring_scopes, customer_segments, lead_activities, user_targets.

| Tabel | Field |
|---|---|
| `organization_units` | `id`, `parent_unit_id`, `code`, `name`, `address`, `region`, `is_active`, `created_at`, `updated_at` |
| `positions` | `id`, `organization_unit_id`, `reports_to_position_id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `roles` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `users` | `id`, `username`, `sales_account`, `full_name`, `password_hash`, `avatar_object_key`, `is_active`, `created_at`, `updated_at` |
| `user_assignments` | `id`, `user_id`, `position_id`, `is_primary`, `valid_from`, `valid_until`, `created_at`, `updated_at` |
| `user_roles` | `user_id`, `role_id` |
| `user_monitoring_scopes` | `user_id`, `organization_unit_id` |
| `logins` | `id`, `user_id`, `session_token_hash`, `logged_in_at`, `expires_at`, `last_seen_at`, `logged_out_at`, `revoked_at`, `created_at`, `updated_at` |
| `customer_categories` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `segments` | `id`, `code`, `name`, `is_active`, `description`, `created_at`, `updated_at` |
| `products` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `lead_types` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `lead_sources` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `status_classes` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `activity_types` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `lead_event_types` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `customers` | `id`, `reference_no`, `name`, `customer_category_id`, `created_at`, `updated_at` |
| `customer_segments` | `customer_id`, `segment_id` |
| `statuses` | `id`, `code`, `name`, `is_active`, `status_class_id`, `description`, `created_at`, `updated_at` |
| `leads` | `id`, `customer_id`, `segment_id`, `product_id`, `organization_unit_id`, `lead_type_id`, `source_id`, `created_by`, `assigned_to_user_id`, `current_status_id`, `amount`, `currency_code`, `expired_date`, `due_date`, `closed_at`, `remarks`, `created_at`, `updated_at` |
| `activities` | `id`, `activity_type_id`, `performed_by`, `occurred_at`, `description`, `photo_keys`, `latitude`, `longitude`, `location_address`, `created_at`, `updated_at` |
| `lead_activities` | `lead_id`, `activity_id`, `status_id`, `next_action_date`, `remarks` |
| `lead_events` | `id`, `lead_id`, `event_type_id`, `actor_user_id`, `previous_status_id`, `new_status_id`, `previous_owner_id`, `new_owner_id`, `occurred_at`, `remarks`, `created_at`, `updated_at` |
| `lead_comments` | `id`, `lead_id`, `author_user_id`, `body`, `created_at`, `updated_at` |
| `work_modes` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `leave_types` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `leave_statuses` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `leave_requests` | `id`, `applicant_user_id`, `applicant_assignment_id`, `approver_position_id`, `leave_type_id`, `status_id`, `start_date`, `end_date`, `reason`, `attachment_keys`, `submitted_at`, `decided_by`, `decided_at`, `created_at`, `updated_at` |
| `attendance` | `id`, `user_id`, `business_date`, `work_mode_id`, `leave_request_id`, `created_at`, `updated_at` |
| `content_types` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `content_categories` | `id`, `code`, `name`, `is_active`, `created_at`, `updated_at` |
| `content_items` | `id`, `content_type_id`, `category_id`, `created_by`, `title`, `subtitle`, `body`, `media_keys`, `published_at`, `is_featured`, `is_active`, `created_at`, `updated_at` |
| `content_target_rules` | `id`, `content_item_id`, `user_id`, `organization_unit_id`, `position_id`, `role_id`, `lead_id`, `product_id`, `segment_id`, `lead_type_id`, `status_class_id`, `include_descendants`, `created_at`, `updated_at` |
| `content_deliveries` | `id`, `content_item_id`, `user_id`, `is_read`, `created_at`, `updated_at` |
| `targets` | `id`, `name`, `target_value`, `description`, `is_active`, `created_at`, `updated_at` |
| `user_targets` | `user_id`, `target_id` |
