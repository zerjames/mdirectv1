package com.muamalat.mdirect.controller.health;

import com.muamalat.mdirect.dto.response.common.HealthResponse;
import com.muamalat.mdirect.service.health.HealthService;
import org.springframework.web.bind.annotation.*;

@RestController
public class HealthController {
  private final HealthService service;

  public HealthController(HealthService service) {
    this.service = service;
  }

  @GetMapping("/api/v1/health")
  public HealthResponse health() {
    return service.health();
  }
}
