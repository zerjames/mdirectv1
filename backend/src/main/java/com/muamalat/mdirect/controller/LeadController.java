package com.muamalat.mdirect.controller;

import com.muamalat.mdirect.model.*;
import com.muamalat.mdirect.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.nio.file.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/leads")
public class LeadController {
    private final LeadRepository leadRepo;
    private final LeadActivityRepository activityRepo;
    private final LeadCommentRepository commentRepo;
    private final UserRepository userRepo;

    @Value("${app.upload-dir:./uploads}")
    private String uploadDir;

    public LeadController(LeadRepository leadRepo, LeadActivityRepository activityRepo,
                          LeadCommentRepository commentRepo, UserRepository userRepo) {
        this.leadRepo = leadRepo;
        this.activityRepo = activityRepo;
        this.commentRepo = commentRepo;
        this.userRepo = userRepo;
    }

    @GetMapping
    public List<Lead> myLeads(
            Authentication auth,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String ref,
            @RequestParam(required = false) String client
    ) {
        return filterLeads(leadRepo.findByOwnerNikOrderByDueDateAscLeadIdDesc(auth.getName()), status, ref, client);
    }

    @GetMapping("/follow-up")
    public Map<String, Object> followUpQueue(Authentication auth) {
        List<Lead> all = leadRepo.findByOwnerNikOrderByDueDateAscLeadIdDesc(auth.getName());
        LocalDate today = LocalDate.now();
        List<Lead> active = all.stream().filter(l -> !"Closed".equalsIgnoreCase(l.getStatus())).toList();

        // Sort: Overdue first -> Pending not actioned -> Actioned today
        List<Lead> sorted = new ArrayList<>(active);
        sorted.sort(Comparator
                .comparingInt((Lead l) -> {
                    if (!l.isActionedToday() && l.getDueDate() != null && l.getDueDate().isBefore(today)) return 0;
                    if (!l.isActionedToday()) return 1;
                    return 2;
                })
                .thenComparing(Lead::getDueDate, Comparator.nullsLast(Comparator.naturalOrder())));

        long overdueCount = active.stream()
                .filter(l -> !l.isActionedToday() && l.getDueDate() != null && l.getDueDate().isBefore(today)).count();
        long pendingCount = active.stream().filter(l -> !l.isActionedToday()).count();
        long doneCount = active.stream().filter(Lead::isActionedToday).count();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("overdueCount", overdueCount);
        res.put("pendingCount", pendingCount);
        res.put("doneCount", doneCount);
        res.put("totalActive", active.size());
        res.put("items", sorted);
        return res;
    }

    @PostMapping
    public ResponseEntity<?> createOwnLead(Authentication auth, @RequestBody Map<String, Object> body) {
        String ref = String.valueOf(body.getOrDefault("referenceNo", "")).trim();
        String client = String.valueOf(body.getOrDefault("clientName", "")).trim();
        if (ref.length() < 9 || client.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Reference No (min. 9 digit) dan Client Name wajib diisi."));
        }
        Lead l = new Lead();
        l.setOwnerNik(auth.getName());
        l.setLeadsType("Own Lead");
        l.setSource("Own");
        l.setReferenceNo(ref);
        l.setClientName(client.toUpperCase());
        l.setCustomerCategory(String.valueOf(body.getOrDefault("customerCategory", "Individu")));
        l.setSegment(String.valueOf(body.getOrDefault("segment", "LEADS HO")));
        l.setProduct(String.valueOf(body.getOrDefault("product", "FUNDING")));
        l.setAmount(new BigDecimal(String.valueOf(body.getOrDefault("amount", "0"))));
        l.setRemarks(String.valueOf(body.getOrDefault("remarks", "")));
        l.setStatus("Open");
        l.setDueDate(LocalDate.now().plusDays(7));
        l.setActionedToday(false);
        l.setLastActivitySummary("System — Leads Created");
        l = leadRepo.save(l);

        LeadActivity init = new LeadActivity();
        init.setLeadId(l.getLeadId());
        init.setActorNik(auth.getName());
        init.setActivityType("System");
        init.setActivityResult("Leads Created");
        init.setStatusAfter("Open");
        init.setRemarks("Leads Created (Own)");
        init.setCreatedAt(LocalDateTime.now());
        activityRepo.save(init);

        return ResponseEntity.ok(l);
    }

    @GetMapping("/{leadId}")
    public ResponseEntity<?> detail(Authentication auth, @PathVariable Long leadId) {
        Lead lead = leadRepo.findById(leadId).orElse(null);
        if (lead == null) return ResponseEntity.status(404).body(Map.of("message", "Lead tidak ditemukan"));
        boolean canEdit = lead.getOwnerNik().equals(auth.getName());
        List<LeadActivity> activities = activityRepo.findByLeadIdOrderByCreatedAtAscLeadActivityIdAsc(leadId);
        List<LeadComment> comments = commentRepo.findByLeadIdOrderByCreatedAtDesc(leadId);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("lead", lead);
        res.put("canEdit", canEdit);
        res.put("activities", activities);
        res.put("comments", comments);
        return ResponseEntity.ok(res);
    }

    @PostMapping(value = "/{leadId}/follow-up", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> submitFollowUp(
            Authentication auth,
            @PathVariable Long leadId,
            @RequestParam String activityType,
            @RequestParam String activityResult,
            @RequestParam(required = false) String statusAfter,
            @RequestParam(required = false) String nextActionDate,
            @RequestParam(required = false) String remarks,
            @RequestParam(required = false) String visitLocation,
            @RequestParam(required = false) Double visitLat,
            @RequestParam(required = false) Double visitLng,
            @RequestParam(required = false) MultipartFile photo
    ) throws Exception {
        Lead lead = leadRepo.findById(leadId).orElse(null);
        if (lead == null) return ResponseEntity.status(404).body(Map.of("message", "Lead tidak ditemukan"));
        if (!lead.getOwnerNik().equals(auth.getName())) {
            return ResponseEntity.status(403).body(Map.of("message", "Mode Supervisor bersifat Read-Only."));
        }

        String savedPath = null;
        String savedName = null;
        if (photo != null && !photo.isEmpty()) {
            Path dir = Paths.get(uploadDir).toAbsolutePath().normalize();
            Files.createDirectories(dir);
            String ext = Optional.ofNullable(photo.getOriginalFilename())
                    .filter(f -> f.contains("."))
                    .map(f -> f.substring(f.lastIndexOf('.')))
                    .orElse(".jpg");
            String fileName = "visit_" + leadId + "_" + System.currentTimeMillis() + ext;
            Files.copy(photo.getInputStream(), dir.resolve(fileName), StandardCopyOption.REPLACE_EXISTING);
            savedPath = "/uploads/" + fileName;
            savedName = photo.getOriginalFilename();
        }

        boolean isClosingResult = activityResult != null && (
                activityResult.toLowerCase().contains("closing") ||
                activityResult.toLowerCase().contains("tidak berminat") ||
                activityResult.toLowerCase().contains("closed")
        );
        String finalStatus = isClosingResult
                ? "Closed"
                : ((statusAfter != null && !statusAfter.isBlank()) ? statusAfter : "Pending");
        LocalDate parsedNext = (!"Closed".equalsIgnoreCase(finalStatus) && nextActionDate != null && !nextActionDate.isBlank())
                ? LocalDate.parse(nextActionDate)
                : null;

        LeadActivity act = new LeadActivity();
        act.setLeadId(leadId);
        act.setActorNik(auth.getName());
        act.setActivityType(activityType);
        act.setActivityResult(activityResult);
        act.setStatusAfter(finalStatus);
        act.setNextActionDate(parsedNext);
        act.setRemarks(remarks);
        act.setVisitPhotoPath(savedPath);
        act.setVisitPhotoName(savedName);
        if (visitLocation != null && !visitLocation.isBlank()) {
            act.setVisitLocation(visitLocation.trim());
            lead.setLastVisitLocation(visitLocation.trim());
        }
        if (visitLat != null && visitLng != null) {
            act.setVisitLat(visitLat);
            act.setVisitLng(visitLng);
            lead.setLastVisitLat(visitLat);
            lead.setLastVisitLng(visitLng);
        }
        act.setCreatedAt(LocalDateTime.now());
        activityRepo.save(act);

        lead.setStatus(finalStatus);
        lead.setActionedToday(true);
        if (parsedNext != null) lead.setDueDate(parsedNext);
        lead.setLastActivitySummary(activityType + " — " + activityResult);
        leadRepo.save(lead);

        return ResponseEntity.ok(Map.of("message", "Follow up berhasil disimpan", "activity", act, "lead", lead));
    }

    @PostMapping("/{leadId}/comments")
    public ResponseEntity<?> addComment(Authentication auth, @PathVariable Long leadId, @RequestBody Map<String, String> body) {
        String text = body.getOrDefault("commentText", "").trim();
        if (text.isEmpty()) return ResponseEntity.badRequest().body(Map.of("message", "Komentar tidak boleh kosong."));
        User user = userRepo.findByNik(auth.getName()).orElseThrow();
        LeadComment c = new LeadComment();
        c.setLeadId(leadId);
        c.setAuthorNik(user.getNik());
        c.setAuthorName(user.getName());
        c.setAuthorRole("SPV".equals(user.getRole()) ? "BM_SPV" : "RM");
        c.setCommentText(text);
        c.setCreatedAt(LocalDateTime.now());
        return ResponseEntity.ok(commentRepo.save(c));
    }

    public static List<Lead> filterLeads(List<Lead> leads, String status, String ref, String client) {
        return leads.stream().filter(l -> {
            if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
                if ("ACTIVE".equalsIgnoreCase(status)) {
                    if ("Closed".equalsIgnoreCase(l.getStatus())) return false;
                } else if (!status.equalsIgnoreCase(l.getStatus())) {
                    return false;
                }
            }
            if (ref != null && !ref.isBlank() && !l.getReferenceNo().toLowerCase().contains(ref.toLowerCase())) {
                return false;
            }
            if (client != null && !client.isBlank() && !l.getClientName().toLowerCase().contains(client.toLowerCase())) {
                return false;
            }
            return true;
        }).collect(Collectors.toList());
    }
}

