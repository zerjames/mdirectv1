package com.muamalat.mdirect.controller.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.ATTENDANCE;
import com.muamalat.mdirect.dto.request.admin.AdminRequests;
import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.service.admin.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Admin: attendance", description = "Role ADMIN. Koreksi tunduk pada validasi riwayat bisnis. Approval cuti tetap melalui kursi atasan langsung.")
@RestController
@RequestMapping("/api/v1/admin/attendance")
public class AttendanceAdminController {
  private final AdministrationService administration;
  private final OperationsAdminService service;
  public AttendanceAdminController(AdministrationService administration, OperationsAdminService service) {
    this.administration = administration; this.service = service;
  }

  @GetMapping
  @Operation(summary = "Daftar administratif attendance")
  public List<AdminRecordResponse> list(Authentication actor,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return administration.list(UUID.fromString(actor.getName()), ATTENDANCE, offset, limit);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Detail administratif attendance")
  public AdminRecordResponse get(Authentication actor, @PathVariable UUID id) {
    return administration.get(UUID.fromString(actor.getName()), ATTENDANCE, id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Buat attendance")
  public AdminRecordResponse create(Authentication actor, @Valid @RequestBody AdminRequests.Attendance request) {
    return service.attendance(UUID.fromString(actor.getName()), null, request);
  }

  @PutMapping("/{id}")
  @Operation(summary = "Koreksi attendance")
  public AdminRecordResponse update(Authentication actor, @PathVariable UUID id,
      @Valid @RequestBody AdminRequests.Attendance request) {
    return service.attendance(UUID.fromString(actor.getName()), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Hapus attendance; riwayat yang dilindungi mengembalikan 409")
  public void delete(Authentication actor, @PathVariable UUID id) {
    service.deleteAttendance(UUID.fromString(actor.getName()), id);
  }
}

