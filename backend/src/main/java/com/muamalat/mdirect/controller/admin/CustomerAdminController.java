package com.muamalat.mdirect.controller.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.CUSTOMERS;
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

@Tag(name = "Admin: customers", description = "Memerlukan role ADMIN aktif. PUT mengganti seluruh field input.")
@RestController
@RequestMapping("/api/v1/admin/customers")
public class CustomerAdminController {
  private final AdministrationService service;
  public CustomerAdminController(AdministrationService service) { this.service = service; }

  @GetMapping
  @Operation(summary = "Daftar customers termasuk data nonaktif")
  public List<AdminRecordResponse> list(Authentication actor,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return service.list(UUID.fromString(actor.getName()), CUSTOMERS, offset, limit);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Detail customers")
  public AdminRecordResponse get(Authentication actor, @PathVariable UUID id) {
    return service.get(UUID.fromString(actor.getName()), CUSTOMERS, id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Buat customers")
  public AdminRecordResponse create(Authentication actor, @Valid @RequestBody AdminRequests.Customer request) {
    return service.customer(UUID.fromString(actor.getName()), null, request);
  }

  @PutMapping("/{id}")
  @Operation(summary = "Ganti data customers")
  public AdminRecordResponse update(Authentication actor, @PathVariable UUID id,
      @Valid @RequestBody AdminRequests.Customer request) {
    return service.customer(UUID.fromString(actor.getName()), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Hapus customers; ditolak bila masih direferensikan")
  public void delete(Authentication actor, @PathVariable UUID id) {
    service.delete(UUID.fromString(actor.getName()), CUSTOMERS, id);
  }
}

