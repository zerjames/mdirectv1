package com.muamalat.mdirect.controller.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.POSITIONS;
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

@Tag(name = "Admin: positions", description = "Memerlukan role ADMIN aktif. PUT mengganti seluruh field input.")
@RestController
@RequestMapping("/api/v1/admin/positions")
public class PositionAdminController {
  private final AdministrationService service;
  public PositionAdminController(AdministrationService service) { this.service = service; }

  @GetMapping
  @Operation(summary = "Daftar positions termasuk data nonaktif")
  public List<AdminRecordResponse> list(Authentication actor,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return service.list(UUID.fromString(actor.getName()), POSITIONS, offset, limit);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Detail positions")
  public AdminRecordResponse get(Authentication actor, @PathVariable UUID id) {
    return service.get(UUID.fromString(actor.getName()), POSITIONS, id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Buat positions")
  public AdminRecordResponse create(Authentication actor, @Valid @RequestBody AdminRequests.Position request) {
    return service.position(UUID.fromString(actor.getName()), null, request);
  }

  @PutMapping("/{id}")
  @Operation(summary = "Ganti data positions")
  public AdminRecordResponse update(Authentication actor, @PathVariable UUID id,
      @Valid @RequestBody AdminRequests.Position request) {
    return service.position(UUID.fromString(actor.getName()), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Hapus positions; ditolak bila masih direferensikan")
  public void delete(Authentication actor, @PathVariable UUID id) {
    service.delete(UUID.fromString(actor.getName()), POSITIONS, id);
  }
}

