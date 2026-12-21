# Desain database PostgreSQL M-Direct

36 tabel dengan model acuan di [database/model.json](../../database/model.json). SQL dan diagram dihasilkan bersama, kemudian diverifikasi terhadap PostgreSQL yang benar-benar berjalan.

| Diagram | SVG | Mermaid |
|---|---|---|
| Lengkap | [SVG](00-complete.svg) | [Kode](00-complete.mmd) |
| Pengguna, organisasi, posisi, target dan sesi | [SVG](01-users-organization.svg) | [Kode](01-users-organization.mmd) |
| Nasabah, leads dan aktivitas | [SVG](02-leads-activities.svg) | [Kode](02-leads-activities.mmd) |
| Izin/cuti dan kehadiran | [SVG](03-attendance-leave.svg) | [Kode](03-attendance-leave.mmd) |
| Konten dan distribusi | [SVG](04-content.svg) | [Kode](04-content.mmd) |

- [Ringkasan field](TABLE-SUMMARY.md), [kamus data](DATA-DICTIONARY.md), [aturan database](DESIGN-NOTES.md)
- [Track keputusan](DECISIONS.md)
- [Validasi render](render-validation.json) dan [database nyata](database-validation.json)
- [Query rekap harian](../../database/daily-summary.sql), [pipeline](../../database/lead-pipeline.sql)
- [Seeder data sintetis](../../database/seed_demo.sql), [cara menjalankan](../../README.md#seeder-data-demo) dan [hasil uji seeder](demo-validation.json)

SVG lengkap besar; gunakan zoom atau diagram domain untuk membaca kolom. Beberapa PK pada satu tabel adalah composite key. `numeric(20_2)` pada Mermaid berarti numeric(20,2) PostgreSQL. Media `text[]` adalah daftar key tanpa metadata file. Penghubung tanpa timestamp: user_roles, user_monitoring_scopes, customer_segments, lead_activities, user_targets.

`targets` menyimpan satu angka definisi target yang berlaku bagi semua penerimanya; `user_targets` hanya pasangan user/target. Tidak ada rumus pencapaian, periode, filter, atau override nilai per pengguna.

## Regenerasi diagram

```powershell
python database/generate.py
npm install --prefix database --ignore-scripts --no-audit --no-fund
node database/render.cjs
python database/verify.py
```

Renderer memakai Mermaid 11.12.2 dan Playwright melalui Microsoft Edge terpasang. Pada workspace pengembangan renderer dapat memakai cache dependensi yang sudah ada. Tidak mengunggah diagram atau mengakses aplikasi produk. Verifier memakai Docker/psql dan mengeksekusi tes sintetis yang dibatalkan. Status lulus tidak mencakup implementasi backend/frontend.
