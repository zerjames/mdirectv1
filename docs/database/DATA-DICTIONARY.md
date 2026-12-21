# Kamus data — 36 tabel PostgreSQL

Model acuan: database/model.json. Timestamp entitas NOT NULL; penghubung tanpa timestamp. UUID default gen_random_uuid(); array media default kosong. Angka nominal numeric(20,2). Constraint lintas kolom/temporal ada di database/constraints.sql.

## `organization_units`

Satu pohon organisasi dengan kantor pusat sebagai root. Address dan region langsung di unit; region adalah keterangan wilayah, bukan sumber rantai supervisor. Beberapa pengguna pusat dapat memonitor root yang sama. Larang siklus dan lebih dari satu root aktif melalui constraint/trigger.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `parent_unit_id` | `uuid` | FK | Ya | organization_units.id |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `address` | `text` | — | Ya | — |
| `region` | `varchar(200)` | — | Ya | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `positions`

Satu baris adalah kursi jabatan pada unit, misalnya KC-BDG. Nama boleh sama antarunit. Supervisor diperoleh dari pengisi aktif kursi atasannya; role aplikasi tidak menentukan atasan. Larang siklus posisi.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `organization_unit_id` | `uuid` | FK | Tidak | organization_units.id |
| `reports_to_position_id` | `uuid` | FK | Ya | positions.id |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `roles`

Fungsi aplikasi; berbeda dari kursi jabatan. Pengguna dapat memiliki beberapa role. Modul permission tidak dimasukkan dalam revisi ini.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `users`

Tidak ada position_id atau supervisor_user_id di users. Jabatan dan unit diperoleh dari penempatan aktif; jangan menyimpan sumber penempatan kedua yang dapat berbeda. Tidak menyimpan token/password mentah.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `username` | `varchar(120)` | UK | Tidak | — |
| `sales_account` | `varchar(100)` | UK | Tidak | — |
| `full_name` | `varchar(200)` | — | Tidak | — |
| `password_hash` | `text` | — | Tidak | — |
| `avatar_object_key` | `text` | — | Ya | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `user_assignments`

Histori penempatan sebagai entitas bisnis. Interval [valid_from,valid_until); NULL berarti belum berakhir. Boleh beberapa penempatan aktif pada kursi berbeda; maksimal satu utama pada suatu waktu. Satu kursi maksimal satu pengisi aktif; tidak boleh overlap pasangan user/posisi. Promosi/mutasi menutup interval lama dan membuka yang baru.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `user_id` | `uuid` | FK | Tidak | users.id |
| `position_id` | `uuid` | FK | Tidak | positions.id |
| `is_primary` | `boolean` | — | Tidak | — |
| `valid_from` | `timestamptz` | — | Tidak | — |
| `valid_until` | `timestamptz` | — | Ya | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `user_roles`

PK pasangan; tanpa timestamp.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `user_id` | `uuid` | PK,FK | Tidak | users.id |
| `role_id` | `uuid` | PK,FK | Tidak | roles.id |

## `user_monitoring_scopes`

PK pasangan; hak monitoring unit beserta seluruh turunannya. Tidak memberikan hak approval. Monitoring biasa juga dapat diturunkan dari seluruh posisi aktif pengguna.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `user_id` | `uuid` | PK,FK | Tidak | users.id |
| `organization_unit_id` | `uuid` | PK,FK | Tidak | organization_units.id |

## `logins`

Satu baris per sesi berhasil. expires_at > logged_in_at. Token disimpan hash, bukan token/cookie mentah.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `user_id` | `uuid` | FK | Tidak | users.id |
| `session_token_hash` | `text` | UK | Tidak | — |
| `logged_in_at` | `timestamptz` | — | Tidak | — |
| `expires_at` | `timestamptz` | — | Tidak | — |
| `last_seen_at` | `timestamptz` | — | Tidak | — |
| `logged_out_at` | `timestamptz` | — | Ya | — |
| `revoked_at` | `timestamptz` | — | Ya | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `customer_categories`



| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `segments`



| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `description` | `text` | — | Ya | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `products`



| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `lead_types`

Jenis/program lead, misalnya Own Lead, Birthday Call, atau Sales Trigger; bukan produk atau status.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `lead_sources`



| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `status_classes`

Kode awal OPEN/PENDING/CLOSED. Closed tidak selalu berarti terjual.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `activity_types`



| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `lead_event_types`



| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `customers`

Reference No wajib unik per nasabah, disimpan sebagai teks dan menjadi identitas bisnis yang disepakati. Tidak menyimpan phone/email. Satu nasabah dapat mempunyai banyak leads; reference_no tidak diduplikasi ke leads.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `reference_no` | `varchar(100)` | UK | Tidak | — |
| `name` | `varchar(250)` | — | Tidak | — |
| `customer_category_id` | `uuid` | FK | Tidak | customer_categories.id |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `customer_segments`

PK pasangan tanpa timestamp. Nasabah boleh multisegmen; keanggotaan yang telah dirujuk lead tidak dihapus. Satu lead memilih satu segmen atribusi.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `customer_id` | `uuid` | PK,FK | Tidak | customers.id |
| `segment_id` | `uuid` | PK,FK | Tidak | segments.id |

## `statuses`

Keterangan status terstruktur, misalnya NO_ANSWER / Ditelepon tidak diangkat, masuk kelas OPEN. Kode/kelas yang telah dipakai histori tidak diubah maknanya; buat kode baru bila definisi berubah. Tidak ada flag snapshot.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `status_class_id` | `uuid` | FK | Tidak | status_classes.id |
| `description` | `text` | — | Ya | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `leads`

Composite FK (customer_id,segment_id) ke customer_segments. Satu segmen atribusi per lead, bukan pembatasan produk per segmen. Unit pemilik tidak berubah otomatis saat pegawai dimutasi. Satu amount/currency_code; tanpa realized_amount/sold_at. Hasil status membedakan Closed terjual dan Closed tanpa penjualan. Segment/product lead yang telah terjual dipertahankan untuk atribusi.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `customer_id` | `uuid` | FK | Tidak | customers.id |
| `segment_id` | `uuid` | FK | Tidak | segments.id |
| `product_id` | `uuid` | FK | Tidak | products.id |
| `organization_unit_id` | `uuid` | FK | Tidak | organization_units.id |
| `lead_type_id` | `uuid` | FK | Tidak | lead_types.id |
| `source_id` | `uuid` | FK | Tidak | lead_sources.id |
| `created_by` | `uuid` | FK | Ya | users.id |
| `assigned_to_user_id` | `uuid` | FK | Tidak | users.id |
| `current_status_id` | `uuid` | FK | Tidak | statuses.id |
| `amount` | `numeric(20,2)` | — | Tidak | — |
| `currency_code` | `char(3)` | — | Tidak | — |
| `expired_date` | `date` | — | Ya | — |
| `due_date` | `date` | — | Ya | — |
| `closed_at` | `timestamptz` | — | Ya | — |
| `remarks` | `text` | — | Ya | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `activities`

Satu kejadian aktual dapat membahas banyak leads. occurred_at = waktu dilakukan; created_at = waktu input; updated_at = perubahan terakhir. photo_keys default array kosong, hanya key objek. Koordinat berpasangan dan dalam rentang; alamat dapat diketik/diberikan terpisah tanpa mengasumsikan layanan geocoding.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `activity_type_id` | `uuid` | FK | Tidak | activity_types.id |
| `performed_by` | `uuid` | FK | Tidak | users.id |
| `occurred_at` | `timestamptz` | — | Tidak | — |
| `description` | `text` | — | Ya | — |
| `photo_keys` | `text[]` | — | Tidak | — |
| `latitude` | `numeric(9,6)` | — | Ya | — |
| `longitude` | `numeric(10,6)` | — | Ya | — |
| `location_address` | `text` | — | Ya | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `lead_activities`

PK (lead_id,activity_id), tanpa timestamp sesuai kesepakatan. Hasil/jadwal/remarks dapat berbeda per lead pada aktivitas sama. Waktu mengikuti activities. Histori hasil tidak ditimpa; koreksi dilakukan melalui aktivitas baru. Aktivitas terkait sekurangnya satu lead saat transaksi selesai.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `lead_id` | `uuid` | PK,FK | Tidak | leads.id |
| `activity_id` | `uuid` | PK,FK | Tidak | activities.id |
| `status_id` | `uuid` | FK | Tidak | statuses.id |
| `next_action_date` | `date` | — | Ya | — |
| `remarks` | `text` | — | Ya | — |

## `lead_events`

Histori non-follow-up: pembuatan, distribusi, perpindahan pemilik, penutupan sistem. actor NULL untuk sistem. Jangan menyalin follow-up sebagai event yang sama. Pipeline menggabungkan event dan lead_activities JOIN activities.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `lead_id` | `uuid` | FK | Tidak | leads.id |
| `event_type_id` | `uuid` | FK | Tidak | lead_event_types.id |
| `actor_user_id` | `uuid` | FK | Ya | users.id |
| `previous_status_id` | `uuid` | FK | Ya | statuses.id |
| `new_status_id` | `uuid` | FK | Ya | statuses.id |
| `previous_owner_id` | `uuid` | FK | Ya | users.id |
| `new_owner_id` | `uuid` | FK | Ya | users.id |
| `occurred_at` | `timestamptz` | — | Tidak | — |
| `remarks` | `text` | — | Ya | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `lead_comments`

Komentar per lead; aturan edit/hapus aplikasi lama belum diverifikasi.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `lead_id` | `uuid` | FK | Tidak | leads.id |
| `author_user_id` | `uuid` | FK | Tidak | users.id |
| `body` | `text` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `work_modes`

Mode: WFH/WFO/CUTI.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `leave_types`



| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `leave_statuses`

Leave status yang terbukti: PENDING/APPROVED; status lain belum dikonfirmasi.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `leave_requests`

Mencakup izin dan cuti. Applicant assignment harus milik applicant dan berlaku saat submit; approver_position adalah kursi atasan langsung penempatan itu saat submit. end_date >= start_date. attachment_keys default array kosong, hanya key. decided_by menyimpan pelaku keputusan. Monitoring pusat tidak berarti approval. Kebijakan permohonan tertunda saat pejabat berganti/posisi kosong belum ditentukan; tidak dibuat fallback otomatis.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `applicant_user_id` | `uuid` | FK | Tidak | users.id |
| `applicant_assignment_id` | `uuid` | FK | Tidak | user_assignments.id |
| `approver_position_id` | `uuid` | FK | Tidak | positions.id |
| `leave_type_id` | `uuid` | FK | Tidak | leave_types.id |
| `status_id` | `uuid` | FK | Tidak | leave_statuses.id |
| `start_date` | `date` | — | Tidak | — |
| `end_date` | `date` | — | Tidak | — |
| `reason` | `text` | — | Tidak | — |
| `attachment_keys` | `text[]` | — | Tidak | — |
| `submitted_at` | `timestamptz` | — | Tidak | — |
| `decided_by` | `uuid` | FK | Ya | users.id |
| `decided_at` | `timestamptz` | — | Ya | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `attendance`

UNIQUE(user_id, business_date). CUTI mensyaratkan leave_request disetujui milik pengguna dan tanggal dalam rentang. WFH/WFO tidak menunjuk leave. Validasi lintas tabel oleh layanan/trigger; tidak dapat dijamin CHECK lokal saja.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `user_id` | `uuid` | FK | Tidak | users.id |
| `business_date` | `date` | — | Tidak | — |
| `work_mode_id` | `uuid` | FK | Tidak | work_modes.id |
| `leave_request_id` | `uuid` | FK | Ya | leave_requests.id |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `content_types`

Jenis NEWS/LEARNING/FLYER.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `content_categories`

Kategori konten terpisah dari segments prospek.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `code` | `varchar(80)` | UK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `content_items`

Type = News/Learning/Flyer; category = topik, bukan target penerima. is_featured untuk tampilan utama. media_keys default array kosong; hanya key, metadata file di object storage. published_at NULL untuk draft.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `content_type_id` | `uuid` | FK | Tidak | content_types.id |
| `category_id` | `uuid` | FK | Ya | content_categories.id |
| `created_by` | `uuid` | FK | Tidak | users.id |
| `title` | `varchar(250)` | — | Tidak | — |
| `subtitle` | `text` | — | Ya | — |
| `body` | `text` | — | Ya | — |
| `media_keys` | `text[]` | — | Tidak | — |
| `published_at` | `timestamptz` | — | Ya | — |
| `is_featured` | `boolean` | — | Tidak | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `content_target_rules`

Minimal satu filter terisi. AND dalam satu rule; OR antar-rule. Unit/posisi memakai penempatan aktif. Seluruh kondisi terkait lead harus cocok dalam SATU lead milik pengguna yang sama; segment_id = segmen atribusi lead. include_descendants hanya bermakna jika organization_unit_id terisi. Aturan diselesaikan saat distribusi; pengguna dideduplikasi.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `content_item_id` | `uuid` | FK | Tidak | content_items.id |
| `user_id` | `uuid` | FK | Ya | users.id |
| `organization_unit_id` | `uuid` | FK | Ya | organization_units.id |
| `position_id` | `uuid` | FK | Ya | positions.id |
| `role_id` | `uuid` | FK | Ya | roles.id |
| `lead_id` | `uuid` | FK | Ya | leads.id |
| `product_id` | `uuid` | FK | Ya | products.id |
| `segment_id` | `uuid` | FK | Ya | segments.id |
| `lead_type_id` | `uuid` | FK | Ya | lead_types.id |
| `status_class_id` | `uuid` | FK | Ya | status_classes.id |
| `include_descendants` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `content_deliveries`

UNIQUE(content_item_id,user_id). Entitas distribusi nyata, bukan penghubung murni. is_read default FALSE, menjadi TRUE saat detail berhasil dibuka; tidak mengklaim pemahaman isi. Distribusi ulang menambah penerima yang belum ada, tidak mereset is_read. Tidak ada flag/timestamp baca tambahan.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `content_item_id` | `uuid` | FK | Tidak | content_items.id |
| `user_id` | `uuid` | FK | Tidak | users.id |
| `is_read` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `targets`

Master target terpisah dari penerima. Nilai yang sama berlaku bagi semua pengguna penerima definisi target ini. Pengaitan ke data bisnis dan penghitungan pencapaian dilakukan service; tanpa metrik, periode atau rumus pada database.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `id` | `uuid` | PK | Tidak | — |
| `name` | `varchar(200)` | — | Tidak | — |
| `target_value` | `numeric(20,2)` | — | Tidak | — |
| `description` | `text` | — | Ya | — |
| `is_active` | `boolean` | — | Tidak | — |
| `created_at` | `timestamptz` | — | Tidak | — |
| `updated_at` | `timestamptz` | — | Tidak | — |

## `user_targets`

PK gabungan user_id,target_id; tanpa timestamp. Satu target untuk banyak pengguna dan sebaliknya. Tidak ada override angka per penerima.

| Kolom | PostgreSQL | Key | Nullable | Referensi |
|---|---|---|---|---|
| `user_id` | `uuid` | PK,FK | Tidak | users.id |
| `target_id` | `uuid` | PK,FK | Tidak | targets.id |
