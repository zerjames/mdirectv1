package com.muamalat.mdirect.controller.report;

import com.muamalat.mdirect.dto.response.report.ReportPreviewResponse;
import com.muamalat.mdirect.service.report.ReportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Reports")
@RestController
@RequestMapping("/api/v1/reports")
public class ReportController {
  private final ReportService service;

  public ReportController(ReportService service) {
    this.service = service;
  }

  @GetMapping("/preview")
  @Operation(summary = "Pratinjau tabel laporan 17 kolom terpaginasi sesuai cakupan")
  public ReportPreviewResponse preview(
      Authentication actor,
      @Parameter(
              description = "my: laporan milik sendiri; team: laporan seluruh tim dalam cakupan",
              schema = @Schema(allowableValues = {"my", "team"}))
          @RequestParam(defaultValue = "my")
          String scope,
      @RequestParam(required = false) String startDate,
      @RequestParam(required = false) String endDate,
      @RequestParam(required = false) UUID leadTypeId,
      @RequestParam(required = false) String leadsType,
      @RequestParam(required = false) UUID rmUserId,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "25") int size) {
    return service.preview(
        UUID.fromString(actor.getName()),
        scope,
        startDate,
        endDate,
        leadTypeId,
        leadsType,
        rmUserId,
        page,
        size);
  }

  @GetMapping(
      value = "/export",
      produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
  @Operation(summary = "Unduh laporan XLSX 17 kolom sesuai cakupan")
  @ApiResponse(
      responseCode = "200",
      description = "File laporan XLSX",
      content =
          @Content(
              mediaType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              schema = @Schema(type = "string", format = "binary")))
  public ResponseEntity<byte[]> export(
      Authentication actor,
      @Parameter(
              description = "my: laporan milik sendiri; team: laporan seluruh tim dalam cakupan",
              schema = @Schema(allowableValues = {"my", "team"}))
          @RequestParam(defaultValue = "my")
          String scope,
      @RequestParam(required = false) String startDate,
      @RequestParam(required = false) String endDate,
      @RequestParam(required = false) UUID leadTypeId,
      @RequestParam(required = false) String leadsType,
      @RequestParam(required = false) UUID rmUserId) {
    var file =
        service.export(
            UUID.fromString(actor.getName()),
            scope,
            startDate,
            endDate,
            leadTypeId,
            leadsType,
            rmUserId);
    return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + file.fileName())
        .header("X-Report-Row-Count", String.valueOf(file.rowCount()))
        .contentType(MediaType.parseMediaType(file.contentType()))
        .body(file.bytes());
  }
}
