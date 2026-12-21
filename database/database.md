# Database M-Direct

Dokumentasi skema PostgreSQL lokal M-Direct, terdiri dari **36 tabel**. Acuan struktur adalah [model.json](model.json); [schema.sql](schema.sql) dan diagram dihasilkan dari model tersebut. Backend/frontend lama belum diadaptasi ke skema ini.

## Struktur dan relasi utama

| Domain | Tabel | Hubungan utama |
|---|---|---|
| Organisasi dan jabatan | `organization_units`, `positions`, `user_assignments` | Unit membentuk pohon; posisi mempunyai kursi atasan. Penempatan menghubungkan pengguna dan posisi dengan periode berlaku. |
| Pengguna dan akses monitoring | `users`, `roles`, `user_roles`, `user_monitoring_scopes`, `logins` | Pengguna dapat memiliki beberapa role, penempatan, dan cakupan unit monitoring. Sesi menyimpan hash token. |
| Master nasabah dan leads | `customer_categories`, `segments`, `products`, `lead_types`, `lead_sources` | Master dipakai sebagai referensi nasabah dan lead. |
| Nasabah dan leads | `customers`, `customer_segments`, `leads` | Satu nasabah dapat memiliki beberapa segmen dan lead. Setiap lead mempunyai satu segmen atribusi yang terdaftar pada nasabah. |
| Status dan aktivitas | `status_classes`, `statuses`, `activity_types`, `activities`, `lead_activities` | Kelas status Open/Pending/Closed memiliki rincian status. Satu aktivitas dapat terkait beberapa lead dengan hasil berbeda per lead. |
| Histori dan komentar | `lead_event_types`, `lead_events`, `lead_comments` | Event mencatat kejadian non-follow-up; komentar melekat pada lead. Pipeline menggabungkan event dan hasil aktivitas. |
| Kehadiran dan izin/cuti | `work_modes`, `leave_types`, `leave_statuses`, `leave_requests`, `attendance` | Jenis izin terpisah dari status keputusan. Kehadiran unik per pengguna/tanggal; mode Cuti terkait permohonan yang disetujui. |
| Konten dan distribusi | `content_types`, `content_categories`, `content_items`, `content_target_rules`, `content_deliveries` | Konten memiliki aturan penerima dan satu distribusi per pasangan konten/pengguna dengan flag `is_read`. |
| Target pengguna | `targets`, `user_targets` | Master target dapat dikaitkan ke banyak pengguna; satu pengguna dapat memiliki beberapa target. Penghitungan pencapaian dilakukan di service. |

Lihat [ringkasan seluruh field](../docs/database/TABLE-SUMMARY.md), [kamus data](../docs/database/DATA-DICTIONARY.md), dan [ERD lengkap](../docs/database/00-complete.svg) untuk detail kolom dan foreign key.

## Monitoring pusat dan supervisor

- Monitoring supervisor mengikuti turunan semua posisi aktif pengguna melalui `positions.reports_to_position_id` dan `user_assignments`.
- Monitoring tambahan menggunakan `user_monitoring_scopes`: setiap baris menghubungkan pengguna dengan satu unit organisasi beserta turunannya. Beberapa pengguna pusat dapat diberi cakupan root yang sama.
- Role, kursi jabatan, dan cakupan monitoring mempunyai fungsi berbeda. Hak monitoring tidak otomatis memberikan hak mengubah data atau menyetujui cuti.
- Permohonan cuti menyimpan penempatan pemohon dan kursi atasan langsung saat pengajuan. `decided_by` menyimpan pelaku keputusan. Kebijakan kursi kosong dan pergantian pejabat saat permohonan tertunda masih terbuka.

## Object storage key

File disimpan di object storage; database menyimpan key untuk mengaksesnya. Skema saat ini memakai:

| Kolom | Tipe | Isi |
|---|---|---|
| `users.avatar_object_key` | `text`, opsional | Satu key avatar |
| `activities.photo_keys` | `text[]` | Daftar key foto aktivitas |
| `leave_requests.attachment_keys` | `text[]` | Daftar key lampiran izin/cuti |
| `content_items.media_keys` | `text[]` | Daftar key media konten |

Array media memiliki default `ARRAY[]::text[]`. Simpan key stabil seperti `activities/<activity-id>/foto-01.jpg`; presigned URL dibuat saat diperlukan dan tidak disimpan sebagai key. Metadata file seperti nama, MIME, dan ukuran dikelola di object storage sesuai keputusan model saat ini. Bucket ditentukan oleh konfigurasi layanan; bucket dan layanan upload belum dibuat dalam setup database ini.

Array sesuai untuk kebutuhan saat ini yang hanya menyimpan daftar key. **Tabel file terpisah adalah opsi pengembangan** jika dibutuhkan metadata di database, status upload, histori, atau relasi/identitas per file. Pembahasan opsi tersebut belum mengubah model, SQL, atau keputusan penyimpanan array yang tercatat.

Foreign key PostgreSQL tidak memverifikasi keberadaan objek di bucket. Validasi upload, akses file, dan konsistensi penghapusan key/objek perlu ditangani service. Menghapus baris atau key di PostgreSQL tidak otomatis menghapus file di object storage.

## Aturan penting

- Entitas memakai UUID dan `created_at`/`updated_at`. Tabel penghubung `user_roles`, `user_monitoring_scopes`, `customer_segments`, `lead_activities`, dan `user_targets` memakai composite key tanpa timestamp.
- Penempatan memakai interval `[valid_from, valid_until)`; akhir kosong berarti belum berakhir. Satu posisi maksimal satu pengisi aktif dan satu pengguna maksimal satu posisi utama aktif.
- `lead_activities` menyimpan status, next action, dan remarks untuk setiap pasangan lead/aktivitas. Satu aktivitas wajib mempunyai setidaknya satu pasangan pada akhir transaksi.
- Penulisan aktivitas, hasil per lead, dan status terkini harus atomik di service. Aktivitas bertanggal mundur tidak otomatis menggantikan status terkini.
- `amount` memakai `numeric(20,2)` bersama `currency_code`. Nominal berbeda mata uang tidak dijumlahkan langsung. Closed tidak selalu berarti terjual.
- Dalam satu aturan distribusi konten, filter digabung dengan AND; antaraturan menggunakan OR. Redistribusi tidak mereset `is_read` penerima lama.
- Target menyimpan nama, angka, keterangan, dan status aktif. Tidak ada periode, rumus pencapaian, atau override angka per pengguna dalam skema saat ini.

Rincian constraint dan batas tanggung jawab service ada di [DESIGN-NOTES.md](../docs/database/DESIGN-NOTES.md). Keputusan dan pertanyaan terbuka ada di [DECISIONS.md](../docs/database/DECISIONS.md).

## File database

| File | Fungsi |
|---|---|
| [model.json](model.json) | Acuan struktur tabel dan relasi |
| [generate.py](generate.py) | Menghasilkan SQL dan sumber diagram dari model |
| [schema.sql](schema.sql) | Pembentukan tabel dan relasi |
| [constraints.sql](constraints.sql) | Constraint, trigger, dan aturan struktural tambahan |
| [seed.sql](seed.sql) | Master awal |
| [bootstrap.sql](bootstrap.sql) | Bootstrap database dalam satu transaksi |
| [tests.sql](tests.sql) dan [verify.py](verify.py) | Pemeriksaan skema dan aturan menggunakan data sintetis |
| [seed_demo.py](seed_demo.py) dan [seed_demo.sql](seed_demo.sql) | Seeder opsional data demo sintetis |
| [verify_demo.py](verify_demo.py) | Pemeriksaan data demo |
| [daily-summary.sql](daily-summary.sql) dan [lead-pipeline.sql](lead-pipeline.sql) | Query rekap harian dan pipeline |

## Menjalankan dan memeriksa

Jalankan perintah dari root repo `mdirectv1`. Ikuti [setup lokal di README](../README.md#jalankan-lokal) untuk konfigurasi `.env` dan koneksi.

```powershell
docker compose up -d --wait db
docker compose ps
python database/verify.py
```

Jika mengubah model, jalankan alur regenerasi berikut sebelum verifier:

```powershell
python database/generate.py
node database/render.cjs
python database/verify.py
```

Dependensi renderer dan instruksi instalasinya ada di [dokumentasi diagram](../docs/database/README.md#regenerasi-diagram). Regenerasi menghasilkan file; tidak menerapkan perubahan DDL ke database yang sudah terisi. Bootstrap SQL hanya berjalan pada volume baru/kosong. Restart mempertahankan data dan tidak menerapkan perubahan skema. Jangan memakai `docker compose down -v` untuk restart biasa.

Hasil pengujian yang sudah tercatat tersedia di [database-validation.json](../docs/database/database-validation.json) dan [demo-validation.json](../docs/database/demo-validation.json). Hasil tersebut tidak membuktikan integrasi backend/frontend atau object storage.
