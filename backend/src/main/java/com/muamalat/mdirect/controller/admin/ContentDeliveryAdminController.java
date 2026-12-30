package com.muamalat.mdirect.controller.admin;

import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.service.content.ContentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Admin: content")
@RestController
@RequestMapping("/api/v1/admin/content/{id}")
public class ContentDeliveryAdminController {
  private final ContentService service;
  public ContentDeliveryAdminController(ContentService service) { this.service = service; }

  @PostMapping("/distribute")
  @Operation(summary = "Distribusi konten sesuai target; idempotent dan mempertahankan flag baca")
  public Map<String, Integer> distribute(Authentication actor, @PathVariable UUID id) {
    return service.distribute(UUID.fromString(actor.getName()), id);
  }

  @GetMapping("/deliveries")
  @Operation(summary = "Pantau penerima dan flag baca")
  public List<AdminRecordResponse> deliveries(Authentication actor, @PathVariable UUID id,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return service.deliveries(UUID.fromString(actor.getName()), id, offset, limit);
  }
}
