package com.muamalat.mdirect.service.report;

import com.muamalat.mdirect.model.organization.AccessScope;
import com.muamalat.mdirect.model.report.*;
import com.muamalat.mdirect.repository.report.ReportRepository;
import com.muamalat.mdirect.service.organization.AccessService;
import java.io.*;
import java.time.*;
import java.util.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {
  private final ReportRepository repository;
  private final AccessService access;
  private final Clock clock;

  public ReportService(ReportRepository repository, AccessService access, Clock clock) {
    this.repository = repository;
    this.access = access;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public ExportFile export(UUID actor, String requestedScope) {
    var scope =
        "team".equalsIgnoreCase(requestedScope)
            ? access.scope(actor)
            : new AccessScope(actor, Set.of(), Set.of());
    var rows = repository.leads(scope, LocalDate.now(clock));
    try (var workbook = new XSSFWorkbook();
        var out = new ByteArrayOutputStream()) {
      var sheet = workbook.createSheet("MDirect Leads Report");
      var style = workbook.createCellStyle();
      var font = workbook.createFont();
      font.setBold(true);
      style.setFont(font);
      String[] headers = {
        "RecordDate",
        "SalesAccount",
        "Upline",
        "ReferenceNo",
        "ClientName",
        "LeadsType",
        "Activity",
        "Result",
        "CreatedDate",
        "ExpiredDate",
        "CloseDate",
        "Product",
        "Segment",
        "Amount",
        "Status",
        "Aging",
        "Remarks"
      };
      var header = sheet.createRow(0);
      for (int i = 0; i < headers.length; i++) {
        var cell = header.createCell(i);
        cell.setCellValue(headers[i]);
        cell.setCellStyle(style);
      }
      int index = 1;
      for (var row : rows) {
        Object[] values = {
          row.recordDate(),
          row.salesAccount(),
          row.upline(),
          row.referenceNo(),
          row.clientName(),
          row.leadsType(),
          row.activity(),
          row.result(),
          row.createdDate(),
          row.expiredDate(),
          row.closeDate(),
          row.product(),
          row.segment(),
          row.amount(),
          row.status(),
          row.aging(),
          row.remarks()
        };
        var excel = sheet.createRow(index++);
        for (int i = 0; i < values.length; i++) {
          var cell = excel.createCell(i);
          Object value = values[i];
          if (value instanceof Number number) cell.setCellValue(number.doubleValue());
          else cell.setCellValue(value == null ? "" : value.toString());
        }
      }
      workbook.write(out);
      return new ExportFile(
          "MDirect-Leads-Report-" + LocalDate.now(clock) + ".xlsx",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          out.toByteArray());
    } catch (IOException e) {
      throw new IllegalStateException("Report generation failed", e);
    }
  }
}
