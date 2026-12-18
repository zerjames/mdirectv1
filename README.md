# M|Direct DDNM — Bank Muamalat Indonesia (v1)

Portal Branch Leads Management & Activity Reporting berbasis **Java 21 (Spring Boot 3.4)**, **React 18 (Vite + TypeScript + Tailwind CSS)**, **PostgreSQL 16**, dan **Docker Compose**.

## Fitur Utama
- **Autentikasi JWT** berbasis NIK pegawai (`RM` & `SPV/BM`).
- **My Leads**: Daftar leads bergaya tabel korporat (Desktop) & kartu responsif (Mobile) dikelompokkan berdasarkan *Leads Type*, lengkap dengan filter status/CIF/nama dan input **New Own Lead**.
- **Follow Up (*Daily Action Queue*)**: Ringkasan KPI harian (*Overdue*, *Belum Di-Action*, *Selesai Hari Ini*), tab prioritas, dan antrean eksekusi sebelum *cut-off* 17.00 WIB.
- **Lead Detail & Follow Up**: Upload foto bukti visit asli tanpa watermark web + nama lokasi, **Pipeline History** kronologis dari atas ke bawah, dan **Leads Comment** untuk coaching Supervisor.
- **Monitoring Team**: Hierarki downline, status kehadiran harian (`WFO`/`WFA`/`Leave`), progres *Actioned / Active*, drill-down leads downline (*Read-Only*), dan export **Report XLSX 17 Kolom** (Apache POI).

## Cara Menjalankan dengan Docker
1. Salin `.env.example` menjadi `.env` (jika belum ada):
   ```powershell
   copy .env.example .env
   ```
2. Jalankan seluruh layanan (PostgreSQL + Spring Boot + React/Nginx):
   ```powershell
   docker compose up -d --build
   ```
3. Akses aplikasi di browser:
   - **Frontend Web**: http://localhost:3000
   - **Backend API**: http://localhost:8080/api/v1/health
   - **PostgreSQL**: `localhost:5433` (Database: `mdirect_ddnm`)

## Akun Uji Coba (Auto-Seeded)
| Role | NIK | Password |
| :--- | :--- | :--- |
| RM (`TEST RM`) | `008` | `010101` |
| Supervisor / BM (`TEST BM A/B`) | `007` | `010101` |

## Perintah Maintain Harian
- **Nyalakan**: `docker compose up -d`
- **Matikan**: `docker compose down`
- **Rebuild setelah edit kode**: `docker compose up -d --build`
- **Cek log backend**: `docker compose logs -f backend`

