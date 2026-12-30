package com.muamalat.mdirect.controller.admin;

import com.muamalat.mdirect.dto.request.admin.AdminRequests.Master;
import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.model.master.ManagedMaster;
import com.muamalat.mdirect.service.admin.AdministrationService;
import io.swagger.v3.oas.annotations.*;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Admin: master", description = "Role ADMIN. Kode immutable; pilihan inti tidak dapat dihapus/nonaktifkan. statusClassId hanya untuk statuses, description hanya untuk segments.")
@RestController
@RequestMapping("/api/v1/admin/master/{resource}")
public class MasterAdminController {
  private final AdministrationService service;
  public MasterAdminController(AdministrationService service) { this.service = service; }

  @GetMapping
  @Operation(summary = "Daftar master termasuk pilihan nonaktif")
  public List<AdminRecordResponse> list(Authentication actor, @PathVariable String resource,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return service.list(UUID.fromString(actor.getName()), ManagedMaster.parse(resource).table, offset, limit);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Detail master")
  public AdminRecordResponse get(Authentication actor, @PathVariable String resource, @PathVariable UUID id) {
    return service.get(UUID.fromString(actor.getName()), ManagedMaster.parse(resource).table, id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Buat pilihan master")
  public AdminRecordResponse create(Authentication actor, @PathVariable String resource,
      @Valid @RequestBody Master request) {
    return service.master(UUID.fromString(actor.getName()), ManagedMaster.parse(resource), null, request);
  }

  @PutMapping("/{id}")
  @Operation(summary = "Ganti nama/aktivasi master tanpa mengubah kode")
  public AdminRecordResponse update(Authentication actor, @PathVariable String resource,
      @PathVariable UUID id, @Valid @RequestBody Master request) {
    return service.master(UUID.fromString(actor.getName()), ManagedMaster.parse(resource), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Hapus pilihan master yang tidak digunakan")
  public void delete(Authentication actor, @PathVariable String resource, @PathVariable UUID id) {
    service.deleteMaster(UUID.fromString(actor.getName()), ManagedMaster.parse(resource), id);
  }
}
