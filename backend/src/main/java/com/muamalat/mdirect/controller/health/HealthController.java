package com.muamalat.mdirect.controller.health;

import com.muamalat.mdirect.dto.response.common.HealthResponse;
import com.muamalat.mdirect.service.health.HealthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Health")
@RestController
public class HealthController {
  private final HealthService service;

  public HealthController(HealthService service) {
    this.service = service;
  }

  @GetMapping("/api/v1/health")
  @Operation(summary = "Status aplikasi dan jumlah tabel")
  public HealthResponse health() {
    return service.health();
  }
}
