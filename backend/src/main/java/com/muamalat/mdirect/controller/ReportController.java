package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.model.Lead;
import com.muamalat.mdirect.model.User;
import com.muamalat.mdirect.repository.LeadRepository;
import com.muamalat.mdirect.repository.UserRepository;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

@RestController
@RequestMapping("/api/v1/reports")
public class ReportController {
    private final LeadRepository leadRepo;
    private final UserRepository userRepo;

    public ReportController(LeadRepository leadRepo, UserRepository userRepo) {
        this.leadRepo = leadRepo;
        this.userRepo = userRepo;
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportXlsx(Authentication auth, @RequestParam(defaultValue = "my") String scope) throws Exception {
        User current = userRepo.findByNik(auth.getName()).orElseThrow();
        List<Lead> leads;
        if ("team".equalsIgnoreCase(scope) && "SPV".equals(current.getRole())) {
            List<String> niks = userRepo.findByUplineNikOrderByNikAsc(current.getNik())
                    .stream().map(User::getNik).toList();
            leads = leadRepo.findByOwnerNikInOrderByDueDateAscLeadIdDesc(niks);
        } else {
            leads = leadRepo.findByOwnerNikOrderByDueDateAscLeadIdDesc(current.getNik());
        }

        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Leads Report DDNM");
            String[] headers = {
                "RecordDate", "SalesAccount", "Upline", "ReferenceNo", "ClientName",
                "LeadsType", "Activity", "Result", "CreatedDate", "ExpiredDate",
                "CloseDate", "Product", "Segment", "Amount", "Status", "Aging", "Remarks"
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

            LocalDate today = LocalDate.now();
            int rowIdx = 1;
            for (Lead l : leads) {
                Row r = sheet.createRow(rowIdx++);
                long aging = l.getCreatedAt() != null ? ChronoUnit.DAYS.between(l.getCreatedAt().toLocalDate(), today) : 0;
                r.createCell(0).setCellValue(today.toString());
                r.createCell(1).setCellValue(l.getOwnerNik());
                r.createCell(2).setCellValue(current.getUplineNik() != null ? current.getUplineNik() : current.getNik());
                r.createCell(3).setCellValue(l.getReferenceNo());
                r.createCell(4).setCellValue(l.getClientName());
                r.createCell(5).setCellValue(l.getLeadsType());
                r.createCell(6).setCellValue(l.getLastActivitySummary() != null ? l.getLastActivitySummary().split(" — ")[0] : "System");
                r.createCell(7).setCellValue(l.getLastActivitySummary() != null && l.getLastActivitySummary().contains(" — ") ? l.getLastActivitySummary().split(" — ")[1] : "Leads Created");
                r.createCell(8).setCellValue(l.getCreatedAt() != null ? l.getCreatedAt().toLocalDate().toString() : today.toString());
                r.createCell(9).setCellValue(l.getDueDate() != null ? l.getDueDate().toString() : "");
                r.createCell(10).setCellValue("Closed".equalsIgnoreCase(l.getStatus()) ? today.toString() : "");
                r.createCell(11).setCellValue(l.getProduct());
                r.createCell(12).setCellValue(l.getSegment());
                r.createCell(13).setCellValue(l.getAmount() != null ? l.getAmount().doubleValue() : 0);
                r.createCell(14).setCellValue(l.getStatus());
                r.createCell(15).setCellValue(aging);
                r.createCell(16).setCellValue(l.getRemarks() != null ? l.getRemarks() : "");
            }

            wb.write(out);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=MDirect-DDNM-Report-" + today + ".xlsx")
                    .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(out.toByteArray());
        }
    }
}

