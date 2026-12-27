package com.muamalat.mdirect.repository.health;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class HealthRepository {
  private final JdbcTemplate jdbc;

  public HealthRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public int applicationTableCount() {
    return jdbc.queryForObject(
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND"
            + " table_type='BASE TABLE' AND table_name<>'flyway_schema_history'",
        Integer.class);
  }
}
