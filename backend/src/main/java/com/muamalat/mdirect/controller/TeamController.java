package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.service.LeadAutoCloseService;
import com.muamalat.mdirect.service.UserContextService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.Paths;
import java.sql.Date;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class TeamController {
    private static final ZoneId JAKARTA = ZoneId.of("Asia/Jakarta");
    private static final int DAILY_CALL_TARGET = 10;
    private static final int DAILY_VISIT_TARGET = 2;

    private final UserContextService userContext;
    private final JdbcTemplate jdbc;
    private final LeadAutoCloseService leadAutoCloseService;

    public TeamController(UserContextService userContext, JdbcTemplate jdbc, LeadAutoCloseService leadAutoCloseService) {
        this.userContext = userContext;
        this.jdbc = jdbc;
        this.leadAutoCloseService = leadAutoCloseService;
    }

    @GetMapping("/team")
    public ResponseEntity<?> monitoringTeam(Authentication auth) {
        leadAutoCloseService.autoCloseOverdueLeads();
        UUID viewerId = UUID.fromString(auth.getName());
        Map<String, Object> supervisor = userContext.buildUserDto(viewerId);
        if (supervisor == null) return ResponseEntity.status(404).build();

        List<UUID> memberIds = userContext.getMonitoredUserIds(viewerId);
        List<Map<String, Object>> members = new ArrayList<>();

        for (UUID memberId : memberIds) {
            Map<String, Object> u = userContext.buildUserDto(memberId);
            if (u == null) continue;

            Map<String, Object> counts = jdbc.queryForMap("""
                    SELECT
                        COUNT(l.id) FILTER (
                            WHERE sc.code <> 'CLOSED'
                              AND EXISTS (
                                  SELECT 1 FROM lead_activities la
                                  JOIN activities a ON a.id = la.activity_id
                                  WHERE la.lead_id = l.id
                                    AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
                              )
                        )::int AS actioned_count,
                        COUNT(l.id) FILTER (WHERE sc.code <> 'CLOSED')::int AS active_count,
                        COUNT(l.id) FILTER (WHERE sc.code = 'CLOSED')::int AS closed_count,
                        COUNT(l.id) FILTER (
                            WHERE (
                                sc.code <> 'CLOSED'
                                AND l.due_date IS NOT NULL
                                AND l.due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
                            )
                            OR (
                                sc.code = 'CLOSED'
                                AND (UPPER(st.code) = 'CLOSED_BY_SYSTEM' OR LOWER(st.name) LIKE '%closed by system%')
                            )
                        )::int AS overdue_count
                    FROM leads l
                    JOIN statuses st ON st.id = l.current_status_id
                    JOIN status_classes sc ON sc.id = st.status_class_id
                    WHERE l.assigned_to_user_id = ?
                    """, memberId);

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("userId", u.get("userId"));
            m.put("username", u.get("username"));
            m.put("salesAccount", u.get("salesAccount"));
            m.put("nik", u.get("salesAccount"));
            m.put("name", u.get("name"));
            m.put("position", u.get("position"));
            m.put("role", u.get("role"));
            m.put("unitId", u.get("unitId"));
            m.put("unitCode", u.get("unitCode"));
            m.put("unitName", u.get("unitName"));
            m.put("region", u.get("region"));
            m.put("mktCodes", u.get("unitCode") != null ? u.get("unitCode") : u.get("salesAccount"));
            m.put("attendanceToday", u.get("attendanceToday") != null ? u.get("attendanceToday") : "Belum Check-In");
            m.put("actionedCount", counts.get("actioned_count"));
            m.put("activeCount", counts.get("active_count"));
            m.put("closedCount", counts.get("closed_count"));
            m.put("overdueCount", counts.get("overdue_count"));
            members.add(m);
        }

        members.sort(Comparator.comparing(m -> String.valueOf(m.getOrDefault("salesAccount", ""))));

        return ResponseEntity.ok(Map.of(
                "supervisor", supervisor,
                "members", members
        ));
    }

    @GetMapping("/team/rms")
    public ResponseEntity<?> assignableRms(
            Authentication auth,
            @RequestParam(required = false) UUID excludeUserId
    ) {
        UUID viewerId = UUID.fromString(auth.getName());
        if (!userContext.isSupervisorOrAbove(viewerId)) {
            return ResponseEntity.status(403).body(Map.of(
                    "message", "Hanya Supervisor, Branch Manager, atau HQ yang dapat mengakses daftar akun RM."
            ));
        }

        List<Map<String, Object>> rms = userContext.listAssignableRmAccounts(viewerId);
        if (excludeUserId != null) {
            String excludeStr = excludeUserId.toString();
            rms = rms.stream()
                    .filter(rm -> !excludeStr.equals(String.valueOf(rm.get("userId"))))
                    .toList();
        }
        return ResponseEntity.ok(rms);
    }

    @GetMapping("/team/{memberKey}/leads")
    public ResponseEntity<?> downlineLeads(
            Authentication auth,
            @PathVariable String memberKey,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String ref,
            @RequestParam(required = false) String client
    ) {
        leadAutoCloseService.autoCloseOverdueLeads();
        UUID viewerId = UUID.fromString(auth.getName());
        Optional<UUID> targetOpt = userContext.resolveUserIdByKey(memberKey);
        if (targetOpt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("message", "Staff tidak ditemukan"));
        }
        UUID targetId = targetOpt.get();
        if (!userContext.canViewUser(viewerId, targetId)) {
            return ResponseEntity.status(403).body(Map.of("message", "Anda tidak memiliki izin memonitor staff ini."));
        }
        return ResponseEntity.ok(Map.of(
                "staff", userContext.buildUserDto(targetId),
                "leads", LeadController.queryLeadsForOwner(jdbc, targetId, status, ref, client)
        ));
    }

    @GetMapping("/team/visits")
    public List<Map<String, Object>> teamVisits(
            Authentication auth,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate
    ) {
        leadAutoCloseService.autoCloseOverdueLeads();
        UUID viewerId = UUID.fromString(auth.getName());
        List<UUID> scopeUsers = new ArrayList<>(userContext.getMonitoredUserIds(viewerId));
        scopeUsers.add(viewerId);

        LocalDate start = parseDateOrNull(startDate);
        LocalDate end = parseDateOrNull(endDate);
        if (start != null && end != null && start.isAfter(end)) {
            LocalDate tmp = start;
            start = end;
            end = tmp;
        }

        String placeholders = String.join(",", Collections.nCopies(scopeUsers.size(), "?"));
        StringBuilder sql = new StringBuilder("""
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
                  AND (a.performed_by IN (%s) OR l.assigned_to_user_id IN (%s))
                """.formatted(placeholders, placeholders));

        List<Object> params = new ArrayList<>();
        params.addAll(scopeUsers);
        params.addAll(scopeUsers);

        if (start != null) {
            sql.append(" AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date >= ?");
            params.add(Date.valueOf(start));
        }
        if (end != null) {
            sql.append(" AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date <= ?");
            params.add(Date.valueOf(end));
        }

        sql.append(" ORDER BY a.occurred_at DESC, a.created_at DESC LIMIT 300");

        return jdbc.queryForList(sql.toString(), params.toArray()).stream().map(raw -> {
            Map<String, Object> m = new LinkedHashMap<>(raw);
            List<String> keys = LeadController.extractStringList(m.remove("photoKeys"));
            m.put("photoPath", keys.isEmpty() ? null : "/uploads/" + keys.get(0));
            m.put("photoName", keys.isEmpty() ? null : Paths.get(keys.get(0)).getFileName().toString());
            if (m.get("visitedAt") != null) m.put("visitedAt", m.get("visitedAt").toString());
            return m;
        }).toList();
    }

    @GetMapping("/dashboard/summary")
    public Map<String, Object> dashboardSummary(
            Authentication auth,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate
    ) {
        leadAutoCloseService.autoCloseOverdueLeads();
        UUID viewerId = UUID.fromString(auth.getName());
        Map<String, Object> userDto = userContext.buildUserDto(viewerId);
        boolean isSpv = Boolean.TRUE.equals(userDto.get("canMonitorTeam"));

        LocalDate today = LocalDate.now(JAKARTA);
        LocalDate end = parseDateOrNull(endDate);
        if (end == null) end = today;
        LocalDate start = parseDateOrNull(startDate);
        if (start == null) start = end.minusDays(6);
        if (start.isAfter(end)) {
            LocalDate tmp = start;
            start = end;
            end = tmp;
        }
        long rawDays = ChronoUnit.DAYS.between(start, end) + 1;
        if (rawDays > 366) {
            start = end.minusDays(365);
            rawDays = 366;
        }
        int rangeDays = (int) Math.max(1, rawDays);

        List<UUID> scopeUsers = new ArrayList<>();
        List<UUID> rmUsers = new ArrayList<>();
        if (isSpv) {
            List<UUID> monitored = userContext.getMonitoredUserIds(viewerId);
            scopeUsers.addAll(monitored);
            for (UUID uid : monitored) {
                if (userContext.isRmRoleAccount(uid)) {
                    rmUsers.add(uid);
                }
            }
        }
        if (scopeUsers.isEmpty()) {
            scopeUsers.add(viewerId);
        }
        int activeRmCount = isSpv ? Math.max(1, rmUsers.isEmpty() ? scopeUsers.size() : rmUsers.size()) : 1;

        String placeholders = String.join(",", Collections.nCopies(scopeUsers.size(), "?"));

        String trendSql = """
                SELECT (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date::text AS day_key,
                       at.code AS activity_code,
                       at.name AS activity_name,
                       COUNT(DISTINCT a.id)::int AS cnt
                FROM activities a
                JOIN activity_types at ON at.id = a.activity_type_id
                WHERE a.performed_by IN (%s)
                  AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date >= ?
                  AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date <= ?
                GROUP BY 1, 2, 3
                """.formatted(placeholders);

        List<Object> trendArgs = new ArrayList<>(scopeUsers);
        trendArgs.add(Date.valueOf(start));
        trendArgs.add(Date.valueOf(end));
        List<Map<String, Object>> trendRows = jdbc.queryForList(trendSql, trendArgs.toArray());

        Map<String, int[]> byDay = new LinkedHashMap<>();
        for (LocalDate cur = start; !cur.isAfter(end); cur = cur.plusDays(1)) {
            byDay.put(cur.toString(), new int[]{0, 0}); // [0]=visit, [1]=call
        }

        int totalVisits = 0;
        int totalCalls = 0;
        for (Map<String, Object> r : trendRows) {
            String dayKey = String.valueOf(r.get("day_key"));
            String code = String.valueOf(r.get("activity_code"));
            String name = String.valueOf(r.get("activity_name"));
            int cnt = ((Number) r.get("cnt")).intValue();
            int[] pair = byDay.computeIfAbsent(dayKey, k -> new int[]{0, 0});
            if (MasterController.requiresGeotag(code, name)) {
                pair[0] += cnt;
                totalVisits += cnt;
            } else {
                pair[1] += cnt;
                totalCalls += cnt;
            }
        }

        List<Map<String, Object>> activityTrend = new ArrayList<>();
        for (var e : byDay.entrySet()) {
            activityTrend.add(Map.of(
                    "dateKey", e.getKey(),
                    "visit", e.getValue()[0],
                    "call", e.getValue()[1],
                    "total", e.getValue()[0] + e.getValue()[1]
            ));
        }

        // Count CUTI days inside the range so activeDays reflects working days (min 1)
        List<UUID> cutiTargetUsers = (isSpv && !rmUsers.isEmpty()) ? rmUsers : scopeUsers;
        String cutiPlaceholders = String.join(",", Collections.nCopies(cutiTargetUsers.size(), "?"));
        List<Object> cutiArgs = new ArrayList<>(cutiTargetUsers);
        cutiArgs.add(Date.valueOf(start));
        cutiArgs.add(Date.valueOf(end));
        Integer cutiPersonDays = jdbc.queryForObject("""
                SELECT COUNT(*)::int
                FROM attendance att
                JOIN work_modes wm ON wm.id = att.work_mode_id
                WHERE att.user_id IN (%s)
                  AND UPPER(wm.code) = 'CUTI'
                  AND att.business_date >= ?
                  AND att.business_date <= ?
                """.formatted(cutiPlaceholders), Integer.class, cutiArgs.toArray());
        int cutiDays = cutiPersonDays != null ? cutiPersonDays : 0;

        int activeDays;
        double denominator;
        if (isSpv) {
            activeDays = rangeDays;
            denominator = Math.max(1, (long) activeRmCount * rangeDays - cutiDays);
        } else {
            activeDays = Math.max(1, rangeDays - cutiDays);
            denominator = activeDays;
        }

        double avgCallPerDay = BigDecimal.valueOf(totalCalls / denominator)
                .setScale(1, RoundingMode.HALF_UP)
                .doubleValue();
        double avgVisitPerDay = BigDecimal.valueOf(totalVisits / denominator)
                .setScale(1, RoundingMode.HALF_UP)
                .doubleValue();

        String dailySql = """
                SELECT
                    (SELECT COUNT(*)::int FROM leads l
                     WHERE l.created_by IN (%s)
                       AND (l.created_at AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date) AS leads_created,
                    (SELECT COUNT(DISTINCT a.id)::int FROM activities a
                     WHERE a.performed_by IN (%s)
                       AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date) AS follow_up_activities,
                    (SELECT COUNT(DISTINCT la.lead_id)::int FROM activities a
                     JOIN lead_activities la ON la.activity_id = a.id
                     WHERE a.performed_by IN (%s)
                       AND (a.occurred_at AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date) AS leads_followed_up
                """.formatted(placeholders, placeholders, placeholders);

        List<Object> dailyArgs = new ArrayList<>();
        dailyArgs.addAll(scopeUsers);
        dailyArgs.addAll(scopeUsers);
        dailyArgs.addAll(scopeUsers);
        Map<String, Object> dailyCounts = jdbc.queryForMap(dailySql, dailyArgs.toArray());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("startDate", start.toString());
        res.put("endDate", end.toString());
        res.put("rangeDays", rangeDays);
        res.put("activeDays", activeDays);
        res.put("activeRmCount", activeRmCount);
        res.put("totalCalls", totalCalls);
        res.put("totalVisits", totalVisits);
        res.put("avgCallPerDay", avgCallPerDay);
        res.put("avgVisitPerDay", avgVisitPerDay);
        res.put("callTargetPerDay", DAILY_CALL_TARGET);
        res.put("visitTargetPerDay", DAILY_VISIT_TARGET);
        res.put("dailySummary", Map.of(
                "leadsCreated", dailyCounts.get("leads_created"),
                "followUpActivities", dailyCounts.get("follow_up_activities"),
                "leadsFollowedUp", dailyCounts.get("leads_followed_up")
        ));
        res.put("activityTrend", activityTrend);
        res.put("targets", userDto.get("targets"));
        res.put("unreadContentCount", userDto.get("unreadContentCount"));
        return res;
    }

    private LocalDate parseDateOrNull(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return LocalDate.parse(raw.trim().substring(0, Math.min(10, raw.trim().length())));
        } catch (Exception e) {
            return null;
        }
    }
}
