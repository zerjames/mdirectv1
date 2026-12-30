package com.muamalat.mdirect.controller.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.ACTIVITIES;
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

@Tag(name = "Admin: activities", description = "Role ADMIN. Koreksi tunduk pada validasi riwayat bisnis. Approval cuti tetap melalui kursi atasan langsung.")
@RestController
@RequestMapping("/api/v1/admin/activities")
public class ActivityAdminController {
  private final AdministrationService administration;
  private final OperationsAdminService service;
  public ActivityAdminController(AdministrationService administration, OperationsAdminService service) {
    this.administration = administration; this.service = service;
  }

  @GetMapping
  @Operation(summary = "Daftar administratif activities")
  public List<AdminRecordResponse> list(Authentication actor,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return administration.list(UUID.fromString(actor.getName()), ACTIVITIES, offset, limit);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Detail administratif activities")
  public AdminRecordResponse get(Authentication actor, @PathVariable UUID id) {
    return service.activityDetail(UUID.fromString(actor.getName()), id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Buat activities")
  public AdminRecordResponse create(Authentication actor, @Valid @RequestBody AdminRequests.Activity request) {
    return service.activity(UUID.fromString(actor.getName()), null, request);
  }

  @PutMapping("/{id}")
  @Operation(summary = "Koreksi activities")
  public AdminRecordResponse update(Authentication actor, @PathVariable UUID id,
      @Valid @RequestBody AdminRequests.Activity request) {
    return service.activity(UUID.fromString(actor.getName()), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Hapus activities; riwayat yang dilindungi mengembalikan 409")
  public void delete(Authentication actor, @PathVariable UUID id) {
    service.deleteActivity(UUID.fromString(actor.getName()), id);
  }
}

