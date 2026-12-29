# M-Direct

React + TypeScript (Vite), Java 21 / Spring Boot 3.4, PostgreSQL, Flyway, dan MinIO.

## Arsitektur

Browser → Nginx → controller → service → repository → PostgreSQL. Repository memakai jOOQ untuk query terstruktur dan Spring JDBC untuk query kompleks; keduanya memakai satu datasource dan transaksi Spring. File diunggah ke MinIO privat: database hanya menyimpan object key dan API memberikan URL sementara.

Frontend Docker menyajikan hasil build React melalui Nginx dan meneruskan `/api/` ke backend. Saat `npm run dev`, Vite menjalankan frontend dan proxy API. Backend disusun per layer lalu fitur: `controller`, `dto/request`, `dto/response`, `model`, `service`, `repository`, `mapper`, `security`, `config`, dan `job`.

Integrasi frontend mempertahankan desain existing. Payload memakai ID master; label tetap nama. `GET /api/v1/leads` default-nya lead milik sendiri, sedangkan `scope=team` meminta seluruh lead dalam cakupan monitoring dan memerlukan hak monitoring. Dashboard memakai cakupan tersebut dan summary API. Sesi kedaluwarsa mengembalikan pengguna ke login; kegagalan API ditampilkan melalui feedback existing.

- Migration: `backend/src/main/resources/db/migration/V1__initial_schema.sql` (35 tabel aplikasi).
- Master seed: `backend/src/main/resources/db/seed/init_seed.sql`.
- Metadata jOOQ: `backend/src/generated/java`, ikut Git agar build biasa tidak membutuhkan database.
- Flyway berjalan sebagai container terpisah, bukan saat startup backend. Tabel versinya bernama `flyway_schema_history`.
- Dokumentasi teknis frontend & aturan bisnis UI: [docs/FRONTEND-DOCUMENTATION.md](docs/FRONTEND-DOCUMENTATION.md).

`source`/`sourceCode`/`leadSources` sementara menjadi alias lead type; database tidak memiliki `lead_sources`. `due_date` hanya menentukan overdue; job menutup lead setelah `expired_date` terlewati. Monitoring memakai hierarchy penempatan dan cakupan unit; approval cuti mengikuti pengisi aktif kursi approver yang tersimpan.

## Konfigurasi

Jalankan command dari folder ini. Salin `.env.example` ke `.env` hanya jika belum ada; pertahankan konfigurasi existing. `.env` tidak masuk Git.

| Variabel | Kegunaan |
|---|---|
| `POSTGRES_HOST`, `POSTGRES_PORT` | Alamat PostgreSQL yang dapat dijangkau container |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database dan kredensial |
| `DB_PORT` | Port host PostgreSQL Docker lokal; default 5434 |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_BUCKET` | Kredensial dan bucket privat |
| `MINIO_API_PORT`, `MINIO_CONSOLE_PORT` | Port MinIO; default 9010 dan 9011 |
| `MINIO_PUBLIC_ENDPOINT` | URL MinIO yang dapat dijangkau browser; default `http://127.0.0.1:9010` |
| `APP_JWT_SECRET` | Secret acak minimal 32 byte; isi sekali dan jangan commit nilainya |
| `BACKEND_PORT`, `FRONTEND_PORT` | Port aplikasi; default 8080 dan 3000 |
| `OPENAPI_ENABLED` | Aktifkan Swagger/OpenAPI; default `true`, set `false` untuk menonaktifkan keduanya |

Backend, Flyway, seed, dan codegen memakai koneksi PostgreSQL yang sama. Jangan gunakan `localhost` untuk database di luar container: gunakan `host.docker.internal` pada Docker Desktop, atau hostname/IP server yang dapat dijangkau. Database tujuan harus sudah dibuat, menerima koneksi container, dan user migrasi memiliki izin membuat objek pada schema `public`.

## Menjalankan aplikasi

### PostgreSQL Docker lokal

Atur `POSTGRES_HOST=db` dan `POSTGRES_PORT=5432` di `.env`:

```powershell
docker compose --profile local-db up -d --wait db
docker compose run --rm flyway migrate
docker compose run --rm seed
docker compose --profile app up -d --build
```

### PostgreSQL eksternal

Isi host, port, database, dan kredensial server di `.env`, lalu jalankan tiga command terakhir di atas. Container database lokal tidak dijalankan otomatis. Image lokal tetap PostgreSQL 16 agar kompatibel dengan volume existing; PostgreSQL 18 belum diverifikasi.

Seed terpisah dari migration: diperlukan untuk pilihan master/default aplikasi seperti `OWN_LEAD`, `OPEN`, dan produk. Menjalankan `migrate` saja tidak mengisi master. Seed berisi master dan 50 produk, aman diulang tanpa menimpa nama/status existing, serta tidak membuat akun atau transaksi demo.

Image MinIO memakai `pull_policy: never`. Jika belum tersedia, pull/import `bitnamilegacy/minio:latest` sekali; image yang sudah tersedia tidak diunduh ulang saat `up`.

| Layanan | URL / koneksi default |
|---|---|
| Frontend | `http://localhost:3000` |
| Backend health | `http://localhost:8080/api/v1/health` |
| PostgreSQL lokal dari host | `127.0.0.1:5434` |
| MinIO S3 | `http://127.0.0.1:9010` |
| MinIO console | `http://127.0.0.1:9011` |
| Swagger UI | `http://localhost:8080/swagger-ui/index.html` |
| OpenAPI JSON | `http://localhost:8080/v3/api-docs` |

Akun dan penempatan organisasi harus disediakan dari data existing/proses administrasi. Pada database lokal lama, akun `demo.sales1`, `demo.head1`, dan akun demo lainnya memakai nilai `MDIRECT_DEMO_PASSWORD` di `.env` yang dibuat seeder lama. Variabel ini bukan secret JWT dan tidak digunakan oleh master seed saat ini. Jangan menganggap petunjuk password lama di frontend sebagai password database; instalasi baru tidak otomatis memiliki akun demo.

## Swagger dan kontrak API

Swagger UI di backend memakai JavaScript dan spesifikasi OpenAPI yang dihasilkan dari controller/DTO melalui springdoc 2.8.14. Versi dipin untuk kompatibilitas dengan Spring Boot 3.4.3; pengujian springdoc 2.8.17 menemukan masalah resource mapping pada kombinasi ini. Tidak ada halaman baru pada frontend aplikasi.

1. Buka Swagger UI dan jalankan `POST /api/v1/auth/login` dengan username/sales account serta password yang benar.
2. Salin field `token` dari respons. Klik **Authorize**, masukkan token tanpa awalan `Bearer`, lalu jalankan endpoint sesuai hak akun.
3. Ambil ID/kode master yang valid dari `GET /api/v1/master` sebelum membuat lead atau follow-up; jangan kirim nilai contoh `string` sebagai ID master.
4. Gunakan endpoint follow-up multipart untuk foto/geotag, leave JSON atau multipart untuk lampiran, dan report export untuk XLSX. Foto maksimal 6 MB/file, total request maksimal 12 MB.
5. Logout hanya mengakhiri session token yang digunakan. Token Swagger tidak dipertahankan setelah reload.

Dokumentasi memuat request, response, filter, file, dan error. Endpoint login/health tidak memerlukan token; dokumentasi yang terbuka tidak membuka akses endpoint bisnis. Contoh tidak memuat kredensial atau token nyata. Untuk menonaktifkan UI dan JSON, set `OPENAPI_ENABLED=false` lalu recreate backend.

## Perubahan schema dan pengembangan

Migration yang sudah diterapkan tidak diedit. Tambahkan `V2__nama_perubahan.sql`, dan seterusnya, lalu:

```powershell
docker compose run --rm flyway migrate
docker compose run --rm flyway validate
docker compose run --rm flyway info
docker compose run --rm codegen
```

Commit migration dan metadata Java hasil codegen bersama perubahan kode. Build biasa menggunakan metadata yang sudah di-commit, tanpa menjalankan generator.

Untuk database existing yang belum memiliki histori Flyway, backup dan pastikan schema cocok dengan V1 terlebih dahulu. Hanya setelah pemeriksaan itu, jalankan sekali `docker compose run --rm flyway -baselineVersion=1 baseline`, lalu `migrate`. Jangan baseline database kosong atau schema yang belum cocok. Baseline otomatis dan `clean` dinonaktifkan.

Setelah mengubah `.env`, jalankan `docker compose --profile app up -d --force-recreate backend`; `restart` tidak membaca konfigurasi baru. Mengganti koneksi tidak memindahkan data: backup/restore dilakukan terpisah. Volume `schema36_data` dan `minio_data` dipertahankan; gunakan `docker compose down` tanpa `-v`.

Pemeriksaan backend memerlukan Docker dan memakai PostgreSQL/MinIO terisolasi, bukan database aplikasi:

```powershell
docker compose run --rm checks
```

Pemeriksaan frontend dijalankan dari folder `frontend`:

```powershell
npm ci
npm run build
npm run test:design
npm run test:e2e
```

`test:design` memeriksa struktur JSX, atribut class/style, dan CSS terhadap baseline desain. `test:e2e` memakai Playwright; pada Windows menggunakan Edge terpasang, pada Linux jalankan `npx playwright install --with-deps chromium` terlebih dahulu. Docker harus aktif dan image MinIO tersedia. Jalankan test dari clone dengan histori Git lengkap agar image frontend sebelum integrasi dapat dibangun untuk perbandingan visual.

UI test membuat project Compose `mdirect-e2e`, database `mdirect_e2e`, bucket, container, dan volume tersendiri. Port default test: frontend 33100, frontend baseline 33101, backend 38100, PostgreSQL 35434, MinIO 39100/39101; pastikan port tersebut kosong. Kredensial test disimpan pada file sementara di luar repo. Fixture SQL menolak berjalan pada database selain `mdirect_e2e`. Stack test dibersihkan setelah selesai; database dan volume aplikasi existing tidak dipakai. Tidak ada akun demo baru pada seed aplikasi.

Upload dilakukan di luar transaksi database; kegagalan transaksi memicu cleanup object best effort dan kegagalannya dicatat pada log. URL media berlaku sementara, default 15 menit.
