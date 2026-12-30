# Integrasi mdirectv3

## Status

Integrasi tersimpan pada branch lokal `integrate/mdirectv3`. Main lokal dan GitHub masih `8e48da9`. Belum ada push, PR, merge ke main, backup, atau perubahan database aplikasi.

- CRUD lokal diamankan sebagai commit `1625671` (29 file, 2.027 baris tambahan).
- Merge CRUD: `9c6b05b`.
- Sumber v3: `zerjames/mdirectv3`, commit `1ec5662715d009bdabc1e74225076886846d822e`.
- Merge v3: `7df175e`. Tidak ada konflik merge; fix schema error Swagger dari main v1 tetap dipertahankan.
- Isi v3 diambil melalui konektor GitHub. Tree Git `cf5d6389ca0d1006b5e987e30bf80195bcd23a1c` dan SHA commit asli diverifikasi identik sebelum merge.

Sebelum pekerjaan ini, tidak ditemukan commit lokal yang belum dipush. Yang ada adalah 3 file berubah dan 26 file baru pada `feat/module-crud`, seluruhnya belum di-commit. Saat ini commit CRUD, sumber v3, dua merge lokal, dan commit penyesuaian tes/dokumentasi belum ada di origin/main.

## Perubahan

- CRUD administratif untuk akun, organisasi, master, nasabah, lead, aktivitas, absensi, cuti, target, dan konten; pemeriksaan role ADMIN dari database, koreksi tercatat, dan distribusi konten tersegmentasi.
- Bulk reassignment lead, alias endpoint aktivitas, preview laporan 17 kolom dengan pagination, filter ekspor XLSX, dan header jumlah baris laporan.
- Monitoring berdasarkan periode, hierarki upline, klasifikasi KPI Call/Visit, jadwal kerja per unit, penguncian mode check-in, serta penolakan follow-up overdue/closed.
- Dashboard, daftar/detail lead, monitoring, peta, formulir, halaman laporan, profil, dan dokumentasi frontend diperbarui mengikuti v3.
- Tes E2E disesuaikan untuk modal reassignment, input lead, halaman laporan sebelum download, dan penolakan follow-up overdue. Pembanding visual dan fingerprint struktur memakai UI v3, bukan desain v1 lama.

## Migration

V1 lokal identik dengan V1 v3. Kandidat migration baru berikut belum dipastikan pending pada database karena histori Flyway belum dapat diakses:

| Migration | Isi |
| --- | --- |
| V2 | Jam mulai kerja, cutoff, zona waktu unit, dan constraint |
| V3 | Soft-deactivate master dengan kode/nama demo; histori tidak dihapus |
| V4 | Metadata outcome/status, KPI/geotag, prioritas, branch manager, backfill, pg_trgm, dan indeks |
| R__pg_logic.sql | Fungsi hari kerja dan enam view untuk profil, lead, pipeline, visit, cuti, serta laporan |

Seed tetap terpisah. Tambahan CRUD menyediakan role ADMIN dan event koreksi tanpa mengangkat akun menjadi admin. Metadata jOOQ belum diregenerasi karena database tidak dapat diakses. `.env`, volume, data aplikasi, dan file akses asli dipertahankan.

## Pemeriksaan

- Lulus: TypeScript aplikasi (`tsc --noEmit`), fingerprint struktur desain v3, serta pemeriksaan sintaks file tes yang diubah.
- Belum lulus: build produksi berhenti pada esbuild dengan `spawn EPERM` dari pembatasan subprocess sesi.
- Terblokir: backend checks, E2E, perbandingan screenshot, Flyway info/validate/migrate, codegen, dan smoke test aplikasi. Docker sudah dinyalakan pengguna, tetapi akses sesi ke pipe Docker ditolak (`permission denied`).
- Pemeriksaan tambahan TypeScript strict pada file E2E di luar tsconfig aplikasi menemukan deklarasi tipe Node yang belum tersedia dan tipe elemen gambar existing. Ini bukan pemeriksaan yang dijalankan oleh script build aplikasi.
- Git lokal tidak dapat mengakses GitHub melalui proxy sesi. Upaya menyiapkan tree melalui konektor GitHub ditolak `403 Resource not accessible by integration`; tidak ada branch remote yang dibuat.

## Melanjutkan dari terminal dengan akses Docker dan Git

1. Checkout `integrate/mdirectv3`, pastikan working tree bersih, dan fetch origin. Jika main remote bergerak, merge main terbaru dan ulangi verifikasi. Jangan force-push.
2. Jalankan `docker compose run --rm checks`, lalu dari `frontend` jalankan `npm run build`, `npm run test:design`, dan `npm run test:e2e`. Stack tes memakai database terisolasi.
3. Untuk database lokal `.env` (`POSTGRES_HOST=db`), jalankan `docker compose --profile local-db up -d --wait db`. Buat backup dengan pg_dump format custom di container lalu salin memakai `docker compose cp`; jangan redirect dump biner melalui Windows PowerShell.
4. Jalankan `docker compose run --rm flyway info` dan `docker compose run --rm flyway validate`. Pastikan checksum V1 sesuai dan lihat migration yang benar-benar pending. Jika histori/schema tidak cocok, berhenti; jangan menjalankan baseline, repair, atau clean otomatis.
5. Jalankan `docker compose run --rm flyway migrate`, `docker compose run --rm seed`, lalu ulangi Flyway validate/info. Jalankan `docker compose run --rm codegen`; review dan commit perubahan metadata Java yang diperlukan, kemudian ulangi backend checks.
6. Bangun aplikasi dengan `docker compose --profile app up -d --build`; verifikasi health, Swagger, dan alur utama. Pastikan tidak ada secret atau backup yang masuk commit.
7. Setelah seluruh pemeriksaan lulus, push `integrate/mdirectv3` ke origin, buat PR ke `main`, merge melalui aturan repository, lalu sinkronkan main lokal. Catat migration yang diterapkan beserta hasil tes dan SHA merge sebenarnya.
