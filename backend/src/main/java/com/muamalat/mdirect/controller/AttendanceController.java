package com.muamalat.mdirect.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/attendance")
public class AttendanceController {
    private final JdbcTemplate jdbc;

    public AttendanceController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/today")
    public Map<String, Object> today(Authentication auth) {
        UUID userId = UUID.fromString(auth.getName());
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT a.id::text AS "attendanceId",
                       a.business_date::text AS "businessDate",
                       wm.id::text AS "workModeId",
                       wm.code AS "workModeCode",
                       wm.name AS "workModeName",
                       a.leave_request_id::text AS "leaveRequestId",
                       a.created_at AS "checkedInAt",
                       a.updated_at AS "updatedAt"
                FROM attendance a
                JOIN work_modes wm ON wm.id = a.work_mode_id
                WHERE a.user_id = ?
                  AND a.business_date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
                LIMIT 1
                """, userId);

        if (rows.isEmpty()) {
            Map<String, Object> empty = new LinkedHashMap<>();
            empty.put("checkedIn", false);
            empty.put("attendanceId", null);
            empty.put("businessDate", jdbc.queryForObject("SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date::text", String.class));
            empty.put("workModeCode", null);
            empty.put("workModeName", null);
            empty.put("leaveRequestId", null);
            empty.put("checkedInAt", null);
            return empty;
        }

        Map<String, Object> row = new LinkedHashMap<>(rows.get(0));
        row.put("checkedIn", true);
        if (row.get("checkedInAt") != null) row.put("checkedInAt", row.get("checkedInAt").toString());
        if (row.get("updatedAt") != null) row.put("updatedAt", row.get("updatedAt").toString());
        return row;
    }

    @PostMapping("/check-in")
    @Transactional
    public ResponseEntity<?> checkIn(Authentication auth, @RequestBody Map<String, String> body) {
        UUID userId = UUID.fromString(auth.getName());
        String rawMode = body.getOrDefault("workMode", body.getOrDefault("mode", "")).trim().toUpperCase();
        if (rawMode.equals("LEAVE")) rawMode = "CUTI";
        if (rawMode.isBlank() || (!rawMode.equals("WFO") && !rawMode.equals("WFH") && !rawMode.equals("CUTI"))) {
            return ResponseEntity.badRequest().body(Map.of("message", "Mode kehadiran yang didukung hanya WFO, WFH, atau CUTI."));
        }

        List<UUID> modeIds = jdbc.queryForList(
                "SELECT id FROM work_modes WHERE UPPER(code) = ? AND is_active = TRUE LIMIT 1",
                UUID.class, rawMode
        );
        if (modeIds.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Mode kehadiran tidak dikenal: " + rawMode));
        }
        UUID workModeId = modeIds.get(0);

        UUID approvedLeaveId = null;
        if ("CUTI".equals(rawMode)) {
            List<UUID> leaves = jdbc.queryForList("""
                    SELECT lr.id
                    FROM leave_requests lr
                    JOIN leave_statuses ls ON ls.id = lr.status_id
                    WHERE lr.applicant_user_id = ?
                      AND ls.code = 'APPROVED'
                      AND (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date BETWEEN lr.start_date AND lr.end_date
                    ORDER BY lr.decided_at DESC NULLS LAST
                    LIMIT 1
                    """, UUID.class, userId);
            if (leaves.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of(
                        "message",
                        "Mode CUTI hanya dapat aktif setelah pengajuan cuti disetujui oleh Supervisor. Silakan ajukan melalui menu My Leaves."
                ));
            }
            approvedLeaveId = leaves.get(0);
        }

        try {
            jdbc.update("""
                    INSERT INTO attendance (user_id, business_date, work_mode_id, leave_request_id)
                    VALUES (?, (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date, ?, ?)
                    ON CONFLICT (user_id, business_date)
                    DO UPDATE SET
                        work_mode_id = EXCLUDED.work_mode_id,
                        leave_request_id = EXCLUDED.leave_request_id
                    """, userId, workModeId, approvedLeaveId);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }

        return ResponseEntity.ok(today(auth));
    }

    private String extractPgMessage(Exception e) {
        Throwable cur = e;
        while (cur.getCause() != null) cur = cur.getCause();
        String msg = cur.getMessage();
        if (msg == null) return "Gagal menyimpan kehadiran.";
        int idx = msg.indexOf("ERROR:");
        if (idx >= 0) {
            String sub = msg.substring(idx + 6).trim();
            int nl = sub.indexOf('\n');
            return nl > 0 ? sub.substring(0, nl).trim() : sub;
        }
        return msg;
    }
}
