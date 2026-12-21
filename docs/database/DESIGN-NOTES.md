# Aturan dan constraint rancangan

Lihat [kamus data](DATA-DICTIONARY.md) dan [track keputusan](DECISIONS.md). Constraint struktural diterapkan di database/constraints.sql; aturan alur layanan yang belum dibangun tetap dijelaskan sebagai pekerjaan service.

## Organisasi dan penempatan

- organization_units membentuk satu pohon aktif berakar kantor pusat; positions adalah rantai kursi atasan, terpisah dari role. FK saja tidak melarang siklus/multiple root: perlu validasi/trigger transaksional dan keunikan root aktif.
- user_assignments memakai interval [valid_from,valid_until), NULL tanpa akhir. Exclusion constraint/range mencegah overlap pengisi posisi yang sama, overlap pasangan user/posisi, dan overlap posisi utama pengguna. CHECK valid_until > valid_from. Perubahan penempatan atomik; perubahan graph diserialisasi agar tidak membentuk siklus bersamaan.
- Supervisor berasal dari pengisi aktif reports_to_position_id. Konteks kerja boleh berbeda untuk pengguna rangkap posisi. Default memakai posisi utama. Kursi kosong tidak otomatis dilompati; kebijakannya belum diputuskan.
- Monitoring biasa memakai turunan semua posisi aktif; monitoring tambahan memakai unit dari user_monitoring_scopes beserta turunannya. Beberapa pengguna pusat boleh memonitor root yang sama. Monitoring tidak memberikan approval. Mutasi tidak otomatis memindahkan leads.

## Nasabah, status, aktivitas dan pipeline

- customers.reference_no unique text NOT NULL; tanpa phone/email. FK komposit leads(customer_id,segment_id) ke customer_segments menjamin atribusi segmen milik nasabah. Referensi historis memakai ON DELETE RESTRICT; master dinonaktifkan.
- statuses menunjuk kelas OPEN/PENDING/CLOSED; NO_ANSWER contoh OPEN. Closed bukan selalu terjual. Definisi/kode hasil yang telah dipakai histori tidak dipindah makna; buat kode baru bila perlu. Tidak ada flag KPI/sold/snapshot.
- Amount numeric(20,2) dan currency_code char(3). Tidak menjumlah nominal lintas currency. Tidak menganggap semua amount sebagai penjualan. Produk/segmen atribusi pada lead terjual dipertahankan; rumus/aturan closing final masih perlu aturan bisnis.
- Satu activities mempunyai sekurangnya satu lead_activities pada akhir transaksi. PK (lead_id,activity_id) mencegah hasil duplikat untuk pasangan sama. Hasil/status/next action/remarks berbeda per lead. Histori pasangan tidak ditimpa. Penghubung ini tidak memiliki timestamp; waktu dari activities.
- Tulis kejadian, hasil pasangan dan status terkini dalam satu transaksi. Aktivitas bertanggal mundur tidak otomatis menimpa status terkini: urutan per lead memakai occurred_at, created_at, ID sebagai pemecah seri, termasuk event non-follow-up. ID bukan bukti urutan bisnis. Kebijakan edit aktivitas bersama belum ditetapkan.
- lead_events hanya create/distribusi/reassign/system close dan kejadian non-follow-up. Pipeline menggabungkan events dan lead_activities JOIN activities. Jangan menyalin follow-up sebagai event duplikat. Pembuatan lead bukan follow-up otomatis.

## Izin/cuti dan media

- Applicant assignment wajib milik applicant dan aktif saat submitted_at. Approver position adalah kursi atasan langsung penempatan tersebut saat submit. decided_by menyimpan pelaku keputusan. Monitoring pusat tidak berarti approval; aturan penerus pejabat/posisi kosong masih terbuka.
- CHECK end_date >= start_date; APPROVED membutuhkan decided_by/decided_at. attendance UNIQUE(user_id,business_date). CUTI harus menunjuk permohonan disetujui milik pengguna dalam tanggal berlaku; WFH/WFO tanpa leave_request_id. Validasi lintas tabel lewat transaksi/trigger.
- photo_keys/media_keys/attachment_keys default ARRAY[]::text[]; isinya key objek, bukan URL/binary. Avatar satu key opsional. Nama file, MIME, ukuran dan metadata berada di object storage. FK PostgreSQL tidak memverifikasi keberadaan objek bucket.
- Koordinat sama-sama NULL atau terisi; CHECK latitude -90..90, longitude -180..180. location_address terpisah, tidak mengasumsikan geocoding. Simpan metadata/timestamp database, bukan metadata file.

## Target dan distribusi konten

- Minimal satu filter rule terisi; include_descendants hanya bermakna dengan organization_unit_id. Kondisi terisi satu rule = AND; antar-rule = OR. Tanpa rule berarti tanpa penerima.
- Evaluasi pengguna aktif. Jika unit dan posisi sama-sama terisi, keduanya harus cocok pada satu penempatan aktif yang sama, bukan dua posisi rangkap berbeda. Target posisi adalah kursi spesifik, bukan nama jabatan.
- Seluruh filter lead/product/segment/type/status-class harus cocok dalam SATU lead milik kandidat assigned_to_user_id. segment_id adalah atribusi lead. Tidak boleh produk cocok pada lead A dan segmen cocok pada lead B. Semua dinilai pada keadaan saat distribusi.
- UNIQUE(content_item_id,user_id) pada content_deliveries; INSERT ... ON CONFLICT DO NOTHING saat redistribusi. Beberapa rule/posisi cocok tetap satu penerima dan is_read lama tidak direset.
- is_read default false, true saat detail berhasil dibuka oleh penerima. Tidak ada flag atau timestamp baca lain. Row menunjukkan masuk daftar distribusi, bukan bukti sudah tampil di perangkat atau dipahami. Perubahan rule/mutasi tidak otomatis menghapus distribusi historis; akses pengguna nonaktif tetap ditolak implementasi.

## Timestamp, key dan indeks

- Semua entitas: UUID PK, created_at/updated_at NOT NULL default waktu insert; update timestamp saat row berubah. Penghubung tanpa timestamp: user_roles, user_monitoring_scopes, customer_segments, lead_activities, user_targets. UNIQUE code master/unit/position, username, sales_account, reference_no, session_token_hash.
- Indeks penting: positions(reports_to_position_id), positions(organization_unit_id); user_assignments(user_id,valid_from,valid_until), (position_id,valid_from,valid_until); leads(created_by,created_at), (assigned_to_user_id,current_status_id), (organization_unit_id,current_status_id), (customer_id,segment_id); activities(performed_by,occurred_at); lead_activities(activity_id,lead_id); lead_events(lead_id,occurred_at); leave_requests(approver_position_id,status_id,submitted_at); content_target_rules(content_item_id); content_deliveries(user_id,is_read). Indeks PK/UNIQUE tidak diduplikasi.
- Query rekap/pipeline diuji melalui PostgreSQL lokal. Middleware, bucket, perhitungan target dan backend tidak diimplementasikan. Lihat database-validation.json untuk hasil pengujian aktual.

## Implementasi dan batas nyata

Schema dan constraint struktural aktif di PostgreSQL. Penulisan aktivitas/status terkini atomik, rumus laporan, distribusi lengkap berdasarkan aturan, otorisasi, dan perubahan is_read tetap tanggung jawab service. Tes rule memakai query representatif; bukan implementasi service distribusi. Kebijakan pejabat pengganti belum ditentukan. Target tidak memiliki metrik/periode; service menafsirkan name dan description.

## Target

targets menyimpan name, target_value, description dan is_active. user_targets hanya pasangan user_id/target_id, tanpa timestamp atau override angka per pengguna. Satu target dapat diberikan ke banyak pengguna, satu pengguna bisa mendapat beberapa target. is_active tidak menghapus assignment historis. Pengaitan dan pencapaian tidak dihitung dalam database.
