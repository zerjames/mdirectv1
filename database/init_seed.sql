BEGIN;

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

COMMIT;
