package com.muamalat.mdirect.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.nio.file.*;
import java.sql.Date;
import java.util.*;

@RestController
@RequestMapping("/api/v1/leads")
public class LeadController {
    private final JdbcTemplate jdbc;

    @Value("${app.upload-dir:./uploads}")
    private String uploadDir;

    public LeadController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static final String LEAD_SELECT_COLS = """
            lead_id AS "leadId",
            reference_no AS "referenceNo",
            client_name AS "clientName",
            customer_category AS "customerCategory",
            leads_type AS "leadsType",
            source,
            segment,
            product,
            amount,
            status,
            due_date AS "dueDate",
            remarks,
            owner_nik AS "ownerNik",
            actioned_today AS "actionedToday",
            last_visit_location AS "lastVisitLocation",
            last_visit_lat AS "lastVisitLat",
            last_visit_lng AS "lastVisitLng",
            last_activity_summary AS "lastActivitySummary",
            created_at AS "createdAt",
            is_overdue AS "isOverdue"
            """;

    /**
     * Thin API: membaca langsung dari PostgreSQL VIEW v_my_leads.
     */
    @GetMapping
    public List<Map<String, Object>> myLeads(
            Authentication auth,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String ref,
            @RequestParam(required = false) String client
    ) {
        return queryLeadsView(jdbc, auth.getName(), status, ref, client);
    }

    public static List<Map<String, Object>> queryLeadsView(
            JdbcTemplate jdbc, String ownerNik, String status, String ref, String client
    ) {
        StringBuilder sql = new StringBuilder("SELECT " + LEAD_SELECT_COLS + " FROM v_my_leads WHERE owner_nik = ?");
        List<Object> args = new ArrayList<>();
        args.add(ownerNik);

        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            if ("ACTIVE".equalsIgnoreCase(status)) {
                sql.append(" AND LOWER(status) <> 'closed'");
            } else {
                sql.append(" AND LOWER(status) = LOWER(?)");
                args.add(status.trim());
            }
        }
        if (ref != null && !ref.isBlank()) {
            sql.append(" AND LOWER(reference_no) LIKE LOWER(?)");
            args.add("%" + ref.trim() + "%");
        }
        if (client != null && !client.isBlank()) {
            sql.append(" AND LOWER(client_name) LIKE LOWER(?)");
            args.add("%" + client.trim() + "%");
        }
        sql.append(" ORDER BY due_date ASC NULLS LAST, lead_id DESC");
        return jdbc.queryForList(sql.toString(), args.toArray());
    }

    /**
     * Thin API: membaca antrean prioritas langsung dari PostgreSQL VIEW v_follow_up_queue.
     */
    @GetMapping("/follow-up")
    public Map<String, Object> followUpQueue(Authentication auth) {
        List<Map<String, Object>> items = jdbc.queryForList(
                "SELECT " + LEAD_SELECT_COLS + " FROM v_follow_up_queue WHERE owner_nik = ?",
                auth.getName()
        );
        long overdueCount = items.stream().filter(r -> Boolean.TRUE.equals(r.get("isOverdue"))).count();
        long pendingCount = items.stream().filter(r -> !Boolean.TRUE.equals(r.get("actionedToday"))).count();
        long doneCount = items.stream().filter(r -> Boolean.TRUE.equals(r.get("actionedToday"))).count();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("overdueCount", overdueCount);
        res.put("pendingCount", pendingCount);
        res.put("doneCount", doneCount);
        res.put("totalActive", items.size());
        res.put("items", items);
        return res;
    }

    /**
     * Thin API: seluruh validasi, default due date, & insert 2 tabel berjalan di PL/pgSQL fn_create_own_lead().
     */
    @PostMapping
    public ResponseEntity<?> createOwnLead(Authentication auth, @RequestBody Map<String, Object> body) {
        try {
            Long leadId = jdbc.queryForObject(
                    "SELECT fn_create_own_lead(?, ?, ?, ?, ?, ?, ?, ?)",
                    Long.class,
                    auth.getName(),
                    String.valueOf(body.getOrDefault("referenceNo", "")),
                    String.valueOf(body.getOrDefault("clientName", "")),
                    String.valueOf(body.getOrDefault("customerCategory", "Individu")),
                    String.valueOf(body.getOrDefault("segment", "LEADS HO")),
                    String.valueOf(body.getOrDefault("product", "FUNDING")),
                    new BigDecimal(String.valueOf(body.getOrDefault("amount", "0"))),
                    String.valueOf(body.getOrDefault("remarks", ""))
            );
            Map<String, Object> created = jdbc.queryForMap(
                    "SELECT " + LEAD_SELECT_COLS + " FROM v_my_leads WHERE lead_id = ?", leadId
            );
            return ResponseEntity.ok(created);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }
    }

    @GetMapping("/{leadId}")
    public ResponseEntity<?> detail(Authentication auth, @PathVariable Long leadId) {
        List<Map<String, Object>> found = jdbc.queryForList(
                "SELECT " + LEAD_SELECT_COLS + " FROM v_my_leads WHERE lead_id = ?", leadId
        );
        if (found.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("message", "Lead tidak ditemukan"));
        }
        Map<String, Object> lead = found.get(0);
        boolean canEdit = auth.getName().equals(lead.get("ownerNik"));

        List<Map<String, Object>> activities = jdbc.queryForList("""
                SELECT lead_activity_id AS "leadActivityId",
                       lead_id AS "leadId",
                       actor_nik AS "actorNik",
                       activity_type AS "activityType",
                       activity_result AS "activityResult",
                       status_after AS "statusAfter",
                       next_action_date AS "nextActionDate",
                       remarks,
                       visit_photo_path AS "visitPhotoPath",
                       visit_photo_name AS "visitPhotoName",
                       visit_location AS "visitLocation",
                       visit_lat AS "visitLat",
                       visit_lng AS "visitLng",
                       created_at AS "createdAt"
                FROM lead_activities
                WHERE lead_id = ?
                ORDER BY created_at ASC, lead_activity_id ASC
                """, leadId);

        List<Map<String, Object>> comments = jdbc.queryForList("""
                SELECT lead_comment_id AS "leadCommentId",
                       lead_id AS "leadId",
                       author_nik AS "authorNik",
                       author_name AS "authorName",
                       author_role AS "authorRole",
                       comment_text AS "commentText",
                       created_at AS "createdAt"
                FROM lead_comments
                WHERE lead_id = ?
                ORDER BY created_at DESC, lead_comment_id DESC
                """, leadId);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("lead", lead);
        res.put("canEdit", canEdit);
        res.put("activities", activities);
        res.put("comments", comments);
        return ResponseEntity.ok(res);
    }

    /**
     * Thin API: hanya menyimpan file foto fisik (jika ada), lalu seluruh proses bisnis
     * (penentuan status dari m_activity_results, insert histori, update leads) dijalankan oleh fn_submit_follow_up().
     */
    @PostMapping(value = "/{leadId}/follow-up", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> submitFollowUp(
            Authentication auth,
            @PathVariable Long leadId,
            @RequestParam String activityType,
            @RequestParam String activityResult,
            @RequestParam(required = false) String nextActionDate,
            @RequestParam(required = false) String remarks,
            @RequestParam(required = false) String visitLocation,
            @RequestParam(required = false) Double visitLat,
            @RequestParam(required = false) Double visitLng,
            @RequestParam(required = false) MultipartFile photo
    ) {
        try {
            String savedPath = null;
            String savedName = null;
            if (photo != null && !photo.isEmpty()) {
                Path dir = Paths.get(uploadDir).toAbsolutePath().normalize();
                Files.createDirectories(dir);
                String ext = Optional.ofNullable(photo.getOriginalFilename())
                        .filter(f -> f.contains("."))
                        .map(f -> f.substring(f.lastIndexOf('.')))
                        .orElse(".jpg");
                String fileName = "visit_" + leadId + "_" + System.currentTimeMillis() + ext;
                Files.copy(photo.getInputStream(), dir.resolve(fileName), StandardCopyOption.REPLACE_EXISTING);
                savedPath = "/uploads/" + fileName;
                savedName = photo.getOriginalFilename();
            }

            Date sqlNextDate = (nextActionDate != null && !nextActionDate.isBlank())
                    ? Date.valueOf(nextActionDate.trim())
                    : null;

            Map<String, Object> out = jdbc.queryForMap(
                    "SELECT out_activity_id AS \"activityId\", out_status AS \"status\" " +
                    "FROM fn_submit_follow_up(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    leadId, auth.getName(), activityType, activityResult,
                    sqlNextDate, remarks, visitLocation, visitLat, visitLng, savedPath, savedName
            );

            return ResponseEntity.ok(Map.of("message", "Follow up berhasil disimpan", "result", out));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }
    }

    /**
     * Thin API: memanggil PL/pgSQL fn_add_lead_comment().
     */
    @PostMapping("/{leadId}/comments")
    public ResponseEntity<?> addComment(Authentication auth, @PathVariable Long leadId, @RequestBody Map<String, String> body) {
        try {
            Long id = jdbc.queryForObject(
                    "SELECT fn_add_lead_comment(?, ?, ?)",
                    Long.class,
                    leadId, auth.getName(), body.getOrDefault("commentText", "")
            );
            return ResponseEntity.ok(Map.of("leadCommentId", id));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }
    }

    private String extractPgMessage(Exception e) {
        Throwable cur = e;
        while (cur.getCause() != null) cur = cur.getCause();
        String msg = cur.getMessage();
        if (msg == null) return "Terjadi kesalahan pada server database.";
        int idx = msg.indexOf("ERROR:");
        if (idx >= 0) {
            String sub = msg.substring(idx + 6).trim();
            int nl = sub.indexOf('\n');
            return nl > 0 ? sub.substring(0, nl).trim() : sub;
        }
        return msg;
    }
}
