package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.model.Lead;
import com.muamalat.mdirect.model.User;
import com.muamalat.mdirect.repository.LeadRepository;
import com.muamalat.mdirect.repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/team")
public class TeamController {
    private final UserRepository userRepo;
    private final LeadRepository leadRepo;

    public TeamController(UserRepository userRepo, LeadRepository leadRepo) {
        this.userRepo = userRepo;
        this.leadRepo = leadRepo;
    }

    @GetMapping
    public ResponseEntity<?> monitoringTeam(Authentication auth) {
        User spv = userRepo.findByNik(auth.getName()).orElse(null);
        if (spv == null) return ResponseEntity.status(404).build();

        List<User> downlines = userRepo.findByUplineNikOrderByNikAsc(spv.getNik());
        List<Map<String, Object>> rows = new ArrayList<>();
        for (User d : downlines) {
            List<Lead> leads = leadRepo.findByOwnerNikOrderByDueDateAscLeadIdDesc(d.getNik());
            long active = leads.stream().filter(l -> !"Closed".equalsIgnoreCase(l.getStatus())).count();
            long actioned = leads.stream().filter(l -> !"Closed".equalsIgnoreCase(l.getStatus()) && l.isActionedToday()).count();
            long closed = leads.stream().filter(l -> "Closed".equalsIgnoreCase(l.getStatus())).count();

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("nik", d.getNik());
            m.put("name", d.getName());
            m.put("position", d.getPosition());
            m.put("mktCodes", d.getMktCodes());
            m.put("attendanceToday", d.getAttendanceToday());
            m.put("actionedCount", actioned);
            m.put("activeCount", active);
            m.put("closedCount", closed);
            rows.add(m);
        }

        return ResponseEntity.ok(Map.of(
                "supervisor", AuthController.toUserDto(spv),
                "members", rows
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
        List<Lead> leads = LeadController.filterLeads(
                leadRepo.findByOwnerNikOrderByDueDateAscLeadIdDesc(nik), status, ref, client
        );
        return ResponseEntity.ok(Map.of(
                "staff", AuthController.toUserDto(staff),
                "leads", leads
        ));
    }
}

