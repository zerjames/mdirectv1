package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.model.User;
import com.muamalat.mdirect.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/team")
public class TeamController {
    private final UserRepository userRepo;
    private final JdbcTemplate jdbc;

    public TeamController(UserRepository userRepo, JdbcTemplate jdbc) {
        this.userRepo = userRepo;
        this.jdbc = jdbc;
    }

    /**
     * Thin API: seluruh agregasi Monitoring Team dihitung langsung di PostgreSQL VIEW v_monitoring_team.
     */
    @GetMapping
    public ResponseEntity<?> monitoringTeam(Authentication auth) {
        User spv = userRepo.findByNik(auth.getName()).orElse(null);
        if (spv == null) return ResponseEntity.status(404).build();

        List<Map<String, Object>> members = jdbc.queryForList("""
                SELECT nik,
                       name,
                       position,
                       mkt_codes AS "mktCodes",
                       attendance_today AS "attendanceToday",
                       actioned_count AS "actionedCount",
                       active_count AS "activeCount",
                       closed_count AS "closedCount"
                FROM v_monitoring_team
                WHERE upline_nik = ?
                ORDER BY nik ASC
                """, spv.getNik());

        return ResponseEntity.ok(Map.of(
                "supervisor", AuthController.toUserDto(spv),
                "members", members
        ));
    }

    @GetMapping("/{nik}/leads")
    public ResponseEntity<?> downlineLeads(
            @PathVariable String nik,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String ref,
            @RequestParam(required = false) String client
    ) {
        User staff = userRepo.findByNik(nik).orElse(null);
        if (staff == null) return ResponseEntity.status(404).body(Map.of("message", "Staff tidak ditemukan"));
        return ResponseEntity.ok(Map.of(
                "staff", AuthController.toUserDto(staff),
                "leads", LeadController.queryLeadsView(jdbc, nik, status, ref, client)
        ));
    }
}
