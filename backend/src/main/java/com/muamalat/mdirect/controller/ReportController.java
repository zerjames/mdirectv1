package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.service.LeadAutoCloseService;
import com.muamalat.mdirect.service.UserContextService;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1/reports")
public class ReportController {
    private final UserContextService userContext;
    private final JdbcTemplate jdbc;
    private final LeadAutoCloseService leadAutoCloseService;

    public ReportController(UserContextService userContext, JdbcTemplate jdbc, LeadAutoCloseService leadAutoCloseService) {
        this.userContext = userContext;
        this.jdbc = jdbc;
        this.leadAutoCloseService = leadAutoCloseService;
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportXlsx(
            Authentication auth,
            @RequestParam(defaultValue = "my") String scope
    ) throws Exception {
        leadAutoCloseService.autoCloseOverdueLeads();
        UUID viewerId = UUID.fromString(auth.getName());
        Map<String, Object> viewer = userContext.buildUserDto(viewerId);
        boolean canMonitor = viewer != null && Boolean.TRUE.equals(viewer.get("canMonitorTeam"));

        List<UUID> targetOwners = new ArrayList<>();
        if ("team".equalsIgnoreCase(scope) && canMonitor) {
            targetOwners.addAll(userContext.getMonitoredUserIds(viewerId));
        }
        if (targetOwners.isEmpty()) {
            targetOwners.add(viewerId);
        }

        String placeholders = String.join(",", Collections.nCopies(targetOwners.size(), "?"));
        String sql = """
                SELECT
                    (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date::text AS record_date,
                    u.sales_account AS sales_account,
                    COALESCE(sup.sales_account, u.sales_account) AS upline,
                    c.reference_no AS reference_no,
                    c.name AS client_name,
                    lt.name AS leads_type,
                    COALESCE(last_act.activity_name, 'System') AS activity,
                    COALESCE(last_act.result_name, st.name) AS result,
                    (l.created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS created_date,
                    COALESCE(l.expired_date, l.due_date)::text AS expired_date,
                    CASE WHEN l.closed_at IS NOT NULL THEN (l.closed_at AT TIME ZONE 'Asia/Jakarta')::date::text ELSE NULL END AS close_date,
                    p.name AS product,
                    seg.name AS segment,
                    COALESCE(l.amount, 0) AS amount,
                    CASE sc.code
                        WHEN 'CLOSED' THEN 'Closed'
                        WHEN 'PENDING' THEN 'Pending'
                        ELSE 'Open'
                    END AS status,
                    GREATEST(0, ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date - (l.created_at AT TIME ZONE 'Asia/Jakarta')::date)) AS aging,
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
                    SELECT at.name AS activity_name, ast.name AS result_name
                    FROM lead_activities la
                    JOIN activities a ON a.id = la.activity_id
                    JOIN activity_types at ON at.id = a.activity_type_id
                    JOIN statuses ast ON ast.id = la.status_id
                    WHERE la.lead_id = l.id
                    ORDER BY a.occurred_at DESC, a.created_at DESC
                    LIMIT 1
                ) last_act ON TRUE
                WHERE l.assigned_to_user_id IN (%s)
                ORDER BY u.sales_account ASC, l.created_at DESC
                """.formatted(placeholders);

        List<Map<String, Object>> rows = jdbc.queryForList(sql, targetOwners.toArray());

        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("MDirect Leads Report");
            String[] headers = {
                    "RecordDate", "SalesAccount", "Upline", "ReferenceNo", "ClientName",
                    "LeadsType", "Activity", "Result", "CreatedDate", "ExpiredDate",
                    "CloseDate", "Product", "Segment", "Amount", "Status", "Aging", "Remarks"
            };
            String[] cols = {
                    "record_date", "sales_account", "upline", "reference_no", "client_name",
                    "leads_type", "activity", "result", "created_date", "expired_date",
                    "close_date", "product", "segment", "amount", "status", "aging", "remarks"
            };

            CellStyle headerStyle = wb.createCellStyle();
            Font f = wb.createFont();
            f.setBold(true);
            headerStyle.setFont(f);

            Row hRow = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                Cell c = hRow.createCell(i);
                c.setCellValue(headers[i]);
                c.setCellStyle(headerStyle);
            }

            int rowIdx = 1;
            for (Map<String, Object> r : rows) {
                Row xRow = sheet.createRow(rowIdx++);
                for (int i = 0; i < cols.length; i++) {
                    Object val = r.get(cols[i]);
                    Cell cell = xRow.createCell(i);
                    if (val instanceof Number n) cell.setCellValue(n.doubleValue());
                    else cell.setCellValue(val != null ? String.valueOf(val) : "");
                }
            }

            wb.write(out);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=MDirect-Leads-Report-" + LocalDate.now() + ".xlsx")
                    .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(out.toByteArray());
        }
    }
}
