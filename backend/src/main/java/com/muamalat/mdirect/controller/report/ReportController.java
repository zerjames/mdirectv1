package com.muamalat.mdirect.controller.report;

import com.muamalat.mdirect.service.report.ReportService;
import io.swagger.v3.oas.annotations.Operation;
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

  @GetMapping(
      value = "/export",
      produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
  @Operation(summary = "Unduh laporan XLSX 17 kolom sesuai cakupan")
  public ResponseEntity<byte[]> export(
      Authentication actor, @RequestParam(defaultValue = "my") String scope) {
    var file = service.export(UUID.fromString(actor.getName()), scope);
    return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + file.fileName())
        .contentType(MediaType.parseMediaType(file.contentType()))
        .body(file.bytes());
  }
}
