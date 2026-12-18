export interface ActivityOption {
  name: string;
  requiresGeotag: boolean;
}

export interface ActivityResultOption {
  name: string;
  status: 'Open' | 'Pending' | 'Closed';
}

// 15 Official Activities from https://app.muamalatdirect.com/ & PRD Slide 38
export const ACTIVITIES: ActivityOption[] = [
  { name: 'Event', requiresGeotag: true },
  { name: 'Training', requiresGeotag: true },
  { name: 'Joint Visit', requiresGeotag: true },
  { name: 'Follow Up Flow Rate', requiresGeotag: false },
  { name: 'Follow Up TELE', requiresGeotag: false },
  { name: 'Proses PKS', requiresGeotag: true },
  { name: 'Service Walk in Customer', requiresGeotag: true },
  { name: 'Engagement Developer', requiresGeotag: true },
  { name: 'Service Call', requiresGeotag: false },
  { name: 'Visit', requiresGeotag: true },
  { name: 'Rencana', requiresGeotag: false },
  { name: 'Akad Pembiayaan', requiresGeotag: true },
  { name: 'Call', requiresGeotag: false },
  { name: 'Document Pick Up', requiresGeotag: true },
  { name: 'Making Proposal', requiresGeotag: false },
];

// 37 Official Global Activity Results from https://app.muamalatdirect.com/ & PRD Slides 39-40
export const ACTIVITY_RESULTS: ActivityResultOption[] = [
  // [ OPEN ]
  { name: 'Nasabah Sibuk', status: 'Open' },
  { name: 'RENCANA', status: 'Open' },
  { name: 'Telepon Sibuk', status: 'Open' },
  { name: 'Telepon tidak diangkat', status: 'Open' },
  // [ PENDING ]
  { name: 'Akad Pembiayaan', status: 'Pending' },
  { name: 'Buat Janji Visit', status: 'Pending' },
  { name: 'KBIH/PIHK-Cek PKS Program aktif', status: 'Pending' },
  { name: 'KBIH/PIHK-Kirim Surat Penawaran Prog. Taktikal', status: 'Pending' },
  { name: 'Kebutuhan nasabah teridentifikasi', status: 'Pending' },
  { name: 'Minta dihubungi lagi nanti', status: 'Pending' },
  { name: 'Nasabah Harus di Visit', status: 'Pending' },
  { name: 'Pikir-pikir dulu', status: 'Pending' },
  { name: 'Proses Diskusi Internal', status: 'Pending' },
  { name: 'Proses Pembiayaan', status: 'Pending' },
  { name: 'Tanya keluarga dulu', status: 'Pending' },
  // [ CLOSED ]
  { name: 'Akad PKS', status: 'Closed' },
  { name: 'Booking Pembiayaan', status: 'Closed' },
  { name: 'Closing Produk', status: 'Closed' },
  { name: 'Closing Referal Product', status: 'Closed' },
  { name: 'Closing tp menunggu approval', status: 'Closed' },
  { name: 'Follow Up CIF Unclean Selesai', status: 'Closed' },
  { name: 'KBIH/PIHK-Submit Form Keikutsertaan Prog.Taktikal', status: 'Closed' },
  { name: 'Nasabah sudah punya produk', status: 'Closed' },
  { name: 'Nasabah tidak eligible leads', status: 'Closed' },
  { name: 'Nasabah tidak Tertarik', status: 'Closed' },
  { name: 'Nomor Invalid/tulalit', status: 'Closed' },
  { name: 'Out Of Coverage Area', status: 'Closed' },
  { name: 'Pendaftaran PKS berhasil', status: 'Closed' },
  { name: 'Presentasi Produk', status: 'Closed' },
  { name: 'Sales Clinic Cabang', status: 'Closed' },
  { name: 'Service Call/ Greetings Call', status: 'Closed' },
  { name: 'Telepon Salah Sambung', status: 'Closed' },
  { name: 'Tidak bisa dihubungi saat closing', status: 'Closed' },
  { name: 'Tidak tertarik - Ingin Produk lain saja', status: 'Closed' },
  { name: 'Tidak tertarik - Plafon Kecil', status: 'Closed' },
  { name: 'Tidak tertarik - Sudah Porsi', status: 'Closed' },
  { name: 'Tidak tertarik - Tenor Pendek', status: 'Closed' },
];

// 13 Official Segments
export const SEGMENTS: string[] = [
  'BPR/BPRS/LKS',
  'PENDIDIKAN',
  'PIHK/TRAVEL',
  'PAYROLL (PERUSAHAAN)',
  'KESEHATAN',
  'DEVELOPER',
  'PROPERTY AGENT',
  'SATKER',
  'LEMBAGA NEGARA',
  'BUMN',
  'ISLAMIC ECOSYSTEM',
  'LEADS HO',
  'OTHERS',
];

// 10 Official Products
export const PRODUCTS: string[] = [
  'FUNDING',
  'CONSUMER',
  'SME',
  'PORSI HAJI',
  'MUAMALAT PRIORITAS',
  'BANCASSURANCE',
  'WEALTH',
  'CMS',
  'E-CHANNEL',
  'OTHERS',
];
