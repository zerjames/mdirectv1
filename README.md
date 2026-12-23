# M-Direct database

PostgreSQL 16, Flyway, dan MinIO. `database/migrations/V1__initial_schema.sql` berisi skema final: 35 tabel aplikasi tanpa `lead_sources`/`source_id`. Flyway mencatat versinya di `flyway_schema_history`. Instalasi baru tidak membuat akun atau transaksi demo; data existing tetap dipertahankan.

## Jalankan

Salin `.env.example` ke `.env` jika belum ada; isi password PostgreSQL dan MinIO dengan nilai lokal yang kuat. Pertahankan kredensial existing. Image MinIO memakai cache (`pull_policy: never`); jika belum tersedia, pull/import sekali secara eksplisit.

```powershell
docker compose up -d --wait db minio
docker compose run --rm flyway migrate
docker compose run --rm flyway validate
docker compose run --rm flyway info
```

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
| PostgreSQL | `127.0.0.1:5434`, database `mdirectv1`, user `mdirect` |
| MinIO S3 | `http://127.0.0.1:9010` |
| MinIO console | `http://127.0.0.1:9011`, kredensial dari `.env` |
| Bucket privat | `mdirect-media` |

Data tetap pada volume existing `schema36_data` dan `minio_data`; nama volume PostgreSQL dipertahankan untuk kompatibilitas. Gunakan `docker compose down` tanpa `-v` untuk menghentikan layanan sambil mempertahankan data.

Source backend/frontend mengikuti `main` dan belum disesuaikan dengan penghapusan `lead_sources`/`source_id`. Keduanya ada pada profile `app` dan tidak dijalankan secara default. Penyesuaian backend, seeder Java, dan integrasi media dikerjakan pada PR berikutnya.
