package com.muamalat.mdirect.controller.master;

import com.muamalat.mdirect.dto.response.master.MasterResponse;
import com.muamalat.mdirect.service.master.MasterService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Master data")
@RestController
@RequestMapping("/api/v1/master")
public class MasterController {
  private final MasterService service;

  public MasterController(MasterService service) {
    this.service = service;
  }

  @GetMapping
  @Operation(summary = "Pilihan data master aktif")
  public MasterResponse all(Authentication actor) {
    UUID actorId = actor == null ? null : UUID.fromString(actor.getName());
    return service.all(actorId);
  }
}
