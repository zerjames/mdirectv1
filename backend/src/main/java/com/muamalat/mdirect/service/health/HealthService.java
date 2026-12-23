package com.muamalat.mdirect.service.health;

import com.muamalat.mdirect.dto.response.common.HealthResponse;
import com.muamalat.mdirect.repository.health.HealthRepository;
import org.springframework.stereotype.Service;

@Service
public class HealthService {
  private final HealthRepository repository;

  public HealthService(HealthRepository repository) {
    this.repository = repository;
  }

  public HealthResponse health() {
    return new HealthResponse(
        "UP", "MDirect Branch Portal API", "35-tables", repository.applicationTableCount());
  }
}
