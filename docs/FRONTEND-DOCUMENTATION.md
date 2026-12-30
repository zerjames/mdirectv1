# Dokumentasi Frontend — M|Direct Portal (Bank Muamalat Indonesia)

Dokumentasi teknis menyeluruh untuk codebase frontend `frontend/` pada aplikasi **M|Direct Portal** (Branch Leads Management & Activity Reporting Portal).

---

## 1. Arsitektur & Teknologi Frontend

Frontend dibangun sebagai Single-Page Application (SPA) dengan fokus pada kecepatan muat, konsistensi desain korporat Bank Muamalat, dan keterbacaan responsif untuk Desktop (1440px) maupun Mobile (412px, ramah usia 35+).

### Tech Stack
| Komponen | Teknologi | Kegunaan |
|---|---|---|
| UI Framework | **React 18** (`react`, `react-dom`) | Komponen deklaratif & state management berbasis hooks |
| Bahasa | **TypeScript** (`strict: true`) | Keamanan tipe kontrak API dan logika bisnis |
| Build Tool | **Vite 6** (`vite`, `@vitejs/plugin-react`) | Dev server cepat + proxy `/api` & produksi bundle teroptimasi |
| Styling | **Tailwind CSS v3** + PostCSS | Utility-first styling dengan design token Bank Muamalat |
| Ikon | **lucide-react** | Ikon SVG konsisten (**0 emoji** di seluruh UI) |
| Peta Interaktif | **Leaflet** (`leaflet`, OpenStreetMap tiles) | Peta sebaran kunjungan RM geotagged untuk SPV/BM/HQ |
| Hosting Produksi | **Nginx 1.27 Alpine** (`frontend/Dockerfile`, `nginx.conf`) | Menyajikan hasil build statis & reverse-proxy `/api/` ke backend |

### Standar Desain & UI Wajib
- **Palet Warna Korporat**:
  - Background aplikasi: `#F7F8FA`, kartu putih `#FFFFFF`, border `#E5E7EB`
  - Sidebar navigasi: `#2D124D`, item aktif `#4A1E7A` + aksen kiri `3px #C59B48` (emas)
  - Tombol aksi utama: solid `#5B2C91` (hover `#4A1E7A`) teks putih
  - Tombol Sign Out / Keluar: solid `#DC2626` (hover `#B91C1C`) teks putih
- **Aturan Kepatuhan UI**:
  - **0 emoji** di seluruh antarmuka (hanya ikon Lucide dan indikator dot bulat solid).
  - **0 WFA**: mode kehadiran yang valid hanya `WFO`, `WFH`, dan `Cuti` (`Cuti Resmi`).
  - **0 koordinat lat/lon mentah** di tampilan teks UI (hanya tampilkan nama lokasi hasil reverse-geocoding / fallback ramah pembaca; lat/lon hanya dikirim ke API dan link Google Maps).
  - **Database-Centric Master Data**: seluruh dropdown master (Aktivitas, Hasil Aktivitas, Segmen, Produk, Kategori Nasabah, Tipe Cuti, Pengaturan Cut-Off) diambil dinamis dari `GET /api/v1/master`.

### Struktur Folder `frontend/`
```text
frontend/
├── Dockerfile                 # Multi-stage build (Node 22 Alpine -> Nginx 1.27 Alpine)
├── nginx.conf                 # SPA fallback + reverse-proxy /api/ ke backend:8080
├── index.html                 # Entry HTML
├── package.json               # Script build, dev, test:design, test:e2e
├── tailwind.config.js         # Konfigurasi Tailwind CSS
├── tsconfig.json              # TypeScript strict config
├── vite.config.ts             # Konfigurasi Vite & dev proxy
├── tests/                     # Playwright E2E & design regression tests
└── src/
    ├── main.tsx               # Root React mount
    ├── index.css              # Tailwind directives & styling dasar
    ├── App.tsx                # Routing SPA (/dashboard, /my-leads, /monitoring-team, /profile, dll.) & session lifecycle
    ├── api.ts                 # HTTP client terpusat, JWT auth header, 401 handler, & tipe DTO
    ├── components/
    │   ├── Layout.tsx         # Shell Sidebar Desktop, Topbar + User Pill, & Mobile Bottom Navigation Bar
    │   ├── MorningCheckInModal.tsx # Modal check-in pagi wajib (WFO/WFH/Cuti) + reverse geocoding Nominatim
    │   └── VisitMapCard.tsx   # Peta Leaflet sebaran kunjungan RM (khusus SPV/BM/HQ)
    ├── pages/
    │   ├── LoginPage.tsx      # Halaman login Username/Sales Account + quick-fill akun uji lokal
    │   ├── DashboardPage.tsx  # Dashboard RM & Pimpinan (KPI, Rentang Tanggal Global, Grafik, Peta, Downline)
    │   ├── MyLeadsPage.tsx    # Kanban 3-kolom & daftar leads (mode 'my' dan 'downline') + Oper Lead
    │   ├── NewOwnLeadPage.tsx # Form input Own Lead baru berbasis master data PostgreSQL
    │   ├── LeadDetailPage.tsx # Detail prospek, form follow-up (GPS + foto), pipeline kronologis, & coaching comment
    │   ├── MonitoringTeamPage.tsx # Monitoring performa lampu lalu lintas + HQ 2-Level Drill-Down
    │   ├── MyLeavesPage.tsx   # Pengajuan cuti pribadi & persetujuan cuti tim (Leave Requests)
    │   └── ProfilePage.tsx    # Halaman Profile & Upline (/profile) dengan rantai hierarki dinamis
    └── utils/
        ├── checkInStorage.ts  # Helper tanggal/jam WIB, cache check-in harian, & sanitasi nama lokasi
        ├── leadOutcome.ts     # Klasifikasi hasil Closed (Won vs Lost vs Closed By System)
        ├── leadPriority.ts    # Skor prioritas nasabah (Muamalat Prioritas, Overdue, Tenggat)
        └── salesPerformance.ts # Aturan klasifikasi lampu lalu lintas Merah/Kuning/Hijau/Cuti & sorting
```

---

## 2. Daftar Halaman & Komponen Utama

### Komponen Shell & Shared
- **`Layout.tsx`**
  - Menyediakan **Desktop Sidebar (`#2D124D`)**, **Topbar** dengan pill profil pengguna yang dapat diklik langsung ke `/profile` serta tombol **Sign Out (`#DC2626`)**, dan **Mobile Bottom Navigation Bar** 4 menu utama (ramah ibu jari).
  - Menampilkan badge real-time jumlah active leads pada menu `My Leads` (disembunyikan jika `0`).
- **`MorningCheckInModal.tsx`**
  - Muncul otomatis saat pengguna belum memiliki catatan absensi hari ini (berdasarkan `GET /api/v1/attendance/today`).
  - Mendukung pilihan **WFO**, **WFH**, atau pintasan menuju **Ajukan Cuti / Izin** (`/my-leaves`).
  - Mengambil lokasi via HTML5 Geolocation dan melakukan reverse-geocoding via Nominatim (`zoom=18&addressdetails=1&namedetails=1`) dengan prioritas nama gedung/POI tanpa menampilkan koordinat mentah.
- **`VisitMapCard.tsx`**
  - Komponen peta interaktif berbasis **Leaflet** khusus pimpinan (SPV/BM/HQ) pada Dashboard.
  - Hanya memetakan aktivitas kunjungan berstatus **Pending** dan **Closed** (tanpa Open) sesuai Rentang Tanggal Global Dashboard.
  - Mendukung filter bertingkat Cabang/BM → RM, mode cluster cabang untuk multi-cabang/HQ, panel detail kunjungan terpilih, thumbnail foto kunjungan (dengan refresh otomatis bila URL presigned kedaluwarsa), dan tautan Google Maps.

### Halaman Aplikasi (`src/pages/`)
| Route | File | Fungsi Utama |
|---|---|---|
| `/` | `LoginPage.tsx` | Autentikasi menggunakan Username atau Sales Account (`POST /api/v1/auth/login`), penyimpanan JWT di `localStorage`, serta panel bantu pengisian cepat akun lokal. |
| `/dashboard` | `DashboardPage.tsx` | **Mode RM**: KPI harian, Average Call & Visit, tren aktivitas, donut pipeline, grafik Pipeline vs Closing per produk, dan daftar Prioritas Nasabah Multi-Produk (Muamalat Prioritas & Overdue). **Mode Pimpinan (SPV/BM/HQ)**: Kehadiran tim, Rentang Tanggal Global (`7 Hari`, `14 Hari`, `30 Hari`, `Bulan Ini`, `Custom`) yang menyinkronkan KPI, grafik tren, Peta Visit, dan kartu **Ringkasan Downline Cabang** berurutan Merah → Kuning → Hijau → Cuti dengan tombol `Buka Tabel Lengkap ->`. |
| `/my-leads`, `/monitoring-team/:memberKey` | `MyLeadsPage.tsx` | Papan Kanban 3 tahap (**Open**, **Pending**, **Closed**) dengan pencarian, quick filter (`Perlu Follow Up`, `Muamalat Prioritas`, `Overdue`), grouping (`Tipe Lead`, `Segmen`, `Produk`), dukungan tampilan tab/swipe di mobile, dan fitur **Oper Lead (Reassign)** khusus supervisor. |
| `/my-leads/new` | `NewOwnLeadPage.tsx` | Form pembuatan prospek baru (`OWN_LEAD`) dengan seluruh dropdown (Kategori Nasabah, Segmen, Produk) dimuat dinamis dari PostgreSQL master data. |
| `/leads/:leadId` | `LeadDetailPage.tsx` | Detail lengkap nasabah, form Follow Up dengan auto-geotag & upload foto untuk aktivitas tatap muka (`requiresGeotag === true`), penguncian follow-up saat Overdue/Expired, riwayat pipeline kronologis **atas-ke-bawah (terlama → terbaru)**, fitur Oper Lead, dan kolom Komentar Coaching Supervisor. |
| `/monitoring-team` | `MonitoringTeamPage.tsx` | Monitoring performa tim berbasis indikator **Lampu Lalu Lintas** dengan filter rentang tanggal, chip filter status dinamis, dan pencarian. **Khusus HQ (`demo.hq1`) menerapkan 2-Level Drill-Down**: **Level 1** menampilkan daftar **Kepala Cabang / BM** (4 kolom bersih: Kepala Cabang/Unit, Sebaran Status RM 1 baris rapi, Closing Tim Won + leads aktif, tombol `Lihat Tim Sales ->` — tanpa target Call/Visit pribadi untuk BM); **Level 2** menampilkan daftar RM di bawah Kepala Cabang terpilih lengkap dengan tombol `Kembali ke Daftar Kepala Cabang`, filter Merah/Kuning/Hijau/Cuti, tabel 7 kolom desktop (mini progress bar), kartu 412px beraksen kiri 4px, dan tombol `Lihat Leads ->`. Akun **SPV/BM (`demo.head1`)** langsung menampilkan RM bawahannya. |
| `/my-leaves`, `/leave-requests` | `MyLeavesPage.tsx` | Pengajuan cuti/izin pribadi (`POST /api/v1/leaves`) serta tab **Leave Requests** bagi approver/pimpinan untuk menyetujui atau menolak permohonan cuti tim (`POST /api/v1/leaves/:id/decision`). |
| `/profile` | `ProfilePage.tsx` | Halaman identitas akun (Hero Card dengan aksen `#2D124D`/`#C59B48`, avatar inisial 56x56, status kehadiran hari ini), kartu `1. INFORMASI AKUN & UNIT KERJA` (`Data Terkunci HRIS`, target `10 Call · 2 Visit / hr` khusus RM — non-RM menampilkan peran monitoring), `Sesi & Keamanan Akun`, dan kartu `2. STRUKTUR HIERARKI & UPLINE` dinamis berbasis `uplineChain` (Kantor Pusat/RH → Upline Langsung → Anda Saat Ini). |

---

## 3. Ringkasan Aturan Bisnis

1. **Patokan Performa Harian Sales/RM (`salesPerformance.ts` & `TeamService.java`)**
   - Patokan harian khusus RM: **Average Call ≥ 10/hari** dan **Average Visit ≥ 2/hari** dihitung terhadap hari kerja aktif (`rangeDays - cutiDays`) dalam rentang tanggal yang dipilih.
   - Aktivitas bertipe tatap muka (`requiresGeotag === true`, seperti Visit, Joint Visit, Event, Akad, PKS, Document Pick Up) dihitung sebagai **Visit**; aktivitas non-geotag (Call, Follow Up Tele, Service Call, dll.) dihitung sebagai **Call**.
   - **Kepala Cabang (SPV/BM) & HQ** tidak dibebani target Call/Visit pribadi.

2. **Klasifikasi Lampu Lalu Lintas & Urutan Prioritas**
   | Status | Kriteria | Warna Token | Keterangan |
   |---|---|---|---|
   | **Merah** (`RED`) | Tidak cuti, `avgCall < 10` **DAN** `avgVisit < 2` | `bg #FEE2E2` · `border #FECACA` · `text #DC2626` | Sublabel: `Call & Visit Kurang` |
   | **Kuning** (`YELLOW`) | Tidak cuti, **salah satu** patokan tercapai | `bg #FEF3C7` · `border #FDE68A` · `text #B45309` | Metrik Call & Visit diwarnai terpisah (hijau jika tercapai, amber jika kurang) + sublabel `Visit Kurang` / `Call Kurang` |
   | **Hijau** (`GREEN`) | Tidak cuti, `avgCall >= 10` **DAN** `avgVisit >= 2` | `bg #DCFCE7` · `border #BBF7D0` · `text #15803D` | Sublabel: `Target Tercapai` |
   | **Cuti** (`CUTI`) | Sedang cuti resmi/approved (atau seluruh hari rentang cuti) | `bg #F3F4F6` · `border #E5E7EB` · `text #4B5563` | Netral, **dikecualikan** dan tidak diberi status Merah |
   - **Urutan default wajib**: `Merah` paling atas → `Kuning` → `Hijau` → `Cuti`. Di dalam kelompok `Merah` dan `Kuning`, RM diurutkan dari capaian terendah `(avgCall/10 + avgVisit/2)` naik ke atas agar supervisor segera melihat tim yang paling membutuhkan coaching.

3. **Auto-Close Overdue & Penguncian Follow-Up (`leadPriority.ts`, `LeadDetailPage.tsx`)**
   - Lead dengan `dueDate < hari ini (WIB)` dan status belum Closed ditandai **Overdue**; form follow-up terkunci (read-only) untuk mencegah input di luar SLA.
   - Job backend menutup otomatis lead yang melewati masa berlaku menjadi status `CLOSED_BY_SYSTEM`.
   - Pada Dashboard Donut Pipeline, `CLOSED_BY_SYSTEM` digolongkan bersama kategori **Overdue** dan **tidak pernah** dihitung sebagai Closing Won.

4. **Closed Won vs Closed Lost (`leadOutcome.ts` & `TeamRepository.java`)**
   - Kolom **Closing** di Monitoring Team, KPI **Realisasi Closing**, dan grafik **Pipeline vs Closing per Produk** **hanya menghitung Closed Won** (seperti `CLOSING_PRODUK`, `BOOKING_PEMBIAYAAN`, `AKAD_PKS`, `PENDAFTARAN_PKS_BERHASIL`, `KBIH_SUBMIT_FORM`, `DEMO-SOLD`).
   - Status batal/tidak tertarik/tidak eligible/nomor invalid/tidak bisa dihubungi saat closing serta `CLOSED_BY_SYSTEM` dikecualikan dari angka Closing Won.

5. **Oper Lead (Reassign) & Hierarki Organisasi**
   - Supervisor/BM dan HQ hanya dapat memindahkan (oper) lead ke RM aktif dengan penempatan utama yang berada di dalam cakupan hierarki posisi atau unit monitoring mereka (`GET /api/v1/team/rms` & `POST /api/v1/leads/:id/reassign`).
   - Setiap pemindahan lead dicatat sebagai event `LEAD_REASSIGNED` di riwayat pipeline kronologis.
   - Persetujuan cuti mengikuti pemegang aktif kursi approver yang tersimpan saat pengajuan dibuat; HQ bersifat monitoring (bukan approver langsung kecuali memegang kursi approver).

---

## 4. Ringkasan Endpoint API (`frontend/src/api.ts`)

Semua request selain login menyertakan header `Authorization: Bearer <token>`. Respons `401 Unauthorized` otomatis menghapus token dan memicu event `mdirect:session-expired` untuk kembali ke halaman login.

| Fungsi di `api.ts` | Method & Endpoint | Kegunaan |
|---|---|---|
| `api.login(identifier, password)` | `POST /api/v1/auth/login` | Login & ambil JWT + profil user (termasuk `uplineChain`) |
| `api.logout()` | `POST /api/v1/auth/logout` | Mengakhiri sesi JWT aktif di backend |
| `api.me()` | `GET /api/v1/auth/me` | Mengambil profil pengguna aktif, peran, kehadiran hari ini, & `uplineChain` |
| `api.master()` | `GET /api/v1/master` | Master dropdown dinamis (aktivitas, hasil, segmen, produk, cuti, settings) |
| `api.todayAttendance()` | `GET /api/v1/attendance/today` | Status check-in hari ini (WIB) |
| `api.checkIn(workMode)` | `POST /api/v1/attendance/check-in` | Simpan check-in `WFO` / `WFH` |
| `api.myLeaves()` | `GET /api/v1/leaves/my` | Daftar pengajuan cuti pribadi |
| `api.teamLeaveApprovals()` | `GET /api/v1/leaves/approvals` | Daftar permohonan cuti tim dalam cakupan monitoring/approval |
| `api.submitLeave(payload)` | `POST /api/v1/leaves` | Mengajukan cuti/izin baru |
| `api.decideLeave(leaveId, decision)` | `POST /api/v1/leaves/:leaveId/decision` | Menyetujui (`APPROVED`) atau menolak (`REJECTED`) cuti |
| `api.dashboardSummary({ startDate, endDate })` | `GET /api/v1/dashboard/summary` | Ringkasan KPI, avg Call/Visit, dan tren harian sesuai rentang tanggal |
| `api.myLeads({ status, ref, client, scope })` | `GET /api/v1/leads` | Daftar leads pribadi (`scope=my`) atau seluruh tim (`scope=team`) |
| `api.followUpQueue()` | `GET /api/v1/leads/follow-up` | Antrean follow-up harian |
| `api.createLead(payload)` | `POST /api/v1/leads` | Membuat Own Lead baru |
| `api.leadDetail(leadId)` | `GET /api/v1/leads/:leadId` | Detail lead, `canEdit`, `canReassign`, aktivitas, event pipeline, & komentar |
| `api.submitFollowUp(leadId, formData)` | `POST /api/v1/leads/:leadId/follow-up` | Kirim follow-up multipart (termasuk foto & geotag lat/lng) |
| `api.reassignLead(leadId, payload)` | `POST /api/v1/leads/:leadId/reassign` | Oper lead ke RM lain dalam cakupan |
| `api.addComment(leadId, commentText)` | `POST /api/v1/leads/:leadId/comments` | Tambah komentar coaching supervisor |
| `api.monitoringTeam({ startDate, endDate })` | `GET /api/v1/team` | Data anggota tim beserta `avgCallPerDay`, `avgVisitPerDay`, `closedWonCount`, `onLeave`, & `performanceStatus` |
| `api.assignableRms(excludeUserId)` | `GET /api/v1/team/rms` | Daftar RM tujuan oper lead yang valid |
| `api.downlineLeads(memberKey, params)` | `GET /api/v1/team/:memberKey/leads` | Daftar leads milik satu anggota tim |
| `api.teamVisits({ startDate, endDate })` | `GET /api/v1/team/visits` | Titik kunjungan geotagged untuk Peta Visit Leaflet |
| `api.downloadReport(scope)` | `GET /api/v1/reports/export?scope=my\|team` | Unduh laporan Excel (`.xlsx`) native 17 kolom |

---

## 5. Akun Demo Lokal & Panduan Build / Docker

### Akun Uji Coba Lokal (Environment Development)
Pada database lokal yang memakai data demo (password default lokal mengikuti `MDIRECT_DEMO_PASSWORD`, mis. `010101` pada lingkungan demo lokal):

| Peran | Username | Sales Account | Unit / Cabang | Cakupan |
|---|---|---|---|---|
| **RM** | `demo.sales1` | `DEMO-SALES-1` | Demo Cabang A | Leads pribadi, check-in, cuti, 3-level upline (`Demo Pusat Satu → Demo Kepala Cabang A → Demo Sales Satu`) |
| **RM** | `demo.sales2` | `DEMO-SALES-2` | Demo Cabang B | Leads pribadi Cabang B (termasuk sampel Closed Won) |
| **RM** | `demo.sales3` | `DEMO-SALES-3` | Demo Cabang A | RM kedua di bawah Kepala Cabang A |
| **RM** | `demo.sales4` | `DEMO-SALES-4` | Demo Cabang B | RM kedua di bawah Kepala Cabang B |
| **SPV / BM** | `demo.head1` | `DEMO-HEAD-1` | Demo Cabang A | Monitoring langsung RM Cabang A, approval cuti, peta visit cabang, 2-level upline |
| **SPV / BM** | `demo.head2` | `DEMO-HEAD-2` | Demo Cabang B | Monitoring langsung RM Cabang B |
| **HQ** | `demo.hq1` | `DEMO-HQ-1` | Demo Kantor Pusat | Monitoring 2-Level Drill-Down (Level 1 Kepala Cabang → Level 2 RM), Peta Visit multi-cabang, posisi puncak hierarki |

> **Catatan**: Instalasi produksi baru dengan master seed (`init_seed.sql`) tidak membuat akun demo secara otomatis; akun operasional dan penempatan posisi disediakan melalui data HRIS/administrasi.

### Panduan Build & Jalankan

#### Pengembangan Lokal Frontend (Vite Dev Server)
```powershell
cd frontend
npm install
npm run dev
```

#### Cek TypeScript & Build Produksi Frontend
```powershell
cd frontend
npm run build
```
Pastikan `tsc && vite build` selesai dengan **0 TypeScript errors**.

#### Menjalankan & Rebuild Stack Docker
Dari direktori root `mdirectv1/`:
```powershell
# Jalankan seluruh stack lokal pertama kali
docker compose --profile local-db up -d --wait db
docker compose run --rm flyway migrate
docker compose run --rm seed
docker compose --profile app up -d --build

# Rebuild cepat setelah perubahan frontend saja
docker compose --profile local-db --profile app up -d --build --no-deps frontend

# Rebuild cepat setelah perubahan backend & frontend
docker compose --profile local-db --profile app up -d --build --no-deps backend frontend
```
Setelah berjalan, aplikasi dapat diakses di `http://localhost:3000/` (frontend Nginx) dan `http://localhost:8080/swagger-ui/index.html` (Swagger API docs).
