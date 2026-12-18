package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.model.User;
import com.muamalat.mdirect.repository.UserRepository;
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
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/reports")
public class ReportController {
    private final UserRepository userRepo;
    private final JdbcTemplate jdbc;

    public ReportController(UserRepository userRepo, JdbcTemplate jdbc) {
        this.userRepo = userRepo;
        this.jdbc = jdbc;
    }

    /**
     * Thin API: seluruh 17 kolom & rumus aging dibentuk langsung di PostgreSQL VIEW v_leads_report_17col.
     */
    @GetMapping("/export")
    public ResponseEntity<byte[]> exportXlsx(Authentication auth, @RequestParam(defaultValue = "my") String scope) throws Exception {
        User current = userRepo.findByNik(auth.getName()).orElseThrow();
        List<Map<String, Object>> rows;
        if ("team".equalsIgnoreCase(scope) && "SPV".equals(current.getRole())) {
            rows = jdbc.queryForList(
                    "SELECT * FROM v_leads_report_17col WHERE upline = ? ORDER BY record_date DESC, sales_account ASC",
                    current.getNik()
            );
        } else {
            rows = jdbc.queryForList(
                    "SELECT * FROM v_leads_report_17col WHERE sales_account = ? ORDER BY record_date DESC",
                    current.getNik()
            );
        }

        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Leads Report DDNM");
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
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=MDirect-DDNM-Report-" + LocalDate.now() + ".xlsx")
                    .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(out.toByteArray());
        }
    }
}
