package com.muamalat.mdirect.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Resolves user profiles, active positions, supervisor chain, monitoring scopes,
 * attendance status, and assigned targets directly from the 36-table PostgreSQL schema.
 */
@Service
public class UserContextService {
    private final JdbcTemplate jdbc;

    public UserContextService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Map<String, Object>> findActiveUserAuthRecord(String identifier) {
        if (identifier == null || identifier.isBlank()) return Optional.empty();
        String trimmed = identifier.trim();
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, username, sales_account, full_name, password_hash, avatar_object_key
                FROM users
                WHERE is_active = TRUE
                  AND (LOWER(username) = LOWER(?) OR LOWER(sales_account) = LOWER(?))
                LIMIT 1
                """, trimmed, trimmed);
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    public Optional<UUID> resolveUserIdByKey(String key) {
        if (key == null || key.isBlank()) return Optional.empty();
        String trimmed = key.trim();
        try {
            UUID asUuid = UUID.fromString(trimmed);
            List<UUID> found = jdbc.queryForList("SELECT id FROM users WHERE id = ?", UUID.class, asUuid);
            if (!found.isEmpty()) return Optional.of(found.get(0));
        } catch (IllegalArgumentException ignored) {
            // Fall through to sales_account / username lookup
        }
        List<UUID> found = jdbc.queryForList("""
                SELECT id FROM users
                WHERE LOWER(sales_account) = LOWER(?) OR LOWER(username) = LOWER(?)
                LIMIT 1
                """, UUID.class, trimmed, trimmed);
        return found.isEmpty() ? Optional.empty() : Optional.of(found.get(0));
    }

    public Map<String, Object> buildUserDto(UUID userId) {
        List<Map<String, Object>> userRows = jdbc.queryForList("""
                SELECT id, username, sales_account, full_name, avatar_object_key, is_active
                FROM users
                WHERE id = ?
                """, userId);
        if (userRows.isEmpty()) return null;
        Map<String, Object> u = userRows.get(0);

        // Primary active assignment (fallback to any active assignment)
        List<Map<String, Object>> assignRows = jdbc.queryForList("""
                SELECT ua.id AS assignment_id,
                       ua.is_primary,
                       p.id AS position_id,
                       p.code AS position_code,
                       p.name AS position_name,
                       p.reports_to_position_id,
                       ou.id AS unit_id,
                       ou.code AS unit_code,
                       ou.name AS unit_name,
                       ou.region AS unit_region,
                       sup_pos.name AS upline_position_name,
                       sup_u.id AS upline_user_id,
                       sup_u.full_name AS upline_name,
                       sup_u.sales_account AS upline_sales_account
                FROM user_assignments ua
                JOIN positions p ON p.id = ua.position_id
                JOIN organization_units ou ON ou.id = p.organization_unit_id
                LEFT JOIN positions sup_pos ON sup_pos.id = p.reports_to_position_id
                LEFT JOIN user_assignments sup_ua
                       ON sup_ua.position_id = sup_pos.id
                      AND sup_ua.valid_from <= CURRENT_TIMESTAMP
                      AND (sup_ua.valid_until IS NULL OR sup_ua.valid_until > CURRENT_TIMESTAMP)
                LEFT JOIN users sup_u ON sup_u.id = sup_ua.user_id AND sup_u.is_active = TRUE
                WHERE ua.user_id = ?
                  AND p.is_active = TRUE
                  AND ua.valid_from <= CURRENT_TIMESTAMP
                  AND (ua.valid_until IS NULL OR ua.valid_until > CURRENT_TIMESTAMP)
                ORDER BY ua.is_primary DESC, ua.valid_from DESC
                """, userId);

        Map<String, Object> primary = assignRows.isEmpty() ? Map.of() : assignRows.get(0);

        List<String> roleCodes = jdbc.queryForList("""
                SELECT r.code
                FROM user_roles ur
                JOIN roles r ON r.id = ur.role_id
                WHERE ur.user_id = ? AND r.is_active = TRUE
                ORDER BY r.code ASC
                """, String.class, userId);

        Integer monitorScopeCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM user_monitoring_scopes WHERE user_id = ?",
                Integer.class, userId
        );

        Integer directSubordinatePosCount = jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM user_assignments ua
                JOIN positions child ON child.reports_to_position_id = ua.position_id AND child.is_active = TRUE
                WHERE ua.user_id = ?
                  AND ua.valid_from <= CURRENT_TIMESTAMP
                  AND (ua.valid_until IS NULL OR ua.valid_until > CURRENT_TIMESTAMP)
                """, Integer.class, userId);

        boolean isHq = (monitorScopeCount != null && monitorScopeCount > 0)
                || roleCodes.stream().anyMatch(c -> c.toUpperCase().contains("HQ"));
        boolean isSpv = isHq
                || (directSubordinatePosCount != null && directSubordinatePosCount > 0)
                || roleCodes.stream().anyMatch(c -> {
                    String up = c.toUpperCase();
                    return up.contains("SUPERVISOR") || up.contains("SPV") || up.contains("HEAD") || up.contains("BM");
                });

        String uiRole = isHq ? "HQ" : (isSpv ? "SPV" : "RM");

        // Today's attendance in Asia/Jakarta business date
        List<Map<String, Object>> attRows = jdbc.queryForList("""
                SELECT a.id AS attendance_id,
                       a.business_date,
                       wm.code AS work_mode_code,
                       wm.name AS work_mode_name,
                       a.leave_request_id,
                       a.created_at
                FROM attendance a
                JOIN work_modes wm ON wm.id = a.work_mode_id
                WHERE a.user_id = ?
                  AND a.business_date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
                LIMIT 1
                """, userId);

        String attendanceToday = null;
        String attendanceCheckedInAt = null;
        if (!attRows.isEmpty()) {
            attendanceToday = String.valueOf(attRows.get(0).get("work_mode_code"));
            Object createdAt = attRows.get(0).get("created_at");
            attendanceCheckedInAt = createdAt != null ? createdAt.toString() : null;
        }

        // Assigned active targets from targets + user_targets
        List<Map<String, Object>> targets = jdbc.queryForList("""
                SELECT t.id::text AS "targetId",
                       t.name,
                       t.target_value AS "targetValue",
                       t.description
                FROM user_targets ut
                JOIN targets t ON t.id = ut.target_id
                WHERE ut.user_id = ? AND t.is_active = TRUE
                ORDER BY t.name ASC
                """, userId);

        // Unread content count
        Integer unreadContentCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM content_deliveries WHERE user_id = ? AND is_read = FALSE",
                Integer.class, userId
        );

        String salesAccount = String.valueOf(u.get("sales_account"));

        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("userId", u.get("id").toString());
        dto.put("username", u.get("username"));
        dto.put("salesAccount", salesAccount);
        dto.put("nik", salesAccount);
        dto.put("name", u.get("full_name"));
        dto.put("position", primary.getOrDefault("position_name", "Staff"));
        dto.put("positionCode", primary.get("position_code"));
        dto.put("positionId", primary.get("position_id") != null ? primary.get("position_id").toString() : null);
        dto.put("assignmentId", primary.get("assignment_id") != null ? primary.get("assignment_id").toString() : null);
        dto.put("unitId", primary.get("unit_id") != null ? primary.get("unit_id").toString() : null);
        dto.put("unitCode", primary.get("unit_code"));
        dto.put("unitName", primary.getOrDefault("unit_name", "Bank Muamalat"));
        dto.put("region", primary.get("unit_region"));
        dto.put("role", uiRole);
        dto.put("roles", roleCodes);
        dto.put("canMonitorTeam", isSpv);
        dto.put("mktCodes", primary.getOrDefault("unit_code", salesAccount));
        dto.put("uplineNik", primary.get("upline_sales_account"));
        dto.put("uplineSalesAccount", primary.get("upline_sales_account"));
        dto.put("uplineName", primary.get("upline_name"));
        dto.put("uplinePositionName", primary.get("upline_position_name"));
        dto.put("attendanceToday", attendanceToday);
        dto.put("attendanceCheckedInAt", attendanceCheckedInAt);
        dto.put("targets", targets);
        dto.put("unreadContentCount", unreadContentCount != null ? unreadContentCount : 0);
        return dto;
    }

    /**
     * Returns all monitored team user IDs (excluding viewerId itself), combining:
     * 1) Descendant positions of all active assignments of viewerId (reports_to_position_id tree)
     * 2) Active users in organization_units covered by user_monitoring_scopes and their descendants.
     */
    public List<UUID> getMonitoredUserIds(UUID viewerId) {
        return jdbc.queryForList("""
                WITH RECURSIVE
                active_assignments AS (
                    SELECT a.user_id, a.position_id, p.organization_unit_id
                    FROM user_assignments a
                    JOIN users u ON u.id = a.user_id
                    JOIN positions p ON p.id = a.position_id
                    WHERE u.is_active = TRUE
                      AND p.is_active = TRUE
                      AND a.valid_from <= CURRENT_TIMESTAMP
                      AND (a.valid_until IS NULL OR a.valid_until > CURRENT_TIMESTAMP)
                ),
                pos_tree(position_id) AS (
                    SELECT position_id FROM active_assignments WHERE user_id = ?
                    UNION
                    SELECT p.id
                    FROM positions p
                    JOIN pos_tree pt ON p.reports_to_position_id = pt.position_id
                    WHERE p.is_active = TRUE
                ),
                unit_tree(unit_id) AS (
                    SELECT organization_unit_id FROM user_monitoring_scopes WHERE user_id = ?
                    UNION
                    SELECT ou.id
                    FROM organization_units ou
                    JOIN unit_tree ut ON ou.parent_unit_id = ut.unit_id
                    WHERE ou.is_active = TRUE
                )
                SELECT DISTINCT aa.user_id
                FROM active_assignments aa
                WHERE aa.user_id <> ?
                  AND (
                    aa.position_id IN (SELECT position_id FROM pos_tree)
                    OR aa.organization_unit_id IN (SELECT unit_id FROM unit_tree)
                  )
                """, UUID.class, viewerId, viewerId, viewerId);
    }

    public boolean canViewUser(UUID viewerId, UUID targetUserId) {
        if (viewerId.equals(targetUserId)) return true;
        return getMonitoredUserIds(viewerId).contains(targetUserId);
    }

    public boolean isSupervisorOrAbove(UUID userId) {
        if (userId == null) return false;
        Boolean active = jdbc.queryForList("SELECT is_active FROM users WHERE id = ?", Boolean.class, userId)
                .stream().findFirst().orElse(false);
        if (!Boolean.TRUE.equals(active)) return false;
        Map<String, Object> dto = buildUserDto(userId);
        return dto != null && Boolean.TRUE.equals(dto.get("canMonitorTeam"));
    }

    public boolean isRmRoleAccount(UUID userId) {
        if (userId == null) return false;
        Map<String, Object> dto = buildUserDto(userId);
        if (dto == null) return false;
        return "RM".equals(dto.get("role")) && !Boolean.TRUE.equals(dto.get("canMonitorTeam"));
    }

    public boolean isActiveRmAccount(UUID userId) {
        if (userId == null) return false;
        Boolean active = jdbc.queryForList("SELECT is_active FROM users WHERE id = ?", Boolean.class, userId)
                .stream().findFirst().orElse(false);
        return Boolean.TRUE.equals(active) && isRmRoleAccount(userId);
    }

    public UUID getPrimaryUnitId(UUID userId) {
        List<UUID> unitIds = jdbc.queryForList("""
                SELECT p.organization_unit_id
                FROM user_assignments ua
                JOIN positions p ON p.id = ua.position_id
                WHERE ua.user_id = ?
                  AND p.is_active = TRUE
                  AND ua.valid_from <= CURRENT_TIMESTAMP
                  AND (ua.valid_until IS NULL OR ua.valid_until > CURRENT_TIMESTAMP)
                ORDER BY ua.is_primary DESC, ua.valid_from DESC
                LIMIT 1
                """, UUID.class, userId);
        return unitIds.isEmpty() ? null : unitIds.get(0);
    }

    /**
     * Checks whether viewerId can inspect a specific lead:
     * 1) Owner or supervisor/HQ monitoring the current owner.
     * 2) Supervisor/BM/HQ who recorded an event on this lead (e.g., reassigned it)
     *    or monitors a previous owner recorded in lead_events.
     */
    public boolean canViewLead(UUID viewerId, UUID leadId, UUID ownerId) {
        if (canViewUser(viewerId, ownerId)) return true;
        if (!isSupervisorOrAbove(viewerId)) return false;

        Integer actorMatch = jdbc.queryForObject(
                "SELECT COUNT(*) FROM lead_events WHERE lead_id = ? AND actor_user_id = ?",
                Integer.class, leadId, viewerId
        );
        if (actorMatch != null && actorMatch > 0) return true;

        List<UUID> monitored = getMonitoredUserIds(viewerId);
        if (monitored.isEmpty()) return false;
        String placeholders = String.join(",", Collections.nCopies(monitored.size(), "?"));
        List<Object> params = new ArrayList<>();
        params.add(leadId);
        params.addAll(monitored);
        Integer prevOwnerMatch = jdbc.queryForObject(
                "SELECT COUNT(*) FROM lead_events WHERE lead_id = ? AND previous_owner_id IN (" + placeholders + ")",
                Integer.class, params.toArray()
        );
        return prevOwnerMatch != null && prevOwnerMatch > 0;
    }

    public boolean hasUnrestrictedHqRole(UUID userId) {
        if (userId == null) return false;
        Integer monitorScopeCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM user_monitoring_scopes WHERE user_id = ?",
                Integer.class, userId
        );
        if (monitorScopeCount != null && monitorScopeCount > 0) {
            return false; // Scoped explicitly via user_monitoring_scopes (root for HQ, regional unit for RH)
        }
        List<String> roleCodes = jdbc.queryForList("""
                SELECT r.code
                FROM user_roles ur
                JOIN roles r ON r.id = ur.role_id
                WHERE ur.user_id = ? AND r.is_active = TRUE
                """, String.class, userId);
        return roleCodes.stream().anyMatch(c -> c.toUpperCase().contains("HQ"));
    }

    /**
     * Returns whether targetRmId is an active RM inside actorId's allowed reassignment hierarchy/scope:
     * - SPV/BM: strictly active RMs under their reports_to_position_id hierarchy (getMonitoredUserIds).
     * - RH/HQ: strictly active RMs within their user_monitoring_scopes unit tree (all active RMs if HQ root or unscoped HQ role).
     */
    public boolean isRmWithinAssignableScope(UUID actorId, UUID targetRmId) {
        if (actorId == null || targetRmId == null) return false;
        if (!isSupervisorOrAbove(actorId) || !isActiveRmAccount(targetRmId)) return false;
        if (hasUnrestrictedHqRole(actorId)) return true;
        return getMonitoredUserIds(actorId).contains(targetRmId);
    }

    /**
     * Lists active RM accounts strictly within viewerId's hierarchy / monitoring scope
     * (excluding SPV/BM/RH/HQ accounts).
     */
    public List<Map<String, Object>> listAssignableRmAccounts(UUID viewerId) {
        if (viewerId == null || !isSupervisorOrAbove(viewerId)) {
            return List.of();
        }
        List<UUID> candidateUserIds = hasUnrestrictedHqRole(viewerId)
                ? jdbc.queryForList("SELECT id FROM users WHERE is_active = TRUE ORDER BY sales_account ASC, full_name ASC", UUID.class)
                : getMonitoredUserIds(viewerId);

        List<Map<String, Object>> rms = new ArrayList<>();
        for (UUID uid : candidateUserIds) {
            Map<String, Object> dto = buildUserDto(uid);
            if (dto == null) continue;
            if (!"RM".equals(dto.get("role")) || Boolean.TRUE.equals(dto.get("canMonitorTeam"))) {
                continue;
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("userId", dto.get("userId"));
            item.put("username", dto.get("username"));
            item.put("salesAccount", dto.get("salesAccount"));
            item.put("nik", dto.get("salesAccount"));
            item.put("name", dto.get("name"));
            item.put("position", dto.get("position"));
            item.put("unitId", dto.get("unitId"));
            item.put("unitCode", dto.get("unitCode"));
            item.put("unitName", dto.get("unitName"));
            item.put("region", dto.get("region"));
            item.put("role", "RM");
            item.put("attendanceToday", dto.get("attendanceToday") != null ? dto.get("attendanceToday") : "Belum Check-In");
            item.put("inMyTeam", true);
            rms.add(item);
        }
        rms.sort(Comparator
                .comparing((Map<String, Object> m) -> String.valueOf(m.getOrDefault("salesAccount", "")))
                .thenComparing(m -> String.valueOf(m.getOrDefault("name", ""))));
        return rms;
    }

    public List<UUID> getActivePositionIds(UUID userId) {
        return jdbc.queryForList("""
                SELECT position_id
                FROM user_assignments
                WHERE user_id = ?
                  AND valid_from <= CURRENT_TIMESTAMP
                  AND (valid_until IS NULL OR valid_until > CURRENT_TIMESTAMP)
                """, UUID.class, userId);
    }
}
