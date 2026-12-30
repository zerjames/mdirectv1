package com.muamalat.mdirect.controller.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.ORGANIZATION_UNITS;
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

@Tag(name = "Admin: organization-units", description = "Memerlukan role ADMIN aktif. PUT mengganti seluruh field input.")
@RestController
@RequestMapping("/api/v1/admin/organization-units")
public class OrganizationUnitAdminController {
  private final AdministrationService service;
  public OrganizationUnitAdminController(AdministrationService service) { this.service = service; }

  @GetMapping
  @Operation(summary = "Daftar organization-units termasuk data nonaktif")
  public List<AdminRecordResponse> list(Authentication actor,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return service.list(UUID.fromString(actor.getName()), ORGANIZATION_UNITS, offset, limit);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Detail organization-units")
  public AdminRecordResponse get(Authentication actor, @PathVariable UUID id) {
    return service.get(UUID.fromString(actor.getName()), ORGANIZATION_UNITS, id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Buat organization-units")
  public AdminRecordResponse create(Authentication actor, @Valid @RequestBody AdminRequests.Unit request) {
    return service.unit(UUID.fromString(actor.getName()), null, request);
  }

  @PutMapping("/{id}")
  @Operation(summary = "Ganti data organization-units")
  public AdminRecordResponse update(Authentication actor, @PathVariable UUID id,
      @Valid @RequestBody AdminRequests.Unit request) {
    return service.unit(UUID.fromString(actor.getName()), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Hapus organization-units; ditolak bila masih direferensikan")
  public void delete(Authentication actor, @PathVariable UUID id) {
    service.delete(UUID.fromString(actor.getName()), ORGANIZATION_UNITS, id);
  }
}

