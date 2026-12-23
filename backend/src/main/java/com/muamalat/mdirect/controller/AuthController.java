package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.security.JwtService;
import com.muamalat.mdirect.service.UserContextService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class AuthController {
    private final UserContextService userContext;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final JdbcTemplate jdbc;

    public AuthController(
            UserContextService userContext,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            JdbcTemplate jdbc
    ) {
        this.userContext = userContext;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.jdbc = jdbc;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Integer tableCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
                Integer.class
        );
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("status", "UP");
        res.put("service", "MDirect Branch Portal API");
        res.put("schema", "36-tables");
        res.put("tableCount", tableCount != null ? tableCount : 0);
        return res;
    }

    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String identifier = firstNonBlank(
                body.get("identifier"),
                body.get("username"),
                body.get("salesAccount"),
                body.get("nik")
        );
        String password = body.getOrDefault("password", "");

        Optional<Map<String, Object>> found = userContext.findActiveUserAuthRecord(identifier);
        if (found.isEmpty()) {
            return ResponseEntity.status(401).body(Map.of("message", "Username / Sales Account atau password tidak valid."));
        }

        Map<String, Object> row = found.get();
        String hash = String.valueOf(row.get("password_hash"));
        if (!passwordEncoder.matches(password, hash)) {
            return ResponseEntity.status(401).body(Map.of("message", "Username / Sales Account atau password tidak valid."));
        }

        UUID userId = (UUID) row.get("id");
        Map<String, Object> userDto = userContext.buildUserDto(userId);
        String role = String.valueOf(userDto.getOrDefault("role", "RM"));
        String salesAccount = String.valueOf(userDto.getOrDefault("salesAccount", ""));

        String token = jwtService.generateToken(userId, role, salesAccount);
        String tokenHash = JwtService.sha256Hex(token);
        Instant now = Instant.now();
        Instant expires = now.plusMillis(jwtService.getExpirationMs());

        jdbc.update("""
                INSERT INTO logins (user_id, session_token_hash, logged_in_at, expires_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?)
                """, userId, tokenHash, Timestamp.from(now), Timestamp.from(expires), Timestamp.from(now));

        return ResponseEntity.ok(Map.of("token", token, "user", userDto));
    }

    @PostMapping("/auth/logout")
    public ResponseEntity<?> logout(Authentication auth) {
        if (auth != null && auth.getCredentials() instanceof String token && !token.isBlank()) {
            String tokenHash = JwtService.sha256Hex(token);
            jdbc.update("UPDATE logins SET logged_out_at = CURRENT_TIMESTAMP WHERE session_token_hash = ?", tokenHash);
        }
        return ResponseEntity.ok(Map.of("message", "Logout berhasil"));
    }

    @GetMapping("/auth/me")
    public ResponseEntity<?> me(Authentication auth) {
        UUID userId = UUID.fromString(auth.getName());
        Map<String, Object> dto = userContext.buildUserDto(userId);
        if (dto == null) {
            return ResponseEntity.status(404).body(Map.of("message", "User tidak ditemukan"));
        }
        return ResponseEntity.ok(dto);
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return "";
    }
}
