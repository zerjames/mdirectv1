# M-Direct database

PostgreSQL, Flyway, dan MinIO. `backend/src/main/resources/db/migration/V1__initial_schema.sql` berisi skema final: 35 tabel aplikasi tanpa `lead_sources`/`source_id`. Flyway mencatat versinya di `flyway_schema_history`. Instalasi baru tidak membuat akun atau transaksi demo.

## Database server (PostgreSQL terpasang langsung)

Jalankan perintah dari folder `mdirectv1`. Salin `.env.example` ke `.env` hanya jika belum ada; pertahankan kredensial existing. Tambahkan `POSTGRES_HOST` dan `POSTGRES_PORT` jika `.env` lama belum memuatnya. Isi koneksi database tujuan, misalnya:

```dotenv
POSTGRES_HOST=192.0.2.10
POSTGRES_PORT=5432
POSTGRES_DB=mdirectv1
POSTGRES_USER=mdirect
POSTGRES_PASSWORD=isi_password_di_server
```

Alamat di atas hanya contoh; ganti dengan hostname/IP yang dapat dijangkau dari container. Jangan gunakan `localhost` untuk PostgreSQL di luar container. Untuk PostgreSQL pada host Docker Desktop, gunakan `host.docker.internal`; pada server Linux gunakan alamat host yang dapat dijangkau dari jaringan container. PostgreSQL perlu menerima koneksi dari jaringan tersebut melalui konfigurasi listen, autentikasi, dan firewall yang sesuai.

Database tujuan harus sudah dibuat dan user migrasi memiliki izin membuat tabel di schema `public`. Backend, Flyway, seed, dan codegen memakai koneksi `.env` yang sama. `DB_PORT` hanya mengatur port publikasi container database lokal; port koneksi server adalah `POSTGRES_PORT`.

Untuk database kosong, buat skema melalui Flyway:

```powershell
docker compose run --rm flyway migrate
docker compose run --rm flyway validate
docker compose run --rm flyway info
```

File SQL dibaca dari proyek dan dieksekusi di database tujuan melalui jaringan; tidak perlu memasang image PostgreSQL di server database. Container `db` tidak dijalankan otomatis. Sebelum migrasi database yang sudah berisi tabel/data, backup dan periksa kecocokan skema serta histori Flyway sesuai bagian di bawah.

Isi juga konfigurasi MinIO dan `APP_JWT_SECRET` di `.env` sebelum menjalankan aplikasi. Image MinIO memakai cache (`pull_policy: never`); jika belum tersedia, pull/import sekali secara eksplisit. Setelah migrasi berhasil, terapkan koneksi baru pada backend:

```powershell
docker compose --profile app up -d --force-recreate backend
```

Backend tetap menunggu keberhasilan Flyway dan kesiapan MinIO. `docker compose restart` saja tidak membaca perubahan `.env`. Mengganti koneksi tidak memindahkan data dari database lama; lakukan backup/restore terpisah bila diperlukan. Codegen dan seed membaca koneksi baru pada pemanggilan berikutnya. Seed tetap opsional.

## Database Docker lokal (opsional)

Image lokal tetap PostgreSQL 16 untuk mempertahankan kompatibilitas volume existing. Penggunaan database server PostgreSQL 18 tidak mengubah image atau volume lokal. Kompatibilitas PostgreSQL 18 perlu diuji pada database uji sebelum deployment.

Atur `POSTGRES_HOST=db` dan `POSTGRES_PORT=5432` di `.env`, lalu jalankan database lokal secara eksplisit sebelum migrasi:

```powershell
docker compose --profile local-db up -d --wait db
docker compose run --rm flyway migrate
docker compose run --rm flyway validate
docker compose run --rm flyway info
```

MinIO dapat dijalankan terpisah dengan `docker compose up -d --wait minio`. Jika beralih dari database lokal ke server, hentikan container lokal dengan `docker compose --profile local-db stop db`, lalu ubah `.env` dan ikuti langkah database server. Volume lokal tetap tersimpan.

## Seed dan database existing

Seed master dan 50 produk bersifat opsional, terpisah dari migration, dan aman diulang tanpa menimpa data existing:

```powershell
docker compose run --rm seed
```

Database existing tanpa histori Flyway harus disesuaikan dan diperiksa cocok dengan skema V1 final terlebih dahulu, lalu jalankan **sekali** sebelum `migrate`:

```powershell
docker compose run --rm flyway -baselineVersion=1 baseline
```

Jangan baseline database kosong atau skema yang belum cocok. Baseline otomatis dan `clean` dinonaktifkan. Migration yang sudah diterapkan tidak diedit; perubahan berikutnya memakai file `V2__nama_perubahan.sql`, dan seterusnya. Seed hanya dijalankan melalui command di atas, bukan pada startup biasa.

| Layanan | Akses |
|---|---|
| PostgreSQL server | Host/port/database/user mengikuti `.env` |
| PostgreSQL Docker lokal | Dari host: `127.0.0.1:5434` (default `DB_PORT`); dari container: `db:5432` |
| MinIO S3 | `http://127.0.0.1:9010` |
| MinIO console | `http://127.0.0.1:9011`, kredensial dari `.env` |
| Bucket privat | `mdirect-media` |

Data tetap pada volume existing `schema36_data` dan `minio_data`; nama volume PostgreSQL dipertahankan untuk kompatibilitas. Gunakan `docker compose down` tanpa `-v` untuk menghentikan layanan sambil mempertahankan data.

## Backend dan pengembangan

Backend memakai Spring Boot, jOOQ, dan Spring JDBC dengan satu datasource/transaksi. Folder disusun per layer: `controller`, `dto/request`, `dto/response`, `model`, `service`, dan `repository`, lalu per fitur. Frontend tetap memakai kontrak API existing; `source`/`sourceCode`/`leadSources` sementara menjadi alias lead type.

```powershell
docker compose --profile app up -d --build
```

File Java jOOQ di `backend/src/generated/java` ikut Git, sehingga build biasa tidak memerlukan database. Setelah menambah migration dan menjalankan `migrate`, perbarui metadata melalui Maven:

```powershell
docker compose run --rm codegen
```

Upload memakai bucket MinIO privat; database menyimpan object key dan API menghasilkan URL sementara. `MINIO_PUBLIC_ENDPOINT` harus dapat dijangkau browser. Pembersihan object jika transaksi gagal bersifat best effort dan kegagalannya dicatat pada log.

Pemeriksaan backend memakai database dan bucket terisolasi melalui Testcontainers, tanpa mengubah database aplikasi. Docker harus aktif:

```powershell
docker compose run --rm checks
```

Flyway tetap dijalankan oleh container tersendiri, bukan saat startup backend. Seed tidak membuat akun pengguna; akun dan struktur organisasi existing tetap diperlukan untuk login dan operasi bisnis.
