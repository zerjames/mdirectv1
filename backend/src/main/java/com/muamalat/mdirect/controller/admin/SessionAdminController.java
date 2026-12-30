package com.muamalat.mdirect.controller.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.service.admin.AdministrationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Admin: sessions/events", description = "Riwayat tidak ditulis ulang. DELETE session melakukan revocation, bukan menghapus log.")
@RestController
@RequestMapping("/api/v1/admin")
public class SessionAdminController {
  private final AdministrationService service;
  public SessionAdminController(AdministrationService service) { this.service = service; }

  @GetMapping("/sessions")
  @Operation(summary = "Daftar sesi tanpa token/hash")
  public List<AdminRecordResponse> sessions(Authentication actor, @RequestParam(defaultValue = "0") int offset,
      @RequestParam(defaultValue = "50") int limit) {
    return service.list(UUID.fromString(actor.getName()), LOGINS, offset, limit);
  }

  @GetMapping("/sessions/{id}")
  @Operation(summary = "Detail sesi tanpa token/hash")
  public AdminRecordResponse session(Authentication actor, @PathVariable UUID id) {
    return service.get(UUID.fromString(actor.getName()), LOGINS, id);
  }

  @DeleteMapping("/sessions/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Cabut sesi login")
  public void revoke(Authentication actor, @PathVariable UUID id) {
    service.revokeSession(UUID.fromString(actor.getName()), id);
  }

  @GetMapping("/lead-events")
  @Operation(summary = "Daftar riwayat lead; hanya baca")
  public List<AdminRecordResponse> events(Authentication actor, @RequestParam(defaultValue = "0") int offset,
      @RequestParam(defaultValue = "50") int limit) {
    return service.list(UUID.fromString(actor.getName()), LEAD_EVENTS, offset, limit);
  }
}
