package com.muamalat.mdirect.controller.content;

import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.service.content.ContentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Content")
@RestController
@RequestMapping("/api/v1/content")
public class ContentController {
  private final ContentService service;
  public ContentController(ContentService service) { this.service = service; }

  @GetMapping
  @Operation(summary = "Konten aktif yang sudah didistribusikan ke pengguna")
  public List<AdminRecordResponse> mine(Authentication actor,
      @RequestParam(defaultValue = "0") int offset, @RequestParam(defaultValue = "50") int limit) {
    return service.mine(UUID.fromString(actor.getName()), offset, limit);
  }

  @PostMapping("/{id}/read")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Tandai konten sendiri sudah dibaca")
  public void read(Authentication actor, @PathVariable UUID id) {
    service.read(UUID.fromString(actor.getName()), id);
  }
}
