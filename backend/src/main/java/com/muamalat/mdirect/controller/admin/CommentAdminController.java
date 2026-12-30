package com.muamalat.mdirect.controller.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.LEAD_COMMENTS;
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

@Tag(name = "Admin: lead-comments", description = "Role ADMIN. Koreksi tunduk pada validasi riwayat bisnis. Approval cuti tetap melalui kursi atasan langsung.")
@RestController
@RequestMapping("/api/v1/admin/lead-comments")
public class CommentAdminController {
  private final AdministrationService administration;
  private final OperationsAdminService service;
  public CommentAdminController(AdministrationService administration, OperationsAdminService service) {
    this.administration = administration; this.service = service;
  }

  @GetMapping
  @Operation(summary = "Daftar administratif lead-comments")
  public List<AdminRecordResponse> list(Authentication actor,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return administration.list(UUID.fromString(actor.getName()), LEAD_COMMENTS, offset, limit);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Detail administratif lead-comments")
  public AdminRecordResponse get(Authentication actor, @PathVariable UUID id) {
    return administration.get(UUID.fromString(actor.getName()), LEAD_COMMENTS, id);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Buat lead-comments")
  public AdminRecordResponse create(Authentication actor, @Valid @RequestBody AdminRequests.Comment request) {
    return service.comment(UUID.fromString(actor.getName()), null, request);
  }

  @PutMapping("/{id}")
  @Operation(summary = "Koreksi lead-comments")
  public AdminRecordResponse update(Authentication actor, @PathVariable UUID id,
      @Valid @RequestBody AdminRequests.Comment request) {
    return service.comment(UUID.fromString(actor.getName()), id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Hapus lead-comments; riwayat yang dilindungi mengembalikan 409")
  public void delete(Authentication actor, @PathVariable UUID id) {
    administration.delete(UUID.fromString(actor.getName()), LEAD_COMMENTS, id);
  }
}

