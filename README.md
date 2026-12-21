# M-Direct — database 36 tabel

Rancangan terbaru menjadi acuan utama: **database/model.json → SQL + Mermaid + SVG**. Docker Compose sekarang menjalankan PostgreSQL saja. Source backend/frontend lama tetap tersimpan tetapi belum sesuai dengan skema baru dan bukan bagian dari setup ini.

## Jalankan lokal

1. Nyalakan Docker Desktop.
2. Salin `.env.example` ke `.env` jika belum ada, lalu isi `POSTGRES_PASSWORD` dengan password lokal. Jangan menimpa `.env` yang sudah berisi konfigurasi.
3. Jalankan:

```powershell
docker compose up -d --wait db
docker compose ps
docker compose exec db psql -U mdirect -d mdirectv1
```

Default host `127.0.0.1`, port `5434`, database `mdirectv1`, user `mdirect`. Password berada pada `.env` lokal yang diabaikan Git. Jika nama database/user diubah, sesuaikan argumen koneksi. Dalam psql: `\dt`, `\d users`, `\d targets`, `\d user_targets`, lalu `\q` untuk keluar.

## Artefak dan pengujian

- [Dokumentasi database](database/database.md): struktur 36 tabel, relasi, monitoring pusat/supervisor, penyimpanan object storage key, dan cara verifikasi.
- [ERD lengkap SVG](docs/database/00-complete.svg) dan [kode Mermaid](docs/database/00-complete.mmd)
- [Diagram domain, ringkasan field dan kamus data](docs/database/README.md)
- [Track pertanyaan–jawaban](docs/database/DECISIONS.md)
- [Hasil pemeriksaan database nyata](docs/database/database-validation.json)

```powershell
python database/generate.py
python database/verify.py
docker compose restart db
docker compose ps
```

`generate.py` tidak mengubah database dan menginvalidasi laporan render. Setelah model diubah, render ulang sebelum menjalankan verifier. Bootstrap SQL hanya berjalan pada volume baru/kosong; restart mempertahankan data, bukan menerapkan perubahan DDL. SQL pembentukan tabel ada di `database/schema.sql`, aturan pada `database/constraints.sql`, dan master awal pada `database/seed.sql`. Bootstrap dilakukan satu transaksi dan berhenti ketika ada error.

Volume baru `schema36_data` menggantikan penggunaan volume skema lama; data lama tidak diimpor. Tidak ada perintah penghapusan volume otomatis. Jangan memakai `docker compose down -v` untuk restart biasa. Untuk mematikan tanpa menghapus data gunakan `docker compose down`.

Master awal: kelas Open/Pending/Closed, contoh keterangan status, WFH/WFO/Cuti, status izin Pending/Approved, News/Learning/Flyer. Tidak ada akun login atau nasabah bawaan. Tes memakai data sintetis dalam transaksi yang di-rollback.

## Seeder data demo

```powershell
python database/seed_demo.py
python database/verify_demo.py
python database/verify.py
```

Seeder opsional ini membuat 6 pengguna, 6 nasabah, 8 leads, 5 aktivitas dengan 6 hasil per lead, 2 target, 2 permohonan izin/cuti, 6 attendance, serta 3 konten dengan contoh target penerima dan status baca. Semua sintetis dengan namespace `DEMO-`; tidak mengimpor data produk asli.

| Username | Kode sales | Contoh fungsi |
|---|---|---|
| demo.hq1 | DEMO-HQ-1 | Kepala/pemantau pusat |
| demo.hq2 | DEMO-HQ-2 | Pemantau pusat kedua |
| demo.head1 | DEMO-HEAD-1 | Kepala cabang A |
| demo.head2 | DEMO-HEAD-2 | Kepala cabang B |
| demo.sales1 | DEMO-SALES-1 | Sales A dengan penempatan tambahan di B |
| demo.sales2 | DEMO-SALES-2 | Sales B |

Password bersama akun demo dibuat acak pada `MDIRECT_DEMO_PASSWORD` di `.env` lokal. Yang disimpan di users hanyalah hash BCrypt. Seeder tidak mencetak password dan tidak membuat sesi login. Backend lama belum dapat memakai akun/skema baru sebelum diadaptasi.

Seeder dapat diulang tanpa menggandakan data, mengganti password yang sudah tersimpan, menimpa hasil lead, atau mereset flag baca. Tanggal contoh mengikuti eksekusi pertama agar rerun tidak menggeser histori. Media tidak diunggah; array key contoh kosong. Hasil penargetan konten dibuat saat seed, bukan worker/service yang berjalan otomatis. Jika organisasi sudah punya root, cabang demo ditempatkan di bawah root tersebut; tidak membuat root aktif kedua.

Target hanyalah master nama/angka/keterangan/is_active dan penghubung pengguna. Penghitungan pencapaian tetap di service. Tidak ada audit, permission, NIK, currency master, priority, atau flag snapshot. Tidak menjalankan backend/frontend atau membuat bucket object storage.
