package com.muamalat.mdirect.service.report;

import com.muamalat.mdirect.dto.response.report.ReportItemResponse;
import com.muamalat.mdirect.dto.response.report.ReportPreviewResponse;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.model.organization.AccessScope;
import com.muamalat.mdirect.model.report.*;
import com.muamalat.mdirect.repository.report.ReportRepository;
import com.muamalat.mdirect.service.organization.AccessService;
import java.io.*;
import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.time.*;
import java.util.*;
import org.apache.poi.ss.SpreadsheetVersion;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.*;
import org.apache.poi.xssf.usermodel.*;
import org.openxmlformats.schemas.spreadsheetml.x2006.main.CTTable;
import org.openxmlformats.schemas.spreadsheetml.x2006.main.CTTableStyleInfo;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReportService {
  private static final int DEFAULT_PAGE_SIZE = 25;
  private static final int MAX_PAGE_SIZE = 100;
  private static final String SHEET_NAME = "MyReport";
  private static final String TABLE_NAME = "LeadsReportTable";
  private static final String TABLE_STYLE = "TableStyleMedium2";
  private static final String[] HEADERS = {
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
    "ProductCategory",
    "Amount",
    "Status",
    "Aging",
    "Remarks"
  };

  private final ReportRepository repository;
  private final AccessService access;
  private final Clock clock;

  public ReportService(ReportRepository repository, AccessService access, Clock clock) {
    this.repository = repository;
    this.access = access;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public ReportPreviewResponse preview(
      UUID actor,
      String requestedScope,
      String startDateRaw,
      String endDateRaw,
      UUID leadTypeId,
      String leadsTypeRaw,
      UUID rmUserId,
      int requestedPage,
      int requestedSize) {
    var filter =
        resolveFilter(
            actor, requestedScope, startDateRaw, endDateRaw, leadTypeId, leadsTypeRaw, rmUserId);
    int size =
        requestedSize <= 0
            ? DEFAULT_PAGE_SIZE
            : Math.min(MAX_PAGE_SIZE, requestedSize);
    int page = Math.max(0, requestedPage);
    var summary =
        repository.summary(
            filter.scope(),
            filter.today(),
            filter.startDate(),
            filter.endDate(),
            filter.leadTypeId(),
            filter.leadsType(),
            filter.rmUserId());
    int totalPages =
        summary.totalRows() == 0 ? 0 : (int) ((summary.totalRows() + size - 1) / size);
    var rows =
        summary.totalRows() == 0
            ? List.<ReportRow>of()
            : repository.leadsPage(
                filter.scope(),
                filter.today(),
                filter.startDate(),
                filter.endDate(),
                filter.leadTypeId(),
                filter.leadsType(),
                filter.rmUserId(),
                page,
                size);
    var items = rows.stream().map(ReportService::toItemResponse).toList();
    return new ReportPreviewResponse(
        items, summary.totalRows(), summary.totalAmount(), page, size, totalPages);
  }

  @Transactional(readOnly = true)
  public ExportFile export(UUID actor, String requestedScope) {
    return export(actor, requestedScope, null, null, null, null, null);
  }

  @Transactional(readOnly = true)
  public ExportFile export(
      UUID actor,
      String requestedScope,
      String startDateRaw,
      String endDateRaw,
      UUID leadTypeId,
      UUID rmUserId) {
    return export(actor, requestedScope, startDateRaw, endDateRaw, leadTypeId, null, rmUserId);
  }

  @Transactional(readOnly = true)
  public ExportFile export(
      UUID actor,
      String requestedScope,
      String startDateRaw,
      String endDateRaw,
      UUID leadTypeId,
      String leadsTypeRaw,
      UUID rmUserId) {
    var filter =
        resolveFilter(
            actor, requestedScope, startDateRaw, endDateRaw, leadTypeId, leadsTypeRaw, rmUserId);
    var rows =
        repository.leads(
            filter.scope(),
            filter.today(),
            filter.startDate(),
            filter.endDate(),
            filter.leadTypeId(),
            filter.leadsType(),
            filter.rmUserId());
    try (var workbook = new XSSFWorkbook();
        var out = new ByteArrayOutputStream()) {
      XSSFSheet sheet = workbook.createSheet(SHEET_NAME);
      DataFormat dataFormat = workbook.createDataFormat();
      short dateFmt = dataFormat.getFormat("yyyy-mm-dd");
      short numberFmt = dataFormat.getFormat("#,##0");

      XSSFColor headerBlue = new XSSFColor(new byte[] {(byte) 0x44, (byte) 0x72, (byte) 0xC4}, null);
      XSSFColor zebraBlue = new XSSFColor(new byte[] {(byte) 0xD9, (byte) 0xE1, (byte) 0xF2}, null);
      XSSFColor borderColor =
          new XSSFColor(new byte[] {(byte) 0xB4, (byte) 0xC6, (byte) 0xE7}, null);

      XSSFFont headerFont = workbook.createFont();
      headerFont.setFontName("Calibri");
      headerFont.setFontHeightInPoints((short) 11);
      headerFont.setBold(true);
      headerFont.setColor(IndexedColors.WHITE.getIndex());

      XSSFCellStyle headerStyle = workbook.createCellStyle();
      headerStyle.setFont(headerFont);
      headerStyle.setFillForegroundColor(headerBlue);
      headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
      headerStyle.setAlignment(HorizontalAlignment.LEFT);
      headerStyle.setVerticalAlignment(VerticalAlignment.CENTER);
      applyThinBorder(headerStyle, borderColor);

      XSSFFont bodyFont = workbook.createFont();
      bodyFont.setFontName("Calibri");
      bodyFont.setFontHeightInPoints((short) 11);

      XSSFCellStyle textOdd = createBodyStyle(workbook, bodyFont, null, borderColor, HorizontalAlignment.LEFT, (short) 0);
      XSSFCellStyle textEven = createBodyStyle(workbook, bodyFont, zebraBlue, borderColor, HorizontalAlignment.LEFT, (short) 0);
      XSSFCellStyle dateOdd = createBodyStyle(workbook, bodyFont, null, borderColor, HorizontalAlignment.CENTER, dateFmt);
      XSSFCellStyle dateEven = createBodyStyle(workbook, bodyFont, zebraBlue, borderColor, HorizontalAlignment.CENTER, dateFmt);
      XSSFCellStyle numOdd = createBodyStyle(workbook, bodyFont, null, borderColor, HorizontalAlignment.RIGHT, numberFmt);
      XSSFCellStyle numEven = createBodyStyle(workbook, bodyFont, zebraBlue, borderColor, HorizontalAlignment.RIGHT, numberFmt);

      int[] maxChars = new int[HEADERS.length];
      XSSFRow header = sheet.createRow(0);
      header.setHeightInPoints(22f);
      for (int i = 0; i < HEADERS.length; i++) {
        XSSFCell cell = header.createCell(i);
        cell.setCellValue(HEADERS[i]);
        cell.setCellStyle(headerStyle);
        maxChars[i] = HEADERS[i].length() + 4;
      }

      DecimalFormat widthNumberFmt = new DecimalFormat("#,##0");
      int rowIndex = 1;
      for (var row : rows) {
        boolean isZebra = (rowIndex % 2) == 0;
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
          row.productCategory(),
          row.amount(),
          row.status(),
          row.aging(),
          row.remarks()
        };
        XSSFRow excel = sheet.createRow(rowIndex++);
        excel.setHeightInPoints(19f);
        for (int i = 0; i < values.length; i++) {
          XSSFCell cell = excel.createCell(i);
          Object value = values[i];
          if (value instanceof LocalDate localDate) {
            cell.setCellValue(localDate);
            cell.setCellStyle(isZebra ? dateEven : dateOdd);
            maxChars[i] = Math.max(maxChars[i], 12);
          } else if (value instanceof BigDecimal dec) {
            cell.setCellValue(dec.doubleValue());
            cell.setCellStyle(isZebra ? numEven : numOdd);
            maxChars[i] = Math.max(maxChars[i], widthNumberFmt.format(dec).length() + 2);
          } else if (value instanceof Number number) {
            cell.setCellValue(number.doubleValue());
            cell.setCellStyle(isZebra ? numEven : numOdd);
            maxChars[i] = Math.max(maxChars[i], String.valueOf(number).length() + 2);
          } else {
            String str = value == null ? "" : value.toString();
            cell.setCellValue(str);
            cell.setCellStyle(isZebra ? textEven : textOdd);
            maxChars[i] = Math.max(maxChars[i], str.length() + 2);
          }
        }
      }

      if (!rows.isEmpty()) {
        AreaReference area =
            new AreaReference(
                new CellReference(0, 0),
                new CellReference(rows.size(), HEADERS.length - 1),
                SpreadsheetVersion.EXCEL2007);
        XSSFTable table = sheet.createTable(area);
        table.setName(TABLE_NAME);
        table.setDisplayName(TABLE_NAME);
        CTTable ctTable = table.getCTTable();
        ctTable.setId(1L);
        ctTable.setHeaderRowCount(1L);
        ctTable.setTotalsRowShown(false);
        var ctCols = ctTable.getTableColumns();
        for (int i = 0; i < HEADERS.length; i++) {
          ctCols.getTableColumnArray(i).setName(HEADERS[i]);
        }
        var autoFilter =
            ctTable.isSetAutoFilter() ? ctTable.getAutoFilter() : ctTable.addNewAutoFilter();
        autoFilter.setRef(area.formatAsString());
        CTTableStyleInfo styleInfo =
            ctTable.isSetTableStyleInfo()
                ? ctTable.getTableStyleInfo()
                : ctTable.addNewTableStyleInfo();
        styleInfo.setName(TABLE_STYLE);
        styleInfo.setShowColumnStripes(false);
        styleInfo.setShowRowStripes(true);
        styleInfo.setShowFirstColumn(false);
        styleInfo.setShowLastColumn(false);
      } else {
        sheet.setAutoFilter(new CellRangeAddress(0, 0, 0, HEADERS.length - 1));
      }

      sheet.createFreezePane(0, 1);

      for (int i = 0; i < HEADERS.length; i++) {
        int clamped = Math.max(12, Math.min(46, maxChars[i] + 2));
        sheet.setColumnWidth(i, clamped * 256);
      }

      workbook.write(out);
      return new ExportFile(
          "LeadsReport-" + filter.today() + ".xlsx",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          out.toByteArray(),
          rows.size());
    } catch (IOException e) {
      throw new IllegalStateException("Report generation failed", e);
    }
  }

  private ResolvedFilter resolveFilter(
      UUID actor,
      String requestedScope,
      String startDateRaw,
      String endDateRaw,
      UUID leadTypeId,
      String leadsTypeRaw,
      UUID rmUserId) {
    String normalizedScope =
        requestedScope == null || requestedScope.isBlank() ? "my" : requestedScope.trim();
    boolean isTeam;
    if ("team".equalsIgnoreCase(normalizedScope)) {
      isTeam = true;
    } else if ("my".equalsIgnoreCase(normalizedScope)) {
      isTeam = false;
    } else {
      throw BusinessException.badRequest("Scope harus my atau team.");
    }

    AccessScope actorScope = access.scope(actor);
    AccessScope effectiveScope;
    UUID effectiveRmId = null;
    if (isTeam) {
      access.requireMonitoring(actorScope);
      effectiveScope = actorScope;
      if (rmUserId != null) {
        if (!access.canViewUser(effectiveScope, rmUserId)) throw BusinessException.forbidden();
        effectiveRmId = rmUserId;
      }
    } else {
      effectiveScope = new AccessScope(actor, Set.of(), Set.of());
    }

    LocalDate startDate = parseDate(startDateRaw);
    LocalDate endDate = parseDate(endDateRaw);
    if (startDate != null && endDate != null && startDate.isAfter(endDate)) {
      var tmp = startDate;
      startDate = endDate;
      endDate = tmp;
    }

    UUID effectiveLeadTypeId = leadTypeId;
    String effectiveLeadsType = null;
    if (effectiveLeadTypeId == null && leadsTypeRaw != null && !leadsTypeRaw.isBlank()) {
      String trimmed = leadsTypeRaw.trim();
      try {
        effectiveLeadTypeId = UUID.fromString(trimmed);
      } catch (IllegalArgumentException ignored) {
        effectiveLeadsType = trimmed;
      }
    }

    return new ResolvedFilter(
        effectiveScope,
        LocalDate.now(clock),
        startDate,
        endDate,
        effectiveLeadTypeId,
        effectiveLeadsType,
        effectiveRmId);
  }

  private static ReportItemResponse toItemResponse(ReportRow row) {
    return new ReportItemResponse(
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
        row.productCategory(),
        row.amount(),
        row.status(),
        row.aging(),
        row.remarks());
  }

  private static XSSFCellStyle createBodyStyle(
      XSSFWorkbook workbook,
      XSSFFont font,
      XSSFColor fill,
      XSSFColor borderColor,
      HorizontalAlignment align,
      short dataFormat) {
    XSSFCellStyle style = workbook.createCellStyle();
    style.setFont(font);
    if (fill != null) {
      style.setFillForegroundColor(fill);
      style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
    }
    style.setAlignment(align);
    style.setVerticalAlignment(VerticalAlignment.CENTER);
    if (dataFormat != 0) style.setDataFormat(dataFormat);
    applyThinBorder(style, borderColor);
    return style;
  }

  private static void applyThinBorder(XSSFCellStyle style, XSSFColor color) {
    style.setBorderTop(BorderStyle.THIN);
    style.setBorderBottom(BorderStyle.THIN);
    style.setBorderLeft(BorderStyle.THIN);
    style.setBorderRight(BorderStyle.THIN);
    style.setTopBorderColor(color);
    style.setBottomBorderColor(color);
    style.setLeftBorderColor(color);
    style.setRightBorderColor(color);
  }

  private static LocalDate parseDate(String value) {
    if (value == null || value.isBlank()) return null;
    try {
      String trimmed = value.trim();
      return LocalDate.parse(trimmed.substring(0, Math.min(10, trimmed.length())));
    } catch (java.time.format.DateTimeParseException e) {
      throw BusinessException.badRequest("Format tanggal laporan tidak valid: " + value);
    }
  }

  private record ResolvedFilter(
      AccessScope scope,
      LocalDate today,
      LocalDate startDate,
      LocalDate endDate,
      UUID leadTypeId,
      String leadsType,
      UUID rmUserId) {}
}
