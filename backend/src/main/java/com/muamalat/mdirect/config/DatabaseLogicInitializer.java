package com.muamalat.mdirect.config;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;

@Component
@Order(1)
public class DatabaseLogicInitializer implements CommandLineRunner {
    private final DataSource dataSource;

    public DatabaseLogicInitializer(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @Override
    public void run(String... args) {
        try (var conn = dataSource.getConnection();
             var stmt = conn.createStatement();
             var in = new ClassPathResource("db/pg_logic.sql").getInputStream()) {
            String sql = new String(in.readAllBytes(), StandardCharsets.UTF_8);
            stmt.execute(sql);
        } catch (Exception e) {
            throw new RuntimeException("Gagal menginisialisasi PostgreSQL Views & PL/pgSQL Functions: " + e.getMessage(), e);
        }
    }
}
