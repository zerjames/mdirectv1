package com.muamalat.mdirect.config;

import com.muamalat.mdirect.model.*;
import com.muamalat.mdirect.repository.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Component
public class DataSeeder implements CommandLineRunner {
    private final UserRepository userRepo;
    private final LeadRepository leadRepo;
    private final LeadActivityRepository activityRepo;
    private final LeadCommentRepository commentRepo;
    private final PasswordEncoder passwordEncoder;

    public DataSeeder(UserRepository userRepo, LeadRepository leadRepo,
                      LeadActivityRepository activityRepo, LeadCommentRepository commentRepo,
                      PasswordEncoder passwordEncoder) {
        this.userRepo = userRepo;
        this.leadRepo = leadRepo;
        this.activityRepo = activityRepo;
        this.commentRepo = commentRepo;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        if (userRepo.count() > 0) return;

        String defaultHash = passwordEncoder.encode("010101");

        User spv = createUser("007", "TEST BM A/B", "SrBM Tipe A-KP", "SPV", "MKT007", null, defaultHash, "WFO");
        User rm = createUser("008", "TEST RM", "RM Funding & Hajj-KP", "RM", "MKT008, MKT008B", "007", defaultHash, "WFO");
        createUser("009", "TEST CS / RM BARU", "Customer Service-KP", "RM", "MKT009", "007", defaultHash, "WFA");
        createUser("012", "RINA KUSUMA", "Relationship Manager", "RM", "MKT012", "007", defaultHash, "WFO");
        createUser("015", "HENDRA WIJAYA", "Sub Branch Manager", "RM", "MKT015", "007", defaultHash, "Leave");

        LocalDate today = LocalDate.now();

        // Lead 1: TULUS SANTOSO (Actioned today, has Visit + Location)
        Lead l1 = new Lead();
        l1.setReferenceNo("0004629448");
        l1.setClientName("TULUS SANTOSO");
        l1.setCustomerCategory("Individu");
        l1.setLeadsType("LEADS CILEM");
        l1.setSource("Campaign");
        l1.setSegment("LEADS HO");
        l1.setProduct("CONSUMER");
        l1.setAmount(new BigDecimal("15000000"));
        l1.setStatus("Pending");
        l1.setDueDate(today.plusDays(4));
        l1.setRemarks("Drop Leads Campaign HO — Potensi cross-sell pembiayaan konsumer karyawan.");
        l1.setOwnerNik(rm.getNik());
        l1.setActionedToday(true);
        l1.setLastVisitLocation("Jl. Prof. Dr. Satrio, Setiabudi, Jakarta Selatan");
        l1.setLastVisitLat(-6.2249675);
        l1.setLastVisitLng(106.8308203);
        l1.setLastActivitySummary("Visit — Nasabah Tertarik");
        l1.setCreatedAt(LocalDateTime.now().minusDays(4));
        l1 = leadRepo.save(l1);

        addActivity(l1.getLeadId(), rm.getNik(), "System", "Leads Created", "Open", null, "Leads Created (Campaign)", null, null, null, LocalDateTime.now().minusDays(4));
        addActivity(l1.getLeadId(), rm.getNik(), "Call", "Nasabah harus di Visit", "Pending", today.plusDays(2), "Nasabah minta dikunjungi ke kantor besok jam 10.00.", null, null, null, LocalDateTime.now().minusDays(1));
        addActivity(l1.getLeadId(), rm.getNik(), "Visit", "Nasabah Tertarik", "Pending", today.plusDays(4), "Sudah bertemu di kantor nasabah, lanjut proses berkas.", null, "visit_tulus_santoso.jpg", "Jl. Prof. Dr. Satrio, Setiabudi, Jakarta Selatan", LocalDateTime.now().minusHours(2));

        LeadComment c1 = new LeadComment();
        c1.setLeadId(l1.getLeadId());
        c1.setAuthorNik(spv.getNik());
        c1.setAuthorName(spv.getName());
        c1.setAuthorRole("BM_SPV");
        c1.setCommentText("Prioritaskan visit minggu ini, pastikan dokumen KTP & slip gaji lengkap.");
        c1.setCreatedAt(LocalDateTime.now().minusDays(1));
        commentRepo.save(c1);

        // Lead 2: BUDI IBRAHIM (Overdue, not actioned today)
        Lead l2 = new Lead();
        l2.setReferenceNo("0004666982");
        l2.setClientName("BUDI IBRAHIM");
        l2.setCustomerCategory("Individu");
        l2.setLeadsType("LEADS CILEM");
        l2.setSource("Sales Trigger");
        l2.setSegment("PAYROLL (PERUSAHAAN)");
        l2.setProduct("CONSUMER");
        l2.setAmount(new BigDecimal("350000000"));
        l2.setStatus("Open");
        l2.setDueDate(today.minusDays(2));
        l2.setRemarks("Sales Trigger KPR ETB Funding — Payroll Perusahaan.");
        l2.setOwnerNik(rm.getNik());
        l2.setActionedToday(false);
        l2.setLastActivitySummary("System — Leads Created");
        l2.setCreatedAt(LocalDateTime.now().minusDays(5));
        l2 = leadRepo.save(l2);
        addActivity(l2.getLeadId(), rm.getNik(), "System", "Leads Created", "Open", null, "Leads Created (Sales Trigger)", null, null, null, LocalDateTime.now().minusDays(5));

        // Lead 3: DR. AHMAD FAUZI (Own Lead, Actioned today, Visit + Location)
        Lead l3 = new Lead();
        l3.setReferenceNo("081299887766");
        l3.setClientName("DR. AHMAD FAUZI");
        l3.setCustomerCategory("Individu");
        l3.setLeadsType("Own Lead");
        l3.setSource("Own");
        l3.setSegment("PENDIDIKAN");
        l3.setProduct("FUNDING");
        l3.setAmount(new BigDecimal("50000000"));
        l3.setStatus("Pending");
        l3.setDueDate(today.plusDays(6));
        l3.setRemarks("RINDU HAJI; prospek nasabah baru sektor pendidikan.");
        l3.setOwnerNik(rm.getNik());
        l3.setActionedToday(true);
        l3.setLastVisitLocation("Jl. Kemang Raya No. 45, Jakarta Selatan");
        l3.setLastVisitLat(-6.2607);
        l3.setLastVisitLng(106.8135);
        l3.setLastActivitySummary("Visit — Prospek Positif");
        l3.setCreatedAt(LocalDateTime.now().minusDays(2));
        l3 = leadRepo.save(l3);
        addActivity(l3.getLeadId(), rm.getNik(), "System", "Leads Created", "Open", null, "Leads Created (Own)", null, null, null, LocalDateTime.now().minusDays(2));
        addActivity(l3.getLeadId(), rm.getNik(), "Visit", "Prospek Positif", "Pending", today.plusDays(6), "Diskusi produk tabungan haji & deposito.", null, "visit_ahmad_fauzi.jpg", "Jl. Kemang Raya No. 45, Jakarta Selatan", LocalDateTime.now().minusHours(3));

        // Lead 4: HUSNAINI (Open, not actioned today)
        Lead l4 = new Lead();
        l4.setReferenceNo("0000362921");
        l4.setClientName("HUSNAINI");
        l4.setCustomerCategory("Muamalat Prioritas");
        l4.setLeadsType("Own Lead");
        l4.setSource("Campaign");
        l4.setSegment("LEADS HO");
        l4.setProduct("BANCASSURANCE");
        l4.setAmount(new BigDecimal("25000000"));
        l4.setStatus("Open");
        l4.setDueDate(today.plusDays(3));
        l4.setRemarks("Cross-sell Bancassurance Muamalat Prioritas.");
        l4.setOwnerNik(rm.getNik());
        l4.setActionedToday(false);
        l4.setLastActivitySummary("System — Leads Created");
        l4.setCreatedAt(LocalDateTime.now().minusDays(3));
        l4 = leadRepo.save(l4);
        addActivity(l4.getLeadId(), rm.getNik(), "System", "Leads Created", "Open", null, "Leads Created (Campaign)", null, null, null, LocalDateTime.now().minusDays(3));

        // Sample leads for other downlines so Monitoring Team stats are realistic
        seedQuickLead("009", "0005112233", "SITI RAHMAWATI", "LEADS CILEM", "FUNDING", "45000000", "Pending", true, today.plusDays(2));
        seedQuickLead("012", "0005998877", "ANDI PRATAMA", "Own Lead", "CONSUMER", "120000000", "Pending", true, today.plusDays(5));
        seedQuickLead("015", "0006123456", "PT BERKAH JAYA", "LEADS CILEM", "FUNDING", "500000000", "Open", false, today.plusDays(1));
    }

    private User createUser(String nik, String name, String position, String role, String mktCodes, String uplineNik, String hash, String att) {
        User u = new User();
        u.setNik(nik);
        u.setName(name);
        u.setPosition(position);
        u.setRole(role);
        u.setMktCodes(mktCodes);
        u.setUplineNik(uplineNik);
        u.setPasswordHash(hash);
        u.setAttendanceToday(att);
        return userRepo.save(u);
    }

    private void addActivity(Long leadId, String nik, String type, String result, String statusAfter,
                             LocalDate nextDate, String remarks, String photoPath, String photoName, String loc, LocalDateTime createdAt) {
        LeadActivity a = new LeadActivity();
        a.setLeadId(leadId);
        a.setActorNik(nik);
        a.setActivityType(type);
        a.setActivityResult(result);
        a.setStatusAfter(statusAfter);
        a.setNextActionDate(nextDate);
        a.setRemarks(remarks);
        a.setVisitPhotoPath(photoPath);
        a.setVisitPhotoName(photoName);
        a.setVisitLocation(loc);
        a.setCreatedAt(createdAt);
        activityRepo.save(a);
    }

    private void seedQuickLead(String ownerNik, String ref, String client, String type, String prod, String amt, String status, boolean actioned, LocalDate due) {
        Lead l = new Lead();
        l.setOwnerNik(ownerNik);
        l.setReferenceNo(ref);
        l.setClientName(client);
        l.setCustomerCategory("Individu");
        l.setLeadsType(type);
        l.setSource("Campaign");
        l.setSegment("LEADS HO");
        l.setProduct(prod);
        l.setAmount(new BigDecimal(amt));
        l.setStatus(status);
        l.setActionedToday(actioned);
        l.setDueDate(due);
        l.setLastActivitySummary(actioned ? "Call — Nasabah Tertarik" : "System — Leads Created");
        l = leadRepo.save(l);
        addActivity(l.getLeadId(), ownerNik, "System", "Leads Created", "Open", null, "Leads Created", null, null, null, LocalDateTime.now().minusDays(2));
    }
}

