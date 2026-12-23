package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.service.LeadAutoCloseService;
import com.muamalat.mdirect.service.UserContextService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.*;
import java.sql.Array;
import java.sql.Date;
import java.sql.Types;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1/leads")
public class LeadController {
    private final JdbcTemplate jdbc;
    private final UserContextService userContext;
    private final LeadAutoCloseService leadAutoCloseService;

    @Value("${app.upload-dir:./uploads}")
    private String uploadDir;

    public LeadController(JdbcTemplate jdbc, UserContextService userContext, LeadAutoCloseService leadAutoCloseService) {
        this.jdbc = jdbc;
        this.userContext = userContext;
        this.leadAutoCloseService = leadAutoCloseService;
    }

    public static final String LEAD_BASE_SQL = """
            SELECT l.id::text AS "leadId",
                   c.id::text AS "customerId",
                   c.reference_no AS "referenceNo",
                   c.name AS "clientName",
                   cc.name AS "customerCategory",
                   cc.code AS "customerCategoryCode",
                   lt.name AS "leadsType",
                   lt.code AS "leadTypeCode",
                   ls.name AS "source",
                   ls.code AS "sourceCode",
                   seg.name AS "segment",
                   seg.code AS "segmentCode",
                   p.name AS "product",
                   p.code AS "productCode",
                   ou.id::text AS "unitId",
                   ou.code AS "unitCode",
                   ou.name AS "unitName",
                   ou.region AS "unitRegion",
                   l.amount,
                   l.currency_code AS "currencyCode",
                   CASE sc.code
                       WHEN 'CLOSED' THEN 'Closed'
                       WHEN 'PENDING' THEN 'Pending'
                       ELSE 'Open'
                   END AS "status",
                   sc.code AS "statusClassCode",
                   st.code AS "statusCode",
                   st.name AS "statusName",
                   l.due_date::text AS "dueDate",
                   l.expired_date::text AS "expiredDate",
                   l.closed_at AS "closedAt",
                   COALESCE(l.remarks, '') AS "remarks",
                   u.id::text AS "ownerUserId",
                   u.sales_account AS "ownerNik",
                   u.full_name AS "ownerName",
                   EXISTS (
                       SELECT 1
                       FROM lead_activities la_t
                       JOIN activities a_t ON a_t.id = la_t.activity_id
                       WHERE la_t.lead_id = l.id
                         AND (a_t.occurred_at AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
                   ) AS "actionedToday",
                   vis.location_address AS "lastVisitLocation",
                   vis.latitude::double precision AS "lastVisitLat",
                   vis.longitude::double precision AS "lastVisitLng",
                   COALESCE(
                       last_act.summary,
                       CASE WHEN sc.code = 'CLOSED' THEN 'Closed — ' || st.name ELSE 'System — Lead Dibuat' END
                   ) AS "lastActivitySummary",
                   COALESCE(act_stats.photo_count, 0) AS "photoCount",
                   COALESCE(cmt_stats.comment_count, 0) AS "commentCount",
                   CASE WHEN sc.code = 'CLOSED' THEN st.name ELSE NULL END AS "closedResult",
                   l.created_at AS "createdAt",
                   (
                       (
                           sc.code <> 'CLOSED'
                           AND l.due_date IS NOT NULL
                           AND l.due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
                       )
                       OR (
                           sc.code = 'CLOSED'
                           AND (
                               UPPER(st.code) = 'CLOSED_BY_SYSTEM'
                               OR LOWER(st.name) LIKE '%closed by system%'
                           )
                       )
                   ) AS "isOverdue",
                   (
                       sc.code = 'CLOSED'
                       AND (
                           UPPER(st.code) = 'CLOSED_BY_SYSTEM'
                           OR LOWER(st.name) LIKE '%closed by system%'
                       )
                   ) AS "isClosedBySystem"
            FROM leads l
            JOIN customers c ON c.id = l.customer_id
            JOIN customer_categories cc ON cc.id = c.customer_category_id
            JOIN segments seg ON seg.id = l.segment_id
            JOIN products p ON p.id = l.product_id
            JOIN organization_units ou ON ou.id = l.organization_unit_id
            JOIN lead_types lt ON lt.id = l.lead_type_id
            JOIN lead_sources ls ON ls.id = l.source_id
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
                SELECT COALESCE(SUM(COALESCE(array_length(a.photo_keys, 1), 0)), 0)::int AS photo_count
                FROM lead_activities la
                JOIN activities a ON a.id = la.activity_id
                WHERE la.lead_id = l.id
            ) act_stats ON TRUE
            LEFT JOIN LATERAL (
                SELECT COUNT(*)::int AS comment_count
                FROM lead_comments lc
                WHERE lc.lead_id = l.id
            ) cmt_stats ON TRUE
            """;

    @GetMapping
    public List<Map<String, Object>> myLeads(
            Authentication auth,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String ref,
            @RequestParam(required = false) String client
    ) {
        leadAutoCloseService.autoCloseOverdueLeads();
        UUID userId = UUID.fromString(auth.getName());
        return queryLeadsForOwner(jdbc, userId, status, ref, client);
    }

    public static List<Map<String, Object>> queryLeadsForOwner(
            JdbcTemplate jdbc, UUID ownerUserId, String status, String ref, String client
    ) {
        StringBuilder sql = new StringBuilder(LEAD_BASE_SQL).append(" WHERE l.assigned_to_user_id = ?");
        List<Object> args = new ArrayList<>();
        args.add(ownerUserId);

        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            if ("ACTIVE".equalsIgnoreCase(status)) {
                sql.append(" AND sc.code <> 'CLOSED'");
            } else if ("OVERDUE".equalsIgnoreCase(status)) {
                sql.append("""
                         AND (
                            (sc.code <> 'CLOSED' AND l.due_date IS NOT NULL AND l.due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date)
                            OR (sc.code = 'CLOSED' AND (UPPER(st.code) = 'CLOSED_BY_SYSTEM' OR LOWER(st.name) LIKE '%closed by system%'))
                         )
                        """);
            } else {
                sql.append(" AND UPPER(sc.code) = UPPER(?)");
                args.add(status.trim());
            }
        }
        if (ref != null && !ref.isBlank()) {
            sql.append(" AND LOWER(c.reference_no) LIKE LOWER(?)");
            args.add("%" + ref.trim() + "%");
        }
        if (client != null && !client.isBlank()) {
            sql.append(" AND LOWER(c.name) LIKE LOWER(?)");
            args.add("%" + client.trim() + "%");
        }
        sql.append(" ORDER BY l.due_date ASC NULLS LAST, l.created_at DESC");
        return jdbc.queryForList(sql.toString(), args.toArray()).stream()
                .map(LeadController::normalizeLeadRow)
                .toList();
    }

    @GetMapping("/follow-up")
    public Map<String, Object> followUpQueue(Authentication auth) {
        leadAutoCloseService.autoCloseOverdueLeads();
        UUID userId = UUID.fromString(auth.getName());
        List<Map<String, Object>> items = new ArrayList<>(queryLeadsForOwner(jdbc, userId, "ACTIVE", null, null));
        items.sort(Comparator
                .comparingInt((Map<String, Object> r) -> {
                    if (Boolean.TRUE.equals(r.get("isOverdue"))) return 0;
                    if (!Boolean.TRUE.equals(r.get("actionedToday"))) return 1;
                    return 2;
                })
                .thenComparing(r -> String.valueOf(r.getOrDefault("dueDate", "9999-12-31"))));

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

    @PostMapping
    @Transactional
    public ResponseEntity<?> createOwnLead(Authentication auth, @RequestBody Map<String, Object> body) {
        UUID userId = UUID.fromString(auth.getName());
        String referenceNo = String.valueOf(body.getOrDefault("referenceNo", "")).trim();
        String clientName = String.valueOf(body.getOrDefault("clientName", "")).trim();
        if (referenceNo.length() < 3 || clientName.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Reference No dan Client Name wajib diisi."));
        }

        String categoryKey = String.valueOf(body.getOrDefault("customerCategoryId",
                body.getOrDefault("customerCategory", "INDIVIDU"))).trim();
        String segmentKey = String.valueOf(body.getOrDefault("segmentId",
                body.getOrDefault("segment", "LEADS_HO"))).trim();
        String productKey = String.valueOf(body.getOrDefault("productId",
                body.getOrDefault("product", "FUNDING"))).trim();
        String currencyCode = String.valueOf(body.getOrDefault("currencyCode", "IDR")).trim().toUpperCase();
        if (!currencyCode.matches("^[A-Z]{3}$")) currencyCode = "IDR";
        String remarks = String.valueOf(body.getOrDefault("remarks", "")).trim();

        BigDecimal amount;
        try {
            amount = new BigDecimal(String.valueOf(body.getOrDefault("amount", "0")).trim());
            if (amount.compareTo(BigDecimal.ZERO) < 0) amount = BigDecimal.ZERO;
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", "Nominal amount tidak valid."));
        }

        try {
            UUID categoryId = resolveLookupId("customer_categories", categoryKey, "INDIVIDU");
            UUID segmentId = resolveLookupId("segments", segmentKey, "LEADS_HO");
            UUID productId = resolveLookupId("products", productKey, "FUNDING");
            UUID leadTypeId = resolveLookupId("lead_types",
                    String.valueOf(body.getOrDefault("leadTypeId", body.getOrDefault("leadsType", "OWN_LEAD"))),
                    "OWN_LEAD");
            UUID sourceId = resolveLookupId("lead_sources", "OWN", "DEMO-OWN");
            UUID openStatusId = resolveLookupId("statuses", "OPEN", "OPEN");

            if (categoryId == null || segmentId == null || productId == null || leadTypeId == null || sourceId == null || openStatusId == null) {
                return ResponseEntity.badRequest().body(Map.of("message", "Data master kategori/segmen/produk tidak valid."));
            }

            // Determine user's active primary organization unit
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
            UUID unitId = !unitIds.isEmpty()
                    ? unitIds.get(0)
                    : jdbc.queryForObject("SELECT id FROM organization_units WHERE is_active = TRUE ORDER BY parent_unit_id NULLS FIRST LIMIT 1", UUID.class);

            // Upsert customer by unique reference_no
            UUID customerId = jdbc.queryForObject("""
                    INSERT INTO customers (reference_no, name, customer_category_id)
                    VALUES (?, ?, ?)
                    ON CONFLICT (reference_no)
                    DO UPDATE SET name = EXCLUDED.name, customer_category_id = EXCLUDED.customer_category_id
                    RETURNING id
                    """, UUID.class, referenceNo, clientName.toUpperCase(), categoryId);

            // Ensure composite FK (customer_id, segment_id) membership
            jdbc.update("""
                    INSERT INTO customer_segments (customer_id, segment_id)
                    VALUES (?, ?)
                    ON CONFLICT DO NOTHING
                    """, customerId, segmentId);

            LocalDate today = LocalDate.now();
            UUID leadId = jdbc.queryForObject("""
                    INSERT INTO leads (
                        customer_id, segment_id, product_id, organization_unit_id,
                        lead_type_id, source_id, created_by, assigned_to_user_id,
                        current_status_id, amount, currency_code, expired_date, due_date, remarks
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    RETURNING id
                    """, UUID.class,
                    customerId, segmentId, productId, unitId,
                    leadTypeId, sourceId, userId, userId,
                    openStatusId, amount, currencyCode,
                    Date.valueOf(today.plusDays(30)),
                    Date.valueOf(today.plusDays(7)),
                    remarks.isBlank() ? null : remarks
            );

            UUID createdEventTypeId = resolveLookupId("lead_event_types", "LEAD_CREATED", "DEMO-CREATED");
            if (createdEventTypeId != null) {
                jdbc.update("""
                        INSERT INTO lead_events (lead_id, event_type_id, actor_user_id, new_status_id, occurred_at, remarks)
                        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
                        """, leadId, createdEventTypeId, userId, openStatusId, "Own Lead dibuat oleh RM");
            }

            List<Map<String, Object>> created = jdbc.queryForList(LEAD_BASE_SQL + " WHERE l.id = ?", leadId);
            return ResponseEntity.ok(normalizeLeadRow(created.get(0)));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }
    }

    @GetMapping("/{leadId}")
    public ResponseEntity<?> detail(Authentication auth, @PathVariable UUID leadId) {
        leadAutoCloseService.autoCloseOverdueLeads();
        UUID viewerId = UUID.fromString(auth.getName());
        List<Map<String, Object>> found = jdbc.queryForList(LEAD_BASE_SQL + " WHERE l.id = ?", leadId);
        if (found.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("message", "Lead tidak ditemukan"));
        }

        Map<String, Object> lead = normalizeLeadRow(found.get(0));
        UUID ownerId = UUID.fromString(String.valueOf(lead.get("ownerUserId")));
        if (!userContext.canViewLead(viewerId, leadId, ownerId)) {
            return ResponseEntity.status(403).body(Map.of("message", "Anda tidak memiliki akses ke lead ini."));
        }
        boolean canEdit = viewerId.equals(ownerId);
        boolean canReassign = userContext.isSupervisorOrAbove(viewerId)
                && userContext.isRmRoleAccount(ownerId)
                && (userContext.canViewUser(viewerId, ownerId) || userContext.hasUnrestrictedHqRole(viewerId));

        List<Map<String, Object>> rawActivities = jdbc.queryForList("""
                SELECT a.id::text AS "leadActivityId",
                       la.lead_id::text AS "leadId",
                       u.sales_account AS "actorNik",
                       u.full_name AS "actorName",
                       at.code AS "activityTypeCode",
                       at.name AS "activityType",
                       st.code AS "statusCode",
                       st.name AS "activityResult",
                       CASE sc.code
                           WHEN 'CLOSED' THEN 'Closed'
                           WHEN 'PENDING' THEN 'Pending'
                           ELSE 'Open'
                       END AS "statusAfter",
                       sc.code AS "statusClassCode",
                       la.next_action_date::text AS "nextActionDate",
                       COALESCE(la.remarks, a.description) AS "remarks",
                       a.photo_keys AS "photoKeys",
                       a.location_address AS "visitLocation",
                       a.latitude::double precision AS "visitLat",
                       a.longitude::double precision AS "visitLng",
                       a.occurred_at AS "occurredAt",
                       a.created_at AS "createdAt"
                FROM lead_activities la
                JOIN activities a ON a.id = la.activity_id
                JOIN activity_types at ON at.id = a.activity_type_id
                JOIN statuses st ON st.id = la.status_id
                JOIN status_classes sc ON sc.id = st.status_class_id
                JOIN users u ON u.id = a.performed_by
                WHERE la.lead_id = ?
                ORDER BY a.occurred_at ASC, a.created_at ASC, a.id ASC
                """, leadId);

        List<Map<String, Object>> activities = rawActivities.stream().map(this::normalizeActivityRow).toList();

        List<Map<String, Object>> rawEvents = jdbc.queryForList("""
                SELECT e.id::text AS "eventId",
                       e.lead_id::text AS "leadId",
                       et.code AS "eventTypeCode",
                       et.name AS "eventTypeName",
                       u.sales_account AS "actorNik",
                       COALESCE(u.full_name, 'System') AS "actorName",
                       prev_u.full_name AS "previousOwnerName",
                       prev_u.sales_account AS "previousOwnerSalesAccount",
                       new_u.full_name AS "newOwnerName",
                       new_u.sales_account AS "newOwnerSalesAccount",
                       st.name AS "newStatusName",
                       CASE sc.code
                           WHEN 'CLOSED' THEN 'Closed'
                           WHEN 'PENDING' THEN 'Pending'
                           ELSE 'Open'
                       END AS "statusAfter",
                       e.remarks,
                       e.occurred_at AS "occurredAt",
                       e.created_at AS "createdAt"
                FROM lead_events e
                JOIN lead_event_types et ON et.id = e.event_type_id
                LEFT JOIN users u ON u.id = e.actor_user_id
                LEFT JOIN users prev_u ON prev_u.id = e.previous_owner_id
                LEFT JOIN users new_u ON new_u.id = e.new_owner_id
                LEFT JOIN statuses st ON st.id = e.new_status_id
                LEFT JOIN status_classes sc ON sc.id = st.status_class_id
                WHERE e.lead_id = ?
                ORDER BY e.occurred_at ASC, e.created_at ASC, e.id ASC
                """, leadId);

        List<Map<String, Object>> events = rawEvents.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>(r);
            if (m.get("occurredAt") != null) m.put("occurredAt", m.get("occurredAt").toString());
            if (m.get("createdAt") != null) m.put("createdAt", m.get("createdAt").toString());
            return m;
        }).toList();

        // Unified chronological pipeline matching database/lead-pipeline.sql
        List<Map<String, Object>> pipeline = new ArrayList<>();
        for (Map<String, Object> ev : events) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", ev.get("eventId"));
            item.put("source", "EVENT");
            item.put("title", ev.get("eventTypeName"));
            Object prevOwner = ev.get("previousOwnerName");
            Object newOwner = ev.get("newOwnerName");
            Object detailLabel = (prevOwner != null && newOwner != null)
                    ? "Dari " + prevOwner + " ke " + newOwner
                    : ev.get("newStatusName");
            item.put("detail", detailLabel);
            item.put("statusAfter", ev.getOrDefault("statusAfter", "Open"));
            item.put("actorName", ev.get("actorName"));
            item.put("remarks", ev.get("remarks"));
            item.put("occurredAt", ev.get("occurredAt"));
            item.put("createdAt", ev.get("createdAt"));
            pipeline.add(item);
        }
        for (Map<String, Object> act : activities) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", act.get("leadActivityId"));
            item.put("source", "ACTIVITY");
            item.put("title", act.get("activityType"));
            item.put("detail", act.get("activityResult"));
            item.put("statusAfter", act.get("statusAfter"));
            item.put("actorName", act.get("actorName"));
            item.put("remarks", act.get("remarks"));
            item.put("nextActionDate", act.get("nextActionDate"));
            item.put("photoUrls", act.get("photoUrls"));
            item.put("visitPhotoPath", act.get("visitPhotoPath"));
            item.put("visitPhotoName", act.get("visitPhotoName"));
            item.put("visitLocation", act.get("visitLocation"));
            item.put("visitLat", act.get("visitLat"));
            item.put("visitLng", act.get("visitLng"));
            item.put("occurredAt", act.get("occurredAt"));
            item.put("createdAt", act.get("createdAt"));
            pipeline.add(item);
        }
        pipeline.sort(Comparator.comparing(m -> String.valueOf(m.getOrDefault("occurredAt", ""))));

        List<Map<String, Object>> rawComments = jdbc.queryForList("""
                SELECT lc.id::text AS "leadCommentId",
                       lc.lead_id::text AS "leadId",
                       u.sales_account AS "authorNik",
                       u.full_name AS "authorName",
                       COALESCE(
                           (SELECT p.name
                            FROM user_assignments ua
                            JOIN positions p ON p.id = ua.position_id
                            WHERE ua.user_id = u.id
                              AND ua.valid_from <= CURRENT_TIMESTAMP
                              AND (ua.valid_until IS NULL OR ua.valid_until > CURRENT_TIMESTAMP)
                            ORDER BY ua.is_primary DESC LIMIT 1),
                           'Staff'
                       ) AS "authorRole",
                       lc.body AS "commentText",
                       lc.created_at AS "createdAt"
                FROM lead_comments lc
                JOIN users u ON u.id = lc.author_user_id
                WHERE lc.lead_id = ?
                ORDER BY lc.created_at DESC, lc.id DESC
                """, leadId);

        List<Map<String, Object>> comments = rawComments.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>(r);
            if (m.get("createdAt") != null) m.put("createdAt", m.get("createdAt").toString());
            return m;
        }).toList();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("lead", lead);
        res.put("canEdit", canEdit);
        res.put("canReassign", canReassign);
        res.put("activities", activities);
        res.put("events", events);
        res.put("pipeline", pipeline);
        res.put("comments", comments);
        return ResponseEntity.ok(res);
    }

    @PostMapping("/{leadId}/reassign")
    @Transactional
    public ResponseEntity<?> reassignLead(
            Authentication auth,
            @PathVariable UUID leadId,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        UUID actorId = UUID.fromString(auth.getName());
        if (!userContext.isSupervisorOrAbove(actorId)) {
            return ResponseEntity.status(403).body(Map.of(
                    "message", "Hanya Supervisor, Branch Manager, atau HQ yang dapat memindahkan lead antar RM."
            ));
        }

        List<Map<String, Object>> leadRows = jdbc.queryForList(
                "SELECT assigned_to_user_id, current_status_id FROM leads WHERE id = ?",
                leadId
        );
        if (leadRows.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("message", "Lead tidak ditemukan."));
        }

        UUID currentOwnerId = (UUID) leadRows.get(0).get("assigned_to_user_id");
        UUID currentStatusId = (UUID) leadRows.get(0).get("current_status_id");

        if (!userContext.canViewUser(actorId, currentOwnerId) && !userContext.hasUnrestrictedHqRole(actorId)) {
            return ResponseEntity.status(403).body(Map.of(
                    "message", "Anda tidak memiliki izin memindahkan lead milik RM di luar hierarki atau cakupan wilayah Anda."
            ));
        }

        if (!userContext.isRmRoleAccount(currentOwnerId)) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Pemindahan hanya berlaku untuk lead yang saat ini dimiliki akun RM."
            ));
        }

        Map<String, Object> payload = body != null ? body : Map.of();
        Object rawTarget = payload.getOrDefault("targetUserId",
                payload.getOrDefault("newOwnerUserId", payload.get("toUserId")));
        String targetStr = rawTarget != null ? String.valueOf(rawTarget).trim() : "";
        if (targetStr.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "RM tujuan wajib dipilih."));
        }

        UUID targetUserId;
        try {
            targetUserId = UUID.fromString(targetStr);
        } catch (IllegalArgumentException e) {
            Optional<UUID> resolved = userContext.resolveUserIdByKey(targetStr);
            if (resolved.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("message", "Akun RM tujuan tidak ditemukan."));
            }
            targetUserId = resolved.get();
        }

        if (targetUserId.equals(currentOwnerId)) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "RM tujuan harus berbeda dari RM pemilik lead saat ini."
            ));
        }

        if (!userContext.isActiveRmAccount(targetUserId)) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Target pemindahan harus merupakan akun RM aktif (bukan Supervisor/BM/HQ)."
            ));
        }

        if (!userContext.isRmWithinAssignableScope(actorId, targetUserId)) {
            return ResponseEntity.status(403).body(Map.of(
                    "message", "RM tujuan berada di luar hierarki atau cakupan wilayah Anda."
            ));
        }

        Object rawReason = payload.getOrDefault("reason",
                payload.getOrDefault("remarks", payload.get("note")));
        String reason = rawReason != null ? String.valueOf(rawReason).trim() : "";
        if (reason.length() > 500) {
            reason = reason.substring(0, 500);
        }

        try {
            Map<String, Object> prevOwner = userContext.buildUserDto(currentOwnerId);
            Map<String, Object> newOwner = userContext.buildUserDto(targetUserId);
            Map<String, Object> actor = userContext.buildUserDto(actorId);

            String prevName = String.valueOf(prevOwner.getOrDefault("name", "RM Asal"));
            String prevAcc = String.valueOf(prevOwner.getOrDefault("salesAccount", "-"));
            String newName = String.valueOf(newOwner.getOrDefault("name", "RM Tujuan"));
            String newAcc = String.valueOf(newOwner.getOrDefault("salesAccount", "-"));
            String actorName = String.valueOf(actor.getOrDefault("name", "Supervisor"));
            String actorAcc = String.valueOf(actor.getOrDefault("salesAccount", "-"));

            UUID targetUnitId = userContext.getPrimaryUnitId(targetUserId);
            if (targetUnitId != null) {
                jdbc.update(
                        "UPDATE leads SET assigned_to_user_id = ?, organization_unit_id = ? WHERE id = ?",
                        targetUserId, targetUnitId, leadId
                );
            } else {
                jdbc.update(
                        "UPDATE leads SET assigned_to_user_id = ? WHERE id = ?",
                        targetUserId, leadId
                );
            }

            UUID reassignedEventTypeId = resolveLookupId("lead_event_types", "LEAD_REASSIGNED", null);
            if (reassignedEventTypeId == null) {
                jdbc.update(
                        "INSERT INTO lead_event_types (code, name) VALUES ('LEAD_REASSIGNED', 'Pemilik Dialihkan') ON CONFLICT (code) DO NOTHING"
                );
                reassignedEventTypeId = resolveLookupId("lead_event_types", "LEAD_REASSIGNED", null);
            }

            String baseRemarks = String.format(
                    "Dipindahkan dari %s (%s) ke %s (%s) oleh %s (%s).",
                    prevName, prevAcc, newName, newAcc, actorName, actorAcc
            );
            String fullRemarks = reason.isBlank() ? baseRemarks : baseRemarks + " Alasan: " + reason;

            UUID eventId = jdbc.queryForObject("""
                    INSERT INTO lead_events (
                        lead_id, event_type_id, actor_user_id,
                        previous_status_id, new_status_id,
                        previous_owner_id, new_owner_id,
                        occurred_at, remarks
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
                    RETURNING id
                    """, UUID.class,
                    leadId, reassignedEventTypeId, actorId,
                    currentStatusId, currentStatusId,
                    currentOwnerId, targetUserId,
                    fullRemarks
            );

            List<Map<String, Object>> updated = jdbc.queryForList(LEAD_BASE_SQL + " WHERE l.id = ?", leadId);
            Map<String, Object> updatedLead = updated.isEmpty() ? Map.of() : normalizeLeadRow(updated.get(0));

            Map<String, Object> res = new LinkedHashMap<>();
            res.put("message", "Lead berhasil dipindahkan ke " + newName + " (" + newAcc + ").");
            res.put("eventId", eventId != null ? eventId.toString() : null);
            res.put("previousOwnerUserId", currentOwnerId.toString());
            res.put("newOwnerUserId", targetUserId.toString());
            res.put("lead", updatedLead);
            return ResponseEntity.ok(res);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }
    }

    @PostMapping(value = "/{leadId}/follow-up", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<?> submitFollowUp(
            Authentication auth,
            @PathVariable UUID leadId,
            @RequestParam String activityType,
            @RequestParam String activityResult,
            @RequestParam(required = false) String nextActionDate,
            @RequestParam(required = false) String remarks,
            @RequestParam(required = false) String visitLocation,
            @RequestParam(required = false) Double visitLat,
            @RequestParam(required = false) Double visitLng,
            @RequestParam(required = false) MultipartFile photo,
            @RequestParam(required = false) List<MultipartFile> photos
    ) {
        UUID actorId = UUID.fromString(auth.getName());
        List<UUID> owners = jdbc.queryForList("SELECT assigned_to_user_id FROM leads WHERE id = ?", UUID.class, leadId);
        if (owners.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("message", "Lead tidak ditemukan."));
        }
        if (!owners.get(0).equals(actorId)) {
            return ResponseEntity.status(403).body(Map.of("message", "Mode Supervisor bersifat Read-Only."));
        }

        UUID activityTypeId = resolveLookupId("activity_types", activityType, null);
        if (activityTypeId == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Jenis aktivitas tidak valid: " + activityType));
        }

        UUID statusId = resolveLookupId("statuses", activityResult, null);
        if (statusId == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Status hasil aktivitas tidak valid: " + activityResult));
        }

        String statusClassCode = jdbc.queryForObject("""
                SELECT sc.code FROM statuses s JOIN status_classes sc ON sc.id = s.status_class_id WHERE s.id = ?
                """, String.class, statusId);

        // Save uploaded photos as clean object keys (visits/<uuid>.<ext>) to satisfy valid_object_keys()
        List<String> photoKeys = new ArrayList<>();
        List<MultipartFile> allFiles = new ArrayList<>();
        if (photo != null && !photo.isEmpty()) allFiles.add(photo);
        if (photos != null) {
            for (MultipartFile f : photos) {
                if (f != null && !f.isEmpty()) allFiles.add(f);
            }
        }

        try {
            if (!allFiles.isEmpty()) {
                Path dir = Paths.get(uploadDir, "visits").toAbsolutePath().normalize();
                Files.createDirectories(dir);
                for (MultipartFile file : allFiles) {
                    String orig = Optional.ofNullable(file.getOriginalFilename()).orElse("visit.jpg");
                    String ext = orig.contains(".") ? orig.substring(orig.lastIndexOf('.')) : ".jpg";
                    ext = ext.replaceAll("[^a-zA-Z0-9.]", "");
                    if (ext.isBlank()) ext = ".jpg";
                    String fileName = UUID.randomUUID() + ext;
                    Files.copy(file.getInputStream(), dir.resolve(fileName), StandardCopyOption.REPLACE_EXISTING);
                    photoKeys.add("visits/" + fileName);
                }
            }

            BigDecimal latBd = null;
            BigDecimal lngBd = null;
            if (visitLat != null && visitLng != null
                    && visitLat >= -90.0 && visitLat <= 90.0
                    && visitLng >= -180.0 && visitLng <= 180.0) {
                latBd = BigDecimal.valueOf(visitLat).setScale(6, RoundingMode.HALF_UP);
                lngBd = BigDecimal.valueOf(visitLng).setScale(6, RoundingMode.HALF_UP);
            }

            String cleanLocation = (visitLocation != null && !visitLocation.isBlank()) ? visitLocation.trim() : null;
            String cleanRemarks = (remarks != null && !remarks.isBlank()) ? remarks.trim() : null;
            Date sqlNextDate = null;
            if ("PENDING".equalsIgnoreCase(statusClassCode) && nextActionDate != null && !nextActionDate.isBlank()) {
                sqlNextDate = Date.valueOf(nextActionDate.trim());
            }

            UUID activityId = UUID.randomUUID();
            final BigDecimal fLat = latBd;
            final BigDecimal fLng = lngBd;
            final String[] fKeys = photoKeys.toArray(new String[0]);

            // Insert activities + lead_activities atomically in one transaction (satisfies activity_has_lead trigger)
            jdbc.update(con -> {
                var ps = con.prepareStatement("""
                        INSERT INTO activities (
                            id, activity_type_id, performed_by, occurred_at, description,
                            photo_keys, latitude, longitude, location_address
                        ) VALUES (?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?)
                        """);
                ps.setObject(1, activityId);
                ps.setObject(2, activityTypeId);
                ps.setObject(3, actorId);
                ps.setString(4, cleanRemarks);
                ps.setArray(5, con.createArrayOf("text", fKeys));
                if (fLat != null && fLng != null) {
                    ps.setBigDecimal(6, fLat);
                    ps.setBigDecimal(7, fLng);
                } else {
                    ps.setNull(6, Types.NUMERIC);
                    ps.setNull(7, Types.NUMERIC);
                }
                ps.setString(8, cleanLocation);
                return ps;
            });

            jdbc.update("""
                    INSERT INTO lead_activities (lead_id, activity_id, status_id, next_action_date, remarks)
                    VALUES (?, ?, ?, ?, ?)
                    """, leadId, activityId, statusId, sqlNextDate, cleanRemarks);

            boolean isClosed = "CLOSED".equalsIgnoreCase(statusClassCode);
            jdbc.update("""
                    UPDATE leads
                    SET current_status_id = ?,
                        due_date = COALESCE(?, due_date),
                        closed_at = CASE WHEN ? THEN CURRENT_TIMESTAMP ELSE NULL END
                    WHERE id = ?
                    """, statusId, sqlNextDate, isClosed, leadId);

            return ResponseEntity.ok(Map.of(
                    "message", "Follow up berhasil disimpan",
                    "result", Map.of(
                            "activityId", activityId.toString(),
                            "status", MasterController.toTitleStatus(statusClassCode),
                            "photoKeys", photoKeys
                    )
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", extractPgMessage(e)));
        }
    }

    @PostMapping("/{leadId}/comments")
    @Transactional
    public ResponseEntity<?> addComment(
            Authentication auth,
            @PathVariable UUID leadId,
            @RequestBody Map<String, String> body
    ) {
        UUID authorId = UUID.fromString(auth.getName());
        String text = body.getOrDefault("commentText", body.getOrDefault("body", "")).trim();
        if (text.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Komentar tidak boleh kosong."));
        }

        List<UUID> owners = jdbc.queryForList("SELECT assigned_to_user_id FROM leads WHERE id = ?", UUID.class, leadId);
        if (owners.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("message", "Lead tidak ditemukan."));
        }
        if (!userContext.canViewLead(authorId, leadId, owners.get(0))) {
            return ResponseEntity.status(403).body(Map.of("message", "Anda tidak memiliki akses ke lead ini."));
        }

        UUID commentId = jdbc.queryForObject("""
                INSERT INTO lead_comments (lead_id, author_user_id, body)
                VALUES (?, ?, ?)
                RETURNING id
                """, UUID.class, leadId, authorId, text);

        return ResponseEntity.ok(Map.of("leadCommentId", commentId.toString()));
    }

    private UUID resolveLookupId(String table, String value, String fallbackCode) {
        if (value != null && !value.isBlank()) {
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
            if (!found.isEmpty()) return found.get(0);
        }
        if (fallbackCode != null) {
            List<UUID> fb = jdbc.queryForList(
                    "SELECT id FROM " + table + " WHERE LOWER(code) = LOWER(?) LIMIT 1",
                    UUID.class, fallbackCode
            );
            if (!fb.isEmpty()) return fb.get(0);
        }
        return null;
    }

    public static Map<String, Object> normalizeLeadRow(Map<String, Object> raw) {
        Map<String, Object> row = new LinkedHashMap<>(raw);
        if (row.get("createdAt") != null) row.put("createdAt", row.get("createdAt").toString());
        if (row.get("closedAt") != null) row.put("closedAt", row.get("closedAt").toString());
        return row;
    }

    private Map<String, Object> normalizeActivityRow(Map<String, Object> raw) {
        Map<String, Object> row = new LinkedHashMap<>(raw);
        List<String> keys = extractStringList(row.get("photoKeys"));
        List<String> urls = keys.stream().map(k -> "/uploads/" + k).toList();
        row.put("photoKeys", keys);
        row.put("photoUrls", urls);
        row.put("visitPhotoPath", urls.isEmpty() ? null : urls.get(0));
        row.put("visitPhotoName", keys.isEmpty() ? null : Paths.get(keys.get(0)).getFileName().toString());
        if (row.get("occurredAt") != null) row.put("occurredAt", row.get("occurredAt").toString());
        if (row.get("createdAt") != null) row.put("createdAt", row.get("createdAt").toString());
        return row;
    }

    public static List<String> extractStringList(Object val) {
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
