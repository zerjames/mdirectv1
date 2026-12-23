package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.service.UserContextService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.*;
import java.sql.Array;
import java.sql.Date;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1/leaves")
public class LeaveController {
    private final JdbcTemplate jdbc;
    private final UserContextService userContext;

    @Value("${app.upload-dir:./uploads}")
    private String uploadDir;

    public LeaveController(JdbcTemplate jdbc, UserContextService userContext) {
        this.jdbc = jdbc;
        this.userContext = userContext;
    }

    @GetMapping("/my")
    public List<Map<String, Object>> myLeaves(Authentication auth) {
        UUID userId = UUID.fromString(auth.getName());
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT lr.id::text AS "leaveRequestId",
                       lr.applicant_user_id::text AS "applicantUserId",
                       app_u.full_name AS "applicantName",
                       app_u.sales_account AS "applicantSalesAccount",
                       lt.id::text AS "leaveTypeId",
                       lt.code AS "leaveTypeCode",
                       lt.name AS "leaveTypeName",
                       ls.id::text AS "statusId",
                       ls.code AS "statusCode",
                       ls.name AS "statusName",
                       lr.start_date::text AS "startDate",
                       lr.end_date::text AS "endDate",
                       lr.reason,
                       lr.attachment_keys AS "attachmentKeys",
                       lr.submitted_at AS "submittedAt",
                       approver_pos.name AS "approverPositionName",
                       dec_u.full_name AS "decidedByName",
                       lr.decided_at AS "decidedAt"
                FROM leave_requests lr
                JOIN users app_u ON app_u.id = lr.applicant_user_id
                JOIN leave_types lt ON lt.id = lr.leave_type_id
                JOIN leave_statuses ls ON ls.id = lr.status_id
                JOIN positions approver_pos ON approver_pos.id = lr.approver_position_id
                LEFT JOIN users dec_u ON dec_u.id = lr.decided_by
                WHERE lr.applicant_user_id = ?
                ORDER BY lr.submitted_at DESC, lr.created_at DESC
                """, userId);
        return rows.stream().map(this::normalizeLeaveRow).toList();
    }

    @GetMapping("/approvals")
    public List<Map<String, Object>> teamApprovals(Authentication auth) {
        UUID viewerId = UUID.fromString(auth.getName());
        List<UUID> activePositions = userContext.getActivePositionIds(viewerId);
        List<UUID> monitoredUsers = userContext.getMonitoredUserIds(viewerId);

        if (activePositions.isEmpty() && monitoredUsers.isEmpty()) {
            return List.of();
        }

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT lr.id::text AS "leaveRequestId",
                       lr.applicant_user_id::text AS "applicantUserId",
                       app_u.full_name AS "applicantName",
                       app_u.sales_account AS "applicantSalesAccount",
                       app_pos.name AS "applicantPosition",
                       app_ou.name AS "applicantUnitName",
                       lr.approver_position_id::text AS "approverPositionId",
                       approver_pos.name AS "approverPositionName",
                       lt.id::text AS "leaveTypeId",
                       lt.code AS "leaveTypeCode",
                       lt.name AS "leaveTypeName",
                       ls.id::text AS "statusId",
                       ls.code AS "statusCode",
                       ls.name AS "statusName",
                       lr.start_date::text AS "startDate",
                       lr.end_date::text AS "endDate",
                       lr.reason,
                       lr.attachment_keys AS "attachmentKeys",
                       lr.submitted_at AS "submittedAt",
                       dec_u.full_name AS "decidedByName",
                       lr.decided_at AS "decidedAt"
                FROM leave_requests lr
                JOIN users app_u ON app_u.id = lr.applicant_user_id
                JOIN user_assignments app_ua ON app_ua.id = lr.applicant_assignment_id
                JOIN positions app_pos ON app_pos.id = app_ua.position_id
                JOIN organization_units app_ou ON app_ou.id = app_pos.organization_unit_id
                JOIN positions approver_pos ON approver_pos.id = lr.approver_position_id
                JOIN leave_types lt ON lt.id = lr.leave_type_id
                JOIN leave_statuses ls ON ls.id = lr.status_id
                LEFT JOIN users dec_u ON dec_u.id = lr.decided_by
                WHERE lr.applicant_user_id <> ?
                ORDER BY CASE ls.code WHEN 'PENDING' THEN 0 ELSE 1 END, lr.submitted_at DESC
                """, viewerId);

        Set<String> myPosSet = new HashSet<>();
        for (UUID p : activePositions) myPosSet.add(p.toString());
        Set<String> monitoredSet = new HashSet<>();
        for (UUID u : monitoredUsers) monitoredSet.add(u.toString());

        List<Map<String, Object>> filtered = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String appUserId = String.valueOf(row.get("applicantUserId"));
            String approverPosId = String.valueOf(row.get("approverPositionId"));
            boolean isDirectApprover = myPosSet.contains(approverPosId);
            boolean isMonitored = monitoredSet.contains(appUserId);
            if (!isDirectApprover && !isMonitored) continue;

            Map<String, Object> norm = normalizeLeaveRow(row);
            boolean isPending = "PENDING".equalsIgnoreCase(String.valueOf(norm.get("statusCode")));
            norm.put("canApprove", isDirectApprover && isPending);
            filtered.add(norm);
        }
        return filtered;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @Transactional
    public ResponseEntity<?> submitLeaveJson(Authentication auth, @RequestBody Map<String, String> body) {
        return createLeaveInternal(
                auth,
                body.getOrDefault("leaveType", body.getOrDefault("leaveTypeId", "")),
                body.getOrDefault("startDate", ""),
                body.getOrDefault("endDate", ""),
                body.getOrDefault("reason", ""),
                null
        );
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<?> submitLeaveMultipart(
            Authentication auth,
            @RequestParam(required = false) String leaveType,
            @RequestParam(required = false) String leaveTypeId,
            @RequestParam String startDate,
            @RequestParam String endDate,
            @RequestParam String reason,
            @RequestParam(required = false) MultipartFile attachment
    ) {
        return createLeaveInternal(
                auth,
                (leaveTypeId != null && !leaveTypeId.isBlank()) ? leaveTypeId : leaveType,
                startDate,
                endDate,
                reason,
                attachment
        );
    }

    private ResponseEntity<?> createLeaveInternal(
            Authentication auth,
            String leaveTypeKey,
            String startDateStr,
            String endDateStr,
            String reason,
            MultipartFile attachment
    ) {
        UUID userId = UUID.fromString(auth.getName());
        if (reason == null || reason.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Keterangan / alasan cuti wajib diisi."));
        }

        LocalDate startDate;
        LocalDate endDate;
        try {
            startDate = LocalDate.parse(startDateStr.trim());
            endDate = LocalDate.parse(endDateStr.trim());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", "Format tanggal cuti tidak valid (YYYY-MM-DD)."));
        }
        if (endDate.isBefore(startDate)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Tanggal selesai tidak boleh sebelum tanggal mulai."));
        }

        // Find active assignment that has a direct supervisor position (preferring primary)
        List<Map<String, Object>> assignments = jdbc.queryForList("""
                SELECT ua.id AS assignment_id,
                       p.reports_to_position_id AS approver_position_id
                FROM user_assignments ua
                JOIN positions p ON p.id = ua.position_id
                WHERE ua.user_id = ?
                  AND p.is_active = TRUE
                  AND ua.valid_from <= CURRENT_TIMESTAMP
                  AND (ua.valid_until IS NULL OR ua.valid_until > CURRENT_TIMESTAMP)
                ORDER BY ua.is_primary DESC, ua.valid_from DESC
                """, userId);

        UUID assignmentId = null;
        UUID approverPositionId = null;
        for (Map<String, Object> a : assignments) {
            if (a.get("approver_position_id") != null) {
                assignmentId = (UUID) a.get("assignment_id");
                approverPositionId = (UUID) a.get("approver_position_id");
                break;
            }
        }
        if (assignmentId == null || approverPositionId == null) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message",
                    "Posisi Anda tidak memiliki kursi atasan langsung (approver_position_id) di struktur organisasi."
            ));
        }

        UUID leaveTypeId = resolveLookupId("leave_types", leaveTypeKey);
        if (leaveTypeId == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Jenis cuti / izin tidak ditemukan."));
        }

        UUID pendingStatusId = jdbc.queryForObject(
                "SELECT id FROM leave_statuses WHERE code = 'PENDING' LIMIT 1",
                UUID.class
        );

        List<String> attachmentKeys = new ArrayList<>();
        try {
            if (attachment != null && !attachment.isEmpty()) {
                Path dir = Paths.get(uploadDir, "leaves").toAbsolutePath().normalize();
                Files.createDirectories(dir);
                String orig = Optional.ofNullable(attachment.getOriginalFilename()).orElse("lampiran.bin");
                String ext = orig.contains(".") ? orig.substring(orig.lastIndexOf('.')) : ".bin";
                String fileName = UUID.randomUUID() + ext.replaceAll("[^a-zA-Z0-9.]", "");
                Files.copy(attachment.getInputStream(), dir.resolve(fileName), StandardCopyOption.REPLACE_EXISTING);
                attachmentKeys.add("leaves/" + fileName);
            }

            UUID newId = UUID.randomUUID();
            final UUID fAssign = assignmentId;
            final UUID fApprover = approverPositionId;
            final UUID fType = leaveTypeId;
            final UUID fStatus = pendingStatusId;
            final String fReason = reason.trim();
            final String[] fKeys = attachmentKeys.toArray(new String[0]);

            jdbc.update(con -> {
                var ps = con.prepareStatement("""
                        INSERT INTO leave_requests (
                            id, applicant_user_id, applicant_assignment_id, approver_position_id,
                            leave_type_id, status_id, start_date, end_date, reason, attachment_keys, submitted_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                        """);
                ps.setObject(1, newId);
                ps.setObject(2, userId);
                ps.setObject(3, fAssign);
                ps.setObject(4, fApprover);
                ps.setObject(5, fType);
                ps.setObject(6, fStatus);
                ps.setDate(7, Date.valueOf(startDate));
                ps.setDate(8, Date.valueOf(endDate));
                ps.setString(9, fReason);
                ps.setArray(10, con.createArrayOf("text", fKeys));
                return ps;
            });

            return ResponseEntity.ok(Map.of(
                    "leaveRequestId", newId.toString(),
                    "statusCode", "PENDING",
                    "message", "Pengajuan cuti berhasil dikirim ke Supervisor."
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }
    }

    @PostMapping("/{leaveId}/decision")
    @Transactional
    public ResponseEntity<?> decideLeave(
            Authentication auth,
            @PathVariable UUID leaveId,
            @RequestBody Map<String, String> body
    ) {
        UUID deciderId = UUID.fromString(auth.getName());
        String decision = body.getOrDefault("decision", "").trim().toUpperCase();
        if (!decision.equals("APPROVED") && !decision.equals("REJECTED")) {
            return ResponseEntity.badRequest().body(Map.of("message", "Keputusan harus APPROVED atau REJECTED."));
        }

        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, applicant_user_id, approver_position_id, start_date, end_date
                FROM leave_requests
                WHERE id = ?
                """, leaveId);
        if (rows.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("message", "Pengajuan cuti tidak ditemukan."));
        }

        Map<String, Object> lr = rows.get(0);
        UUID applicantUserId = (UUID) lr.get("applicant_user_id");
        UUID approverPositionId = (UUID) lr.get("approver_position_id");

        if (deciderId.equals(applicantUserId)) {
            return ResponseEntity.status(403).body(Map.of("message", "Tidak dapat menyetujui pengajuan cuti milik sendiri."));
        }

        List<UUID> myPositions = userContext.getActivePositionIds(deciderId);
        if (!myPositions.contains(approverPositionId)) {
            return ResponseEntity.status(403).body(Map.of(
                    "message",
                    "Hanya pengisi aktif kursi atasan langsung (approver position) yang berhak memproses pengajuan ini."
            ));
        }

        List<UUID> statusIds = jdbc.queryForList(
                "SELECT id FROM leave_statuses WHERE code = ? LIMIT 1",
                UUID.class, decision
        );
        if (statusIds.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Status keputusan tidak ditemukan: " + decision));
        }

        try {
            jdbc.update("""
                    UPDATE leave_requests
                    SET status_id = ?, decided_by = ?, decided_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    """, statusIds.get(0), deciderId, leaveId);

            // When approved, automatically create/update CUTI attendance for each date in [start_date, end_date]
            if ("APPROVED".equals(decision)) {
                UUID cutiModeId = jdbc.queryForObject(
                        "SELECT id FROM work_modes WHERE code = 'CUTI' LIMIT 1",
                        UUID.class
                );
                LocalDate start = ((Date) lr.get("start_date")).toLocalDate();
                LocalDate end = ((Date) lr.get("end_date")).toLocalDate();
                for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) {
                    jdbc.update("""
                            INSERT INTO attendance (user_id, business_date, work_mode_id, leave_request_id)
                            VALUES (?, ?, ?, ?)
                            ON CONFLICT (user_id, business_date)
                            DO UPDATE SET work_mode_id = EXCLUDED.work_mode_id,
                                          leave_request_id = EXCLUDED.leave_request_id
                            """, applicantUserId, Date.valueOf(d), cutiModeId, leaveId);
                }
            }

            return ResponseEntity.ok(Map.of(
                    "leaveRequestId", leaveId.toString(),
                    "statusCode", decision,
                    "message", "APPROVED".equals(decision) ? "Pengajuan cuti disetujui." : "Pengajuan cuti ditolak."
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }
    }

    private UUID resolveLookupId(String table, String value) {
        if (value == null || value.isBlank()) return null;
        String trimmed = value.trim();
        try {
            UUID asUuid = UUID.fromString(trimmed);
            List<UUID> found = jdbc.queryForList("SELECT id FROM " + table + " WHERE id = ?", UUID.class, asUuid);
            if (!found.isEmpty()) return found.get(0);
        } catch (IllegalArgumentException ignored) {
        }
        List<UUID> found = jdbc.queryForList(
                "SELECT id FROM " + table + " WHERE LOWER(code) = LOWER(?) OR LOWER(name) = LOWER(?) LIMIT 1",
                UUID.class, trimmed, trimmed
        );
        return found.isEmpty() ? null : found.get(0);
    }

    private Map<String, Object> normalizeLeaveRow(Map<String, Object> raw) {
        Map<String, Object> row = new LinkedHashMap<>(raw);
        List<String> keys = extractStringList(row.get("attachmentKeys"));
        row.put("attachmentKeys", keys);
        row.put("attachmentUrls", keys.stream().map(k -> "/uploads/" + k).toList());
        if (row.get("submittedAt") != null) row.put("submittedAt", row.get("submittedAt").toString());
        if (row.get("decidedAt") != null) row.put("decidedAt", row.get("decidedAt").toString());
        return row;
    }

    private static List<String> extractStringList(Object val) {
        if (val == null) return List.of();
        try {
            if (val instanceof Array sqlArr) {
                Object arr = sqlArr.getArray();
                if (arr instanceof String[] strs) return Arrays.asList(strs);
                if (arr instanceof Object[] objs) return Arrays.stream(objs).filter(Objects::nonNull).map(String::valueOf).toList();
            } else if (val instanceof String[] strs) {
                return Arrays.asList(strs);
            }
        } catch (Exception ignored) {
        }
        return List.of();
    }

    private String extractPgMessage(Exception e) {
        Throwable cur = e;
        while (cur.getCause() != null) cur = cur.getCause();
        String msg = cur.getMessage();
        if (msg == null) return "Terjadi kesalahan pada database.";
        int idx = msg.indexOf("ERROR:");
        if (idx >= 0) {
            String sub = msg.substring(idx + 6).trim();
            int nl = sub.indexOf('\n');
            return nl > 0 ? sub.substring(0, nl).trim() : sub;
        }
        return msg;
    }
}
