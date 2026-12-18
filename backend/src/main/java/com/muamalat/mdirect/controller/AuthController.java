package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.model.User;
import com.muamalat.mdirect.repository.UserRepository;
import com.muamalat.mdirect.security.JwtService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class AuthController {
    private final UserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthController(UserRepository userRepo, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of("status", "UP", "service", "MDirect DDNM Spring Boot API");
    }

    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String nik = body.getOrDefault("nik", "").trim();
        String password = body.getOrDefault("password", "");
        User user = userRepo.findByNik(nik).orElse(null);
        if (user == null || !passwordEncoder.matches(password, user.getPasswordHash())) {
            return ResponseEntity.status(401).body(Map.of("message", "NIK atau password tidak valid."));
        }
        String token = jwtService.generateToken(user.getNik(), user.getRole());
        return ResponseEntity.ok(Map.of("token", token, "user", toUserDto(user)));
    }

    @GetMapping("/auth/me")
    public ResponseEntity<?> me(Authentication auth) {
        User user = userRepo.findByNik(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(404).body(Map.of("message", "User tidak ditemukan"));
        return ResponseEntity.ok(toUserDto(user));
    }

    public static Map<String, Object> toUserDto(User u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("userId", u.getUserId());
        m.put("nik", u.getNik());
        m.put("name", u.getName());
        m.put("position", u.getPosition());
        m.put("role", u.getRole());
        m.put("mktCodes", u.getMktCodes());
        m.put("uplineNik", u.getUplineNik());
        m.put("attendanceToday", u.getAttendanceToday());
        return m;
    }
}

