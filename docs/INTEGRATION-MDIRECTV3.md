# Integrasi mdirectv3

Target integrasi: `zerjames/mdirectv1/main`. Sumber v3: commit `1ec5662715d009bdabc1e74225076886846d822e` dari `zerjames/mdirectv3`. Tree dan SHA sumber diverifikasi identik, lalu digabung dengan histori asli; fix schema error Swagger milik v1 dipertahankan.

## Perubahan

- CRUD administratif untuk akun, organisasi, master, nasabah, lead, aktivitas, absensi, cuti, target, dan konten; pemeriksaan role ADMIN dari database, pencatatan koreksi, dan distribusi konten tersegmentasi.
- Bulk reassignment lead, alias endpoint aktivitas, preview laporan 17 kolom dengan pagination, filter ekspor XLSX, dan header jumlah baris laporan.
- Monitoring berdasarkan periode, hierarki upline, klasifikasi KPI Call/Visit, jadwal kerja per unit, penguncian mode check-in, dan penolakan follow-up overdue/closed.
- Dashboard, daftar/detail lead, monitoring, peta, formulir, laporan, profil, serta dokumentasi frontend mengikuti v3.
- E2E mengikuti alur UI v3. Pembanding visual memakai frontend dari commit sumber v3 pada desktop/mobile, termasuk laporan dan profil. Reference screenshot selalu dirender dari sumber tersebut; screenshot aplikasi hasil merge tidak dipakai sebagai baseline.

## Commit lokal sebelum integrasi

Pada pemeriksaan awal tidak ditemukan commit lokal yang belum dipush. Ada 3 file berubah dan 26 file baru di `feat/module-crud`, semuanya belum di-commit. Perubahan tersebut diamankan dalam `1625671` (29 file, 2.027 baris tambahan).

- `9c6b05b`: merge CRUD lokal.
- `7df175e`: merge v3.
- `0afa0c3`: penyesuaian tes, baseline struktur, dan dokumentasi.
- `b40f715`: metadata jOOQ untuk schema V4 dan enam view.

## Migration lokal, 30 Desember 2026

Database aplikasi lokal dari `.env` sebelumnya memiliki baseline V1. Empat migration berikut sudah diterapkan dan tervalidasi sukses; tidak ada migration pending setelahnya. Baseline existing tidak diubah.

| Migration | Perubahan |
| --- | --- |
| V2 | Jam mulai kerja, cutoff, zona waktu unit, dan constraint |
| V3 | Soft-deactivate master dengan kode/nama demo; histori tetap ada |
| V4 | Metadata outcome/status, KPI/geotag, prioritas, branch manager, backfill, pg_trgm, dan indeks |
| R__pg_logic.sql | Fungsi hari kerja dan enam view untuk profil, lead, pipeline, visit, cuti, serta laporan |

Backend dihentikan sebelum migration dan backup format custom dibuat serta diperiksa dengan `pg_restore --list`. Backup tersimpan di `../artifacts/database/mdirect-before-v3-20261230-083244.dump`, di luar repository. Seed selesai tanpa memberi hak admin otomatis. Metadata jOOQ diregenerasi dan aplikasi dibangun ulang. `.env`, volume, dan file akses asli dipertahankan; staging/production tidak disentuh.

## Verifikasi

- Build frontend dan pemeriksaan struktur desain: lulus.
- Backend sebelum codegen: 6 unit test dan 26 integration test lulus.
- Backend pasca-codegen: 6 unit test dan 26 integration test lulus tanpa failure/error.
- Dua belas tes fungsi browser lulus pada putaran terakhir. Visual test lanjutan dihentikan atas permintaan pengguna; tidak ada klaim bahwa seluruh suite E2E/visual lulus.
- Hash asset JavaScript dan CSS hasil build identik dengan frontend sumber v3. Penyesuaian tes visual menambahkan guard asset identik dan batas noise rendering Edge 150 pixel; konfigurasi pembanding terakhir belum selesai diuji ulang.
- Smoke test aplikasi hasil rebuild: frontend HTTP 200; health backend dan proxy frontend UP dengan 35 tabel; endpoint bulk reassignment, preview laporan, admin, dan konten terdaftar di Swagger.
- Schema error bersama `ApiError` dan schema binary ekspor XLSX tetap valid.
- Flyway validate/info: schema V4, seluruh migration baru Success, enam view tersedia.
