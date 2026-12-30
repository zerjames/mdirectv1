package com.muamalat.mdirect.controller.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.USER_ASSIGNMENTS;
import com.muamalat.mdirect.dto.request.admin.AdminRequests;
import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.service.admin.AdministrationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Admin: assignments", description = "Memerlukan role ADMIN aktif. PUT mengganti seluruh field input.")
@RestController
@RequestMapping("/api/v1/admin/assignments")
public class AssignmentAdminController {
  private final AdministrationService service;
  public AssignmentAdminController(AdministrationService service) { this.service = service; }

  @GetMapping
  @Operation(summary = "Daftar assignments termasuk data nonaktif")
  public List<AdminRecordResponse> list(Authentication actor,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return service.list(UUID.fromString(actor.getName()), USER_ASSIGNMENTS, offset, limit);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Detail assignments")
  public AdminRecordResponse get(Authentication actor, @PathVariable UUID id) {
    return service.get(UUID.fromString(actor.getName()), USER_ASSIGNMENTS, id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Buat assignments")
  public AdminRecordResponse create(Authentication actor, @Valid @RequestBody AdminRequests.Assignment request) {
    return service.assignment(UUID.fromString(actor.getName()), null, request);
  }

  @PutMapping("/{id}")
  @Operation(summary = "Ganti data assignments")
  public AdminRecordResponse update(Authentication actor, @PathVariable UUID id,
      @Valid @RequestBody AdminRequests.Assignment request) {
    return service.assignment(UUID.fromString(actor.getName()), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Hapus assignments; ditolak bila masih direferensikan")
  public void delete(Authentication actor, @PathVariable UUID id) {
    service.delete(UUID.fromString(actor.getName()), USER_ASSIGNMENTS, id);
  }
}

