# Track pertanyaan–jawaban

Revisi 21 Desember 2026. Keputusan dari percakapan, terpisah dari observasi live pada workspace review. Selesai berarti arah rancangan disetujui, bukan implementasi produksi.

| Pertanyaan | Jawaban terbaru | Status |
|---|---|---|
| Languages? | Dihapus; tidak menyimpan pilihan bahasa | Selesai |
| Organization unit types? | Dihapus; struktur memakai pohon unit | Selesai |
| Lokasi terpisah? | Tidak; address/region pada organization_units | Selesai |
| Role vs posisi? | Fungsi aplikasi vs kursi jabatan pada unit | Selesai |
| Positions dan organization positions? | Digabung ke positions dengan reports_to_position_id | Selesai |
| Supervisor saat promosi/mutasi? | Tutup/buka user_assignments; supervisor = pengisi aktif kursi atasan. Struktur berubah dengan mengubah induk kursi | Selesai |
| Position_id di users? | Tidak; user_assignments mendukung beberapa posisi dan maksimal satu utama aktif | Selesai |
| Monitoring pusat? | Cakupan unit dan seluruh turunan; beberapa pengguna dapat diberi root yang sama. Bukan approval seluruh pegawai | Selesai |
| Customers? | reference_no unik, name, customer_category_id; tanpa phone/email. Tidak memeriksa lagi bentuk reference_no | Selesai |
| Nasabah multisegmen? | customer_segments, satu segmen atribusi per lead | Selesai |
| Segment–product? | Tidak ada penghubung; segmentasi nasabah | Selesai |
| Currency? | currency_code bersama amount; tanpa master/settings/konversi | Selesai |
| Priority? | Dihapus | Selesai |
| Lead types? | Jenis/program: Own Lead, Birthday Call, Sales Trigger; dipertahankan | Selesai |
| Status dan snapshot? | status_classes OPEN/PENDING/CLOSED dan statuses keterangannya; tanpa flag/snapshot | Selesai |
| Aktivitas bersama? | activities + lead_activities; hasil berbeda per lead. Tidak membuat follow_ups | Selesai |
| Timestamp aktivitas? | occurred_at, created_at, updated_at eksplisit | Selesai |
| Media/geotag? | photo_keys[], latitude, longitude, location_address | Selesai |
| Lead events? | Histori non-follow-up; pipeline juga membaca hasil aktivitas | Selesai |
| Lead sales dan realisasi? | Tidak ada lead_sales/realized_amount/sold_at; satu amount dan hasil status | Selesai |
| Izin/cuti? | leave_types terpisah dari leave_statuses; attachment_keys[] | Selesai |
| Jenis/kategori/featured konten? | Bentuk konten, topik, penempatan tampilan | Selesai |
| Media file? | Key saja; metadata file di object storage. Konten/foto/lampiran menggunakan array, avatar satu key | Selesai |
| Target konten? | Fleksibel user/unit/posisi/role/lead/produk/segmen/jenis lead/kelas status. AND per rule, OR antar-rule | Selesai |
| Distribusi dan baca? | content_deliveries unik konten/user, satu is_read; false saat distribusi, true ketika detail berhasil dibuka | Selesai |
| Target pengguna? | targets berisi name/target_value/description/is_active; user_targets penghubung tanpa timestamp. Penghitungan di service | Selesai |
| Posisi atasan kosong? | Belum ada mekanisme pengganti; tidak ada eskalasi otomatis | Terbuka |
| Permohonan tertunda saat pejabat berganti? | Kursi approver dan pelaku keputusan tersedia; kebijakan penerus belum ditentukan | Terbuka |
| Rumus KPI, cutoff, expiry, status izin/cuti lain? | Perlu aturan lanjutan | Terbuka |

## Default rancangan

Satu kursi maksimal satu pengisi aktif; satu pengguna boleh beberapa penempatan, maksimal satu utama. Supervisor default dari posisi utama; konteks kerja dari penempatan terkait. Monitoring biasa menggabungkan turunan semua posisi aktif dan cakupan unit tambahan. Mutasi tidak otomatis memindahkan pemilik/unit lead.

Daftar penerima ditentukan saat distribusi. Redistribusi menambah penerima baru tanpa mereset is_read. Flag baca menandai pembukaan, bukan pemahaman. Lokasi teks bukan sumber otorisasi. Semua ini dokumentasi model, bukan fitur yang sudah dipasang.

Revisi target: tidak ada target_metrics atau target langsung pada user. Identitas pengguna tetap sales_account unik, tanpa NIK. Database nyata dibangun dari model ini; source backend/frontend belum diadaptasi.
