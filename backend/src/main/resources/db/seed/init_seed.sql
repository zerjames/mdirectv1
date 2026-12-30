BEGIN;

-- Grant ADMIN explicitly through user_roles; never elevate an existing account automatically.
INSERT INTO roles (code, name) VALUES ('ADMIN', 'Administrator') ON CONFLICT (code) DO NOTHING;
INSERT INTO lead_event_types (code, name) VALUES
    ('LEAD_UPDATED', 'Perubahan administratif lead'),
    ('ACTIVITY_CORRECTED', 'Koreksi aktivitas')
ON CONFLICT (code) DO NOTHING;

-- Initial master data only. Existing values and activation choices are preserved.
INSERT INTO status_classes (code, name) VALUES
    ('OPEN', 'Open'),
    ('PENDING', 'Pending'),
    ('CLOSED', 'Closed')
ON CONFLICT (code) DO NOTHING;

INSERT INTO statuses (code, name, status_class_id) VALUES
    ('OPEN', 'Open', (SELECT id FROM status_classes WHERE code = 'OPEN')),
    ('NO_ANSWER', 'Ditelepon tidak diangkat', (SELECT id FROM status_classes WHERE code = 'OPEN')),
    ('PENDING', 'Menunggu tindak lanjut', (SELECT id FROM status_classes WHERE code = 'PENDING')),
    ('CLOSED', 'Ditutup', (SELECT id FROM status_classes WHERE code = 'CLOSED'))
ON CONFLICT (code) DO NOTHING;

INSERT INTO lead_types (code, name) VALUES
    ('OWN_LEAD', 'Own Lead'),
    ('CAMPAIGN', 'Campaign')
ON CONFLICT (code) DO NOTHING;

INSERT INTO activity_types (code, name) VALUES
    ('CALL', 'Telepon'),
    ('VISIT', 'Kunjungan')
ON CONFLICT (code) DO NOTHING;

INSERT INTO lead_event_types (code, name) VALUES
    ('LEAD_CREATED', 'Lead dibuat'),
    ('LEAD_DISTRIBUTED', 'Lead didistribusikan'),
    ('LEAD_REASSIGNED', 'Lead dipindahkan'),
    ('LEAD_SYSTEM_CLOSED', 'Lead ditutup oleh sistem')
ON CONFLICT (code) DO NOTHING;

INSERT INTO work_modes (code, name) VALUES
    ('WFH', 'WFH'),
    ('WFO', 'WFO'),
    ('CUTI', 'Cuti')
ON CONFLICT (code) DO NOTHING;

INSERT INTO leave_statuses (code, name) VALUES
    ('PENDING', 'Pending'),
    ('APPROVED', 'Approved')
ON CONFLICT (code) DO NOTHING;

INSERT INTO content_types (code, name) VALUES
    ('NEWS', 'News'),
    ('LEARNING', 'Learning'),
    ('FLYER', 'Flyer')
ON CONFLICT (code) DO NOTHING;

-- Application codes, not official bank product identifiers.
INSERT INTO products (code, name) VALUES
    ('TAB_HIJRAH', 'Tabungan iB Hijrah'),
    ('TAB_HIJRAH_HAJI_USD', 'Tabungan iB Hijrah Haji (USD)'),
    ('TAB_HAJI_ANAK_HEBAT', 'Tabungan iB Hijrah Haji - Haji Anak Hebat'),
    ('TAB_HIJRAH_BISNIS', 'Tabungan iB Hijrah Bisnis'),
    ('TAB_HIJRAH_VALAS', 'Tabungan iB Hijrah Valas'),
    ('TAB_HIJRAH_HAJI', 'Tabungan iB Hijrah Haji'),
    ('TAB_PRIMA_BERHADIAH', 'Tabungan Prima Berhadiah (TPB)'),
    ('TAB_JAMAAH_HAJI', 'Rekening Tabungan Jamaah Haji'),
    ('TABUNGANKU', 'Tabunganku'),
    ('TAB_HIJRAH_RENCANA', 'Tabungan iB Hijrah Rencana'),
    ('TAB_HIJRAH_PRIMA', 'Tabungan iB Hijrah Prima'),
    ('TAB_SIMPEL', 'Tabungan iB SimPel'),
    ('TAB_HIJRAH_PAYROLL', 'Tabungan iB Hijrah Payroll'),
    ('DEP_HIJRAH', 'Deposito iB Hijrah'),
    ('DEP_ONLINE_HIJRAH', 'Deposito Online iB Hijrah Muamalat'),
    ('DEP_HIJRAH_WAKAF', 'Deposito iB Hijrah Wakaf'),
    ('CASH_WAKAF_LINKED_DEP', 'Cash Wakaf Linked Deposit'),
    ('GIRO_HIJRAH', 'Giro iB Hijrah'),
    ('GIRO_HIJRAH_ULTIMA', 'Giro iB Hijrah Ultima'),
    ('GIRO_HIJRAH_SAR', 'Giro iB Hijrah SAR'),
    ('PROHAJJ_SIGNATURE', 'Prohajj Signature'),
    ('KPR_HIJRAH', 'KPR iB Hijrah'),
    ('SOLUSI_EMAS_HIJRAH', 'Solusi Emas Hijrah'),
    ('PROHAJJ_PLUS', 'Prohajj Plus'),
    ('MULTIGUNA_HIJRAH', 'Multiguna iB Hijrah'),
    ('TAB_MUDHARABAH_CORP', 'Tabungan Muamalat Mudharabah Corporate iB'),
    ('GIRO_HIJRAH_CORP', 'Giro iB Hijrah Corporate'),
    ('GIRO_HIJRAH_ULTIMA_CORP', 'Giro iB Hijrah Ultima Corporate'),
    ('FIN_MODAL_KERJA', 'Pembiayaan iB Muamalat Modal Kerja'),
    ('FIN_ASSET_REFINANCE', 'Pembiayaan iB Muamalat Asset Refinance Syariah'),
    ('FIN_INVESTASI', 'Pembiayaan iB Muamalat Investasi'),
    ('FIN_SINDIKASI', 'IB Muamalat Pembiayaan Sindikasi'),
    ('FIN_REKENING_KORAN_SYARIAH', 'IB Muamalat Pembiayaan Rekening Koran Syariah'),
    ('AR_FINANCING', 'AR Financing'),
    ('BANK_GARANSI', 'Bank Garansi'),
    ('TRADE_EKSPOR', 'Trade Finance - Ekspor'),
    ('TRADE_IMPOR', 'Trade Finance - Impor'),
    ('SBLC', 'SBLC (Standby L/C)'),
    ('LETTER_OF_CREDIT', 'Letter of Credit'),
    ('SKBDN', 'SKBDN'),
    ('SUKUK', 'Sukuk'),
    ('CASH_WAQF_LINKED_SUKUK', 'Cash Waqf Linked Sukuk'),
    ('REKSA_DANA', 'Reksa Dana'),
    ('PENSIUN_HIJRAH', 'Pensiun Hijrah'),
    ('TAKAFUL_HIJRAH_CENDEKIA', 'Takaful Keluarga Hijrah Cendekia'),
    ('SUNLIFE_ARAFAH_USD', 'Sun Life Asuransi Salam Hijrah Arafah USD'),
    ('SUNLIFE_SAHAJA', 'Sun Life Asuransi Salam Hijrah Sejahtera (Sahaja)'),
    ('SUN_HEALTHCARE_SYARIAH', 'Sun Life – Sun Healthcare Solution Syariah'),
    ('SUNLIFE_AMANAH_PRO', 'Sunlife Asuransi Salam Hijrah Amanah Pro'),
    ('SUNLIFE_PROTEKSI', 'Sunlife Asuransi Salam Hijrah Proteksi')
ON CONFLICT (code) DO NOTHING;


-- Reference values required by the existing application endpoints.
INSERT INTO leave_statuses (code,name) VALUES
    ('REJECTED','Rejected')
ON CONFLICT (code) DO NOTHING;

INSERT INTO leave_types (code,name) VALUES
    ('ANNUAL_LEAVE','Cuti Tahunan'),
    ('SICK_LEAVE','Izin Sakit'),
    ('FAMILY_PERMIT','Izin Keperluan Keluarga'),
    ('TRAINING_DUTY','Dinas Luar / Training')
ON CONFLICT (code) DO NOTHING;

INSERT INTO customer_categories (code,name) VALUES
    ('INDIVIDU','Individu'),
    ('NON_INDIVIDU','Non Individu'),
    ('MUAMALAT_PRIORITAS','Muamalat Prioritas')
ON CONFLICT (code) DO NOTHING;

INSERT INTO segments (code,name) VALUES
    ('BPR_BPRS_LKS','BPR/BPRS/LKS'),
    ('PENDIDIKAN','PENDIDIKAN'),
    ('PIHK_TRAVEL','PIHK/TRAVEL'),
    ('PAYROLL','PAYROLL (PERUSAHAAN)'),
    ('KESEHATAN','KESEHATAN'),
    ('DEVELOPER','DEVELOPER'),
    ('PROPERTY_AGENT','PROPERTY AGENT'),
    ('SATKER','SATKER'),
    ('LEMBAGA_NEGARA','LEMBAGA NEGARA'),
    ('BUMN','BUMN'),
    ('ISLAMIC_ECOSYSTEM','ISLAMIC ECOSYSTEM'),
    ('LEADS_HO','LEADS HO'),
    ('OTHERS','OTHERS')
ON CONFLICT (code) DO NOTHING;

INSERT INTO activity_types (code,name) VALUES
    ('JOINT_VISIT','Joint Visit'),
    ('FOLLOW_UP_TELE','Follow Up TELE'),
    ('FOLLOW_UP_FLOW_RATE','Follow Up Flow Rate'),
    ('SERVICE_CALL','Service Call'),
    ('EVENT','Event'),
    ('TRAINING','Training'),
    ('PROSES_PKS','Proses PKS'),
    ('SERVICE_WALK_IN','Service Walk in Customer'),
    ('ENGAGEMENT_DEVELOPER','Engagement Developer'),
    ('RENCANA','Rencana'),
    ('AKAD_PEMBIAYAAN','Akad Pembiayaan'),
    ('DOCUMENT_PICK_UP','Document Pick Up'),
    ('MAKING_PROPOSAL','Making Proposal')
ON CONFLICT (code) DO NOTHING;

INSERT INTO statuses (code,name,status_class_id) VALUES
    ('NASABAH_SIBUK','Nasabah Sibuk',(SELECT id FROM status_classes WHERE code='OPEN')),
    ('RENCANA','RENCANA',(SELECT id FROM status_classes WHERE code='OPEN')),
    ('TELEPON_SIBUK','Telepon Sibuk',(SELECT id FROM status_classes WHERE code='OPEN')),
    ('TELEPON_TIDAK_DIANGKAT','Telepon tidak diangkat',(SELECT id FROM status_classes WHERE code='OPEN')),
    ('AKAD_PEMBIAYAAN','Akad Pembiayaan',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('BUAT_JANJI_VISIT','Buat Janji Visit',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('KBIH_CEK_PKS','KBIH/PIHK-Cek PKS Program aktif',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('KBIH_SURAT_PENAWARAN','KBIH/PIHK-Kirim Surat Penawaran Prog. Taktikal',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('KEBUTUHAN_TERIDENTIFIKASI','Kebutuhan nasabah teridentifikasi',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('HUBUNGI_LAGI_NANTI','Minta dihubungi lagi nanti',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('NASABAH_HARUS_VISIT','Nasabah Harus di Visit',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('PIKIR_PIKIR_DULU','Pikir-pikir dulu',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('DISKUSI_INTERNAL','Proses Diskusi Internal',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('PROSES_PEMBIAYAAN','Proses Pembiayaan',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('TANYA_KELUARGA','Tanya keluarga dulu',(SELECT id FROM status_classes WHERE code='PENDING')),
    ('AKAD_PKS','Akad PKS',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('BOOKING_PEMBIAYAAN','Booking Pembiayaan',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('CLOSING_PRODUK','Closing Produk',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('CLOSING_REFERAL','Closing Referal Product',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('CLOSING_MENUNGGU_APPROVAL','Closing tp menunggu approval',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('CIF_UNCLEAN_SELESAI','Follow Up CIF Unclean Selesai',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('KBIH_SUBMIT_FORM','KBIH/PIHK-Submit Form Keikutsertaan Prog.Taktikal',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('SUDAH_PUNYA_PRODUK','Nasabah sudah punya produk',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('TIDAK_ELIGIBLE','Nasabah tidak eligible leads',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('TIDAK_TERTARIK','Nasabah tidak Tertarik',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('NOMOR_INVALID','Nomor Invalid/tulalit',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('OUT_OF_COVERAGE','Out Of Coverage Area',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('PENDAFTARAN_PKS_BERHASIL','Pendaftaran PKS berhasil',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('PRESENTASI_PRODUK','Presentasi Produk',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('SALES_CLINIC_CABANG','Sales Clinic Cabang',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('SERVICE_GREETINGS_CALL','Service Call/ Greetings Call',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('TELEPON_SALAH_SAMBUNG','Telepon Salah Sambung',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('TIDAK_BISA_DIHUBUNGI_CLOSING','Tidak bisa dihubungi saat closing',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('TIDAK_TERTARIK_PRODUK_LAIN','Tidak tertarik - Ingin Produk lain saja',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('TIDAK_TERTARIK_PLAFON_KECIL','Tidak tertarik - Plafon Kecil',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('TIDAK_TERTARIK_SUDAH_PORSI','Tidak tertarik - Sudah Porsi',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('TIDAK_TERTARIK_TENOR_PENDEK','Tidak tertarik - Tenor Pendek',(SELECT id FROM status_classes WHERE code='CLOSED')),
    ('CLOSED_BY_SYSTEM','Closed By System',(SELECT id FROM status_classes WHERE code='CLOSED'))
ON CONFLICT (code) DO NOTHING;

COMMIT;
