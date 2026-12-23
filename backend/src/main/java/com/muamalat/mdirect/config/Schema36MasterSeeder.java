package com.muamalat.mdirect.config;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Idempotent master lookup seeder for the 36-table PostgreSQL schema.
 * Adds official Bank Muamalat M|Direct reference values via ON CONFLICT DO NOTHING
 * without altering schema DDL or existing demo data.
 */
@Component
@Order(1)
public class Schema36MasterSeeder implements CommandLineRunner {
    private final JdbcTemplate jdbc;

    public Schema36MasterSeeder(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(String... args) {
        // Work modes (strictly WFO, WFH, CUTI — no WFA)
        seedCodeName("work_modes", List.of(
                new String[]{"WFO", "WFO"},
                new String[]{"WFH", "WFH"},
                new String[]{"CUTI", "Cuti"}
        ));
        jdbc.update("""
                UPDATE attendance
                SET work_mode_id = (SELECT id FROM work_modes WHERE code = 'WFH' LIMIT 1)
                WHERE work_mode_id IN (SELECT id FROM work_modes WHERE UPPER(code) = 'WFA')
                """);
        jdbc.update("DELETE FROM work_modes WHERE UPPER(code) = 'WFA'");

        // Leave statuses (extends minimal seed PENDING/APPROVED with REJECTED)
        seedCodeName("leave_statuses", List.of(
                new String[]{"PENDING", "Pending"},
                new String[]{"APPROVED", "Approved"},
                new String[]{"REJECTED", "Rejected"}
        ));

        // Leave types
        seedCodeName("leave_types", List.of(
                new String[]{"ANNUAL_LEAVE", "Cuti Tahunan"},
                new String[]{"SICK_LEAVE", "Izin Sakit"},
                new String[]{"FAMILY_PERMIT", "Izin Keperluan Keluarga"},
                new String[]{"TRAINING_DUTY", "Dinas Luar / Training"}
        ));

        // Customer categories (strictly 3 official categories: Individu, Muamalat Prioritas, Non Individu)
        seedCodeName("customer_categories", List.of(
                new String[]{"INDIVIDU", "Individu"},
                new String[]{"NON_INDIVIDU", "Non Individu"},
                new String[]{"MUAMALAT_PRIORITAS", "Muamalat Prioritas"}
        ));
        jdbc.update("""
                UPDATE customers
                SET customer_category_id = (SELECT id FROM customer_categories WHERE code = 'INDIVIDU' LIMIT 1)
                WHERE customer_category_id IN (
                    SELECT id FROM customer_categories
                    WHERE UPPER(code) = 'DEMO-INDIVIDUAL' OR LOWER(name) = 'demo individu'
                )
                """);
        jdbc.update("""
                UPDATE customers
                SET customer_category_id = (SELECT id FROM customer_categories WHERE code = 'MUAMALAT_PRIORITAS' LIMIT 1)
                WHERE customer_category_id IN (
                    SELECT id FROM customer_categories
                    WHERE UPPER(code) = 'DEMO-PRIORITY' OR LOWER(name) = 'demo prioritas'
                )
                """);
        jdbc.update("""
                DELETE FROM customer_categories
                WHERE UPPER(code) IN ('DEMO-INDIVIDUAL', 'DEMO-PRIORITY')
                   OR LOWER(name) IN ('demo individu', 'demo prioritas')
                """);

        // 13 Official M|Direct Segments
        seedCodeName("segments", List.of(
                new String[]{"BPR_BPRS_LKS", "BPR/BPRS/LKS"},
                new String[]{"PENDIDIKAN", "PENDIDIKAN"},
                new String[]{"PIHK_TRAVEL", "PIHK/TRAVEL"},
                new String[]{"PAYROLL", "PAYROLL (PERUSAHAAN)"},
                new String[]{"KESEHATAN", "KESEHATAN"},
                new String[]{"DEVELOPER", "DEVELOPER"},
                new String[]{"PROPERTY_AGENT", "PROPERTY AGENT"},
                new String[]{"SATKER", "SATKER"},
                new String[]{"LEMBAGA_NEGARA", "LEMBAGA NEGARA"},
                new String[]{"BUMN", "BUMN"},
                new String[]{"ISLAMIC_ECOSYSTEM", "ISLAMIC ECOSYSTEM"},
                new String[]{"LEADS_HO", "LEADS HO"},
                new String[]{"OTHERS", "OTHERS"}
        ));

        // 10 Official M|Direct Products
        seedCodeName("products", List.of(
                new String[]{"FUNDING", "FUNDING"},
                new String[]{"CONSUMER", "CONSUMER"},
                new String[]{"SME", "SME"},
                new String[]{"PORSI_HAJI", "PORSI HAJI"},
                new String[]{"MUAMALAT_PRIORITAS", "MUAMALAT PRIORITAS"},
                new String[]{"BANCASSURANCE", "BANCASSURANCE"},
                new String[]{"WEALTH", "WEALTH"},
                new String[]{"CMS", "CMS"},
                new String[]{"E_CHANNEL", "E-CHANNEL"},
                new String[]{"OTHERS", "OTHERS"}
        ));

        // Lead types & sources
        seedCodeName("lead_types", List.of(
                new String[]{"OWN_LEAD", "Own Lead"},
                new String[]{"LEADS_CILEM", "LEADS CILEM"},
                new String[]{"BIRTHDAY_CALL", "Birthday Call"},
                new String[]{"SALES_TRIGGER", "Sales Trigger"},
                new String[]{"CAMPAIGN_HO", "Campaign HO"}
        ));

        seedCodeName("lead_sources", List.of(
                new String[]{"OWN", "Own"},
                new String[]{"CAMPAIGN", "Campaign"},
                new String[]{"SALES_TRIGGER", "Sales Trigger"},
                new String[]{"HQ", "Kantor Pusat"}
        ));

        // 15 Official M|Direct Activity Types
        seedCodeName("activity_types", List.of(
                new String[]{"VISIT", "Visit"},
                new String[]{"JOINT_VISIT", "Joint Visit"},
                new String[]{"CALL", "Call"},
                new String[]{"FOLLOW_UP_TELE", "Follow Up TELE"},
                new String[]{"FOLLOW_UP_FLOW_RATE", "Follow Up Flow Rate"},
                new String[]{"SERVICE_CALL", "Service Call"},
                new String[]{"EVENT", "Event"},
                new String[]{"TRAINING", "Training"},
                new String[]{"PROSES_PKS", "Proses PKS"},
                new String[]{"SERVICE_WALK_IN", "Service Walk in Customer"},
                new String[]{"ENGAGEMENT_DEVELOPER", "Engagement Developer"},
                new String[]{"RENCANA", "Rencana"},
                new String[]{"AKAD_PEMBIAYAAN", "Akad Pembiayaan"},
                new String[]{"DOCUMENT_PICK_UP", "Document Pick Up"},
                new String[]{"MAKING_PROPOSAL", "Making Proposal"}
        ));

        // Lead event types (non-follow-up lifecycle events)
        seedCodeName("lead_event_types", List.of(
                new String[]{"LEAD_CREATED", "Lead Dibuat"},
                new String[]{"LEAD_DISTRIBUTED", "Lead Didistribusikan"},
                new String[]{"LEAD_REASSIGNED", "Pemilik Dialihkan"},
                new String[]{"LEAD_SYSTEM_CLOSED", "Closed By System"}
        ));

        // Official M|Direct activity result statuses linked to OPEN / PENDING / CLOSED
        seedStatuses(List.of(
                new String[]{"NASABAH_SIBUK", "Nasabah Sibuk", "OPEN"},
                new String[]{"RENCANA", "RENCANA", "OPEN"},
                new String[]{"TELEPON_SIBUK", "Telepon Sibuk", "OPEN"},
                new String[]{"TELEPON_TIDAK_DIANGKAT", "Telepon tidak diangkat", "OPEN"},
                new String[]{"AKAD_PEMBIAYAAN", "Akad Pembiayaan", "PENDING"},
                new String[]{"BUAT_JANJI_VISIT", "Buat Janji Visit", "PENDING"},
                new String[]{"KBIH_CEK_PKS", "KBIH/PIHK-Cek PKS Program aktif", "PENDING"},
                new String[]{"KBIH_SURAT_PENAWARAN", "KBIH/PIHK-Kirim Surat Penawaran Prog. Taktikal", "PENDING"},
                new String[]{"KEBUTUHAN_TERIDENTIFIKASI", "Kebutuhan nasabah teridentifikasi", "PENDING"},
                new String[]{"HUBUNGI_LAGI_NANTI", "Minta dihubungi lagi nanti", "PENDING"},
                new String[]{"NASABAH_HARUS_VISIT", "Nasabah Harus di Visit", "PENDING"},
                new String[]{"PIKIR_PIKIR_DULU", "Pikir-pikir dulu", "PENDING"},
                new String[]{"DISKUSI_INTERNAL", "Proses Diskusi Internal", "PENDING"},
                new String[]{"PROSES_PEMBIAYAAN", "Proses Pembiayaan", "PENDING"},
                new String[]{"TANYA_KELUARGA", "Tanya keluarga dulu", "PENDING"},
                new String[]{"AKAD_PKS", "Akad PKS", "CLOSED"},
                new String[]{"BOOKING_PEMBIAYAAN", "Booking Pembiayaan", "CLOSED"},
                new String[]{"CLOSING_PRODUK", "Closing Produk", "CLOSED"},
                new String[]{"CLOSING_REFERAL", "Closing Referal Product", "CLOSED"},
                new String[]{"CLOSING_MENUNGGU_APPROVAL", "Closing tp menunggu approval", "CLOSED"},
                new String[]{"CIF_UNCLEAN_SELESAI", "Follow Up CIF Unclean Selesai", "CLOSED"},
                new String[]{"KBIH_SUBMIT_FORM", "KBIH/PIHK-Submit Form Keikutsertaan Prog.Taktikal", "CLOSED"},
                new String[]{"SUDAH_PUNYA_PRODUK", "Nasabah sudah punya produk", "CLOSED"},
                new String[]{"TIDAK_ELIGIBLE", "Nasabah tidak eligible leads", "CLOSED"},
                new String[]{"TIDAK_TERTARIK", "Nasabah tidak Tertarik", "CLOSED"},
                new String[]{"NOMOR_INVALID", "Nomor Invalid/tulalit", "CLOSED"},
                new String[]{"OUT_OF_COVERAGE", "Out Of Coverage Area", "CLOSED"},
                new String[]{"PENDAFTARAN_PKS_BERHASIL", "Pendaftaran PKS berhasil", "CLOSED"},
                new String[]{"PRESENTASI_PRODUK", "Presentasi Produk", "CLOSED"},
                new String[]{"SALES_CLINIC_CABANG", "Sales Clinic Cabang", "CLOSED"},
                new String[]{"SERVICE_GREETINGS_CALL", "Service Call/ Greetings Call", "CLOSED"},
                new String[]{"TELEPON_SALAH_SAMBUNG", "Telepon Salah Sambung", "CLOSED"},
                new String[]{"TIDAK_BISA_DIHUBUNGI_CLOSING", "Tidak bisa dihubungi saat closing", "CLOSED"},
                new String[]{"TIDAK_TERTARIK_PRODUK_LAIN", "Tidak tertarik - Ingin Produk lain saja", "CLOSED"},
                new String[]{"TIDAK_TERTARIK_PLAFON_KECIL", "Tidak tertarik - Plafon Kecil", "CLOSED"},
                new String[]{"TIDAK_TERTARIK_SUDAH_PORSI", "Tidak tertarik - Sudah Porsi", "CLOSED"},
                new String[]{"TIDAK_TERTARIK_TENOR_PENDEK", "Tidak tertarik - Tenor Pendek", "CLOSED"},
                new String[]{"CLOSED_BY_SYSTEM", "Closed By System", "CLOSED"}
        ));
    }

    private void seedCodeName(String table, List<String[]> rows) {
        String sql = "INSERT INTO " + table + " (code, name) VALUES (?, ?) ON CONFLICT (code) DO NOTHING";
        for (String[] row : rows) {
            jdbc.update(sql, row[0], row[1]);
        }
    }

    private void seedStatuses(List<String[]> rows) {
        String sql = """
                INSERT INTO statuses (code, name, status_class_id)
                SELECT ?, ?, id FROM status_classes WHERE code = ?
                ON CONFLICT (code) DO NOTHING
                """;
        for (String[] row : rows) {
            jdbc.update(sql, row[0], row[1], row[2]);
        }
    }
}
