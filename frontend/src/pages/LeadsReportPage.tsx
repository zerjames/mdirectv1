import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  RotateCcw,
  User as UserIcon,
} from 'lucide-react';
import {
  api,
  formatIDR,
  MasterItem,
  ReportPreviewResponse,
  TeamMember,
  User,
} from '../api';
import { getDateKeyInTimeZone, resolveWorkSchedule } from '../utils/checkInStorage';
import { shiftDateKey } from '../utils/salesPerformance';

interface LeadsReportPageProps {
  scope: 'my' | 'team';
  user: User;
}

type DatePreset = 'all' | '7d' | '30d' | 'mtd' | 'custom';

const DATE_PRESETS: { key: DatePreset; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: '7d', label: '7 Hari' },
  { key: '30d', label: '30 Hari' },
  { key: 'mtd', label: 'Bulan Ini' },
  { key: 'custom', label: 'Custom' },
];

const COLUMNS: { key: string; label: string; align?: 'left' | 'right' | 'center' }[] = [
  { key: 'recordDate', label: 'RecordDate', align: 'center' },
  { key: 'salesAccount', label: 'SalesAccount', align: 'left' },
  { key: 'upline', label: 'Upline', align: 'left' },
  { key: 'referenceNo', label: 'ReferenceNo', align: 'left' },
  { key: 'clientName', label: 'ClientName', align: 'left' },
  { key: 'leadsType', label: 'LeadsType', align: 'left' },
  { key: 'activity', label: 'Activity', align: 'left' },
  { key: 'result', label: 'Result', align: 'left' },
  { key: 'createdDate', label: 'CreatedDate', align: 'center' },
  { key: 'expiredDate', label: 'ExpiredDate', align: 'center' },
  { key: 'closeDate', label: 'CloseDate', align: 'center' },
  { key: 'product', label: 'Product', align: 'left' },
  { key: 'productCategory', label: 'ProductCategory', align: 'left' },
  { key: 'amount', label: 'Amount', align: 'right' },
  { key: 'status', label: 'Status', align: 'center' },
  { key: 'aging', label: 'Aging', align: 'right' },
  { key: 'remarks', label: 'Remarks', align: 'left' },
];

function statusBadgeClass(status: string): string {
  const s = (status || '').trim().toLowerCase();
  if (s === 'closed') return 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]';
  if (s === 'pending') return 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]';
  return 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]';
}

export function LeadsReportPage({ scope, user }: LeadsReportPageProps) {
  const schedule = useMemo(() => resolveWorkSchedule(user, null), [user]);
  const todayKey = useMemo(
    () => getDateKeyInTimeZone(new Date(), schedule.timezone),
    [schedule.timezone]
  );

  const [preset, setPreset] = useState<DatePreset>('mtd');
  const [startDate, setStartDate] = useState<string>(() => `${todayKey.slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState<string>(() => todayKey);
  const [leadTypeId, setLeadTypeId] = useState<string>('');
  const [rmUserId, setRmUserId] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const [size, setSize] = useState<number>(25);

  const [leadTypes, setLeadTypes] = useState<MasterItem[]>([]);
  const [rmOptions, setRmOptions] = useState<TeamMember[]>([]);
  const [loadingOptions, setLoadingOptions] = useState<boolean>(true);

  const [preview, setPreview] = useState<ReportPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(true);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [warning, setWarning] = useState<string>('');

  // Load master lead types and (for team scope) RM dropdown options from PostgreSQL API
  useEffect(() => {
    let cancelled = false;
    setLoadingOptions(true);
    const tasks: Promise<unknown>[] = [
      api.master().then((m) => {
        if (!cancelled) setLeadTypes(m.leadTypes || []);
      }),
    ];
    if (scope === 'team') {
      tasks.push(
        api.monitoringTeam().then((res) => {
          if (cancelled) return;
          const rms = (res.members || []).filter((m) => m.role === 'RM');
          const list = rms.length > 0 ? rms : res.members || [];
          setRmOptions([...list].sort((a, b) => a.name.localeCompare(b.name, 'id')));
        })
      );
    } else {
      setRmOptions([]);
    }
    Promise.allSettled(tasks).finally(() => {
      if (!cancelled) setLoadingOptions(false);
    });
    return () => {
      cancelled = true;
    };
  }, [scope]);

  const activeFilters = useMemo(
    () => ({
      startDate: preset === 'all' ? undefined : startDate || undefined,
      endDate: preset === 'all' ? undefined : endDate || undefined,
      leadTypeId: leadTypeId || undefined,
      rmUserId: scope === 'team' && rmUserId ? rmUserId : undefined,
    }),
    [preset, startDate, endDate, leadTypeId, scope, rmUserId]
  );

  // Fetch paginated preview whenever filters or pagination change
  useEffect(() => {
    let cancelled = false;
    setLoadingPreview(true);
    setError('');
    setWarning('');
    api
      .reportPreview(scope, {
        ...activeFilters,
        page,
        size,
      })
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPreview(null);
          setError(err instanceof Error ? err.message : 'Gagal memuat pratinjau laporan.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [scope, activeFilters, page, size]);

  const applyPreset = useCallback(
    (next: DatePreset) => {
      setPreset(next);
      setPage(0);
      setWarning('');
      setError('');
      if (next === 'all') {
        setStartDate('');
        setEndDate('');
      } else if (next === '7d') {
        setStartDate(shiftDateKey(todayKey, -6));
        setEndDate(todayKey);
      } else if (next === '30d') {
        setStartDate(shiftDateKey(todayKey, -29));
        setEndDate(todayKey);
      } else if (next === 'mtd') {
        setStartDate(`${todayKey.slice(0, 7)}-01`);
        setEndDate(todayKey);
      } else if (next === 'custom') {
        if (!startDate) setStartDate(`${todayKey.slice(0, 7)}-01`);
        if (!endDate) setEndDate(todayKey);
      }
    },
    [todayKey, startDate, endDate]
  );

  const handleResetFilters = useCallback(() => {
    setPreset('mtd');
    setStartDate(`${todayKey.slice(0, 7)}-01`);
    setEndDate(todayKey);
    setLeadTypeId('');
    setRmUserId('');
    setPage(0);
    setWarning('');
    setError('');
  }, [todayKey]);

  const handleDownload = async () => {
    if (!preview || preview.totalRows === 0) {
      setWarning('Tidak ada data yang dapat diunduh pada filter saat ini. Ubah filter terlebih dahulu.');
      return;
    }
    setWarning('');
    setError('');
    setDownloading(true);
    try {
      const result = await api.downloadReport(scope, activeFilters);
      if (!result.downloaded && result.rowCount === 0) {
        setWarning(
          'Tidak ada data leads yang cocok dengan filter yang dipilih. Ubah rentang tanggal atau filter lalu coba lagi.'
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh laporan Excel.');
    } finally {
      setDownloading(false);
    }
  };

  const totalRows = preview?.totalRows ?? 0;
  const totalAmount = preview?.totalAmount ?? 0;
  const totalPages = preview?.totalPages ?? 0;
  const items = preview?.items ?? [];
  const currentPageDisplay = totalPages === 0 ? 0 : page + 1;
  const rangeStart = totalRows === 0 ? 0 : page * size + 1;
  const rangeEnd = totalRows === 0 ? 0 : Math.min(totalRows, page * size + items.length);

  const hasCustomFilter =
    preset !== 'mtd' || leadTypeId !== '' || (scope === 'team' && rmUserId !== '');

  const showPagination = !loadingPreview && totalRows > 0 && totalPages > 1;
  const showPageSizeControl = totalRows > 25 || size !== 25;

  return (
    <div className="space-y-4 min-w-0 max-w-full">
      {/* (a) Panel Filter */}
      <section
        aria-label="Filter laporan leads"
        className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-3.5 min-w-0"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] flex items-center justify-center shrink-0">
              <Filter className="w-4 h-4 text-[#5B2C91]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-[#111827] truncate">
                {scope === 'team' ? 'Filter Team Leads Report' : 'Filter Leads Report'}
              </h2>
              <p className="hidden lg:block text-[11.5px] text-[#6B7280] truncate">
                Sesuaikan periode dan filter untuk meninjau data sebelum mengunduh Excel
              </p>
            </div>
          </div>

          {hasCustomFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-[34px] px-3 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Baris Filter Dropdown: Rentang Tanggal, Jenis Lead, & (khusus Team) Sales / RM */}
        <div
          className={`grid grid-cols-1 ${
            scope === 'team' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          } gap-3 min-w-0`}
        >
          <div className="min-w-0">
            <label htmlFor="report-date-preset" className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
              Rentang Tanggal
            </label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="report-date-preset"
                aria-label="Rentang tanggal"
                value={preset}
                onChange={(e) => applyPreset(e.target.value as DatePreset)}
                className="w-full min-w-0 appearance-none h-[38px] pl-8 pr-8 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none cursor-pointer"
              >
                {DATE_PRESETS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="min-w-0">
            <label htmlFor="report-lead-type" className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
              Jenis Lead
            </label>
            <div className="relative">
              <select
                id="report-lead-type"
                value={leadTypeId}
                disabled={loadingOptions}
                onChange={(e) => {
                  setLeadTypeId(e.target.value);
                  setPage(0);
                }}
                className="w-full min-w-0 appearance-none h-[38px] pl-3 pr-8 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none cursor-pointer"
              >
                <option value="">Semua Jenis Lead</option>
                {leadTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {scope === 'team' && (
            <div className="min-w-0">
              <label htmlFor="report-rm-user" className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Sales / RM
              </label>
              <div className="relative">
                <select
                  id="report-rm-user"
                  value={rmUserId}
                  disabled={loadingOptions}
                  onChange={(e) => {
                    setRmUserId(e.target.value);
                    setPage(0);
                  }}
                  className="w-full min-w-0 appearance-none h-[38px] pl-3 pr-8 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none cursor-pointer"
                >
                  <option value="">Semua RM ({rmOptions.length})</option>
                  {rmOptions.map((rm) => (
                    <option key={rm.userId} value={rm.userId}>
                      {rm.name} ({rm.salesAccount})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}
        </div>

        {/* Input Tanggal Custom: HANYA tampil saat preset Custom dipilih */}
        {preset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0 pt-0.5">
            <div className="min-w-0">
              <label htmlFor="report-start-date" className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Dari Tanggal
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="report-start-date"
                  type="date"
                  value={startDate}
                  max={todayKey}
                  onChange={(e) => {
                    setPreset('custom');
                    setStartDate(e.target.value);
                    setPage(0);
                  }}
                  className="w-full min-w-0 h-[38px] pl-8 pr-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="report-end-date" className="block text-[11.5px] font-medium text-[#4B5563] mb-1">
                Sampai Tanggal
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="report-end-date"
                  type="date"
                  value={endDate}
                  max={todayKey}
                  onChange={(e) => {
                    setPreset('custom');
                    setEndDate(e.target.value);
                    setPage(0);
                  }}
                  className="w-full min-w-0 h-[38px] pl-8 pr-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* (b) Bar Ringkasan + Tombol Download Excel */}
      <section
        aria-label="Ringkasan laporan dan unduh Excel"
        className="bg-white rounded-xl border border-[#E5E7EB] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0"
      >
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4 text-[#5B2C91]" />
          </div>
          <div className="min-w-0">
            <div
              data-testid="report-summary-text"
              className="text-[13.5px] sm:text-[15px] font-bold text-[#111827] tabular-nums break-words"
            >
              {loadingPreview
                ? 'Menghitung ringkasan data...'
                : `${new Intl.NumberFormat('id-ID').format(totalRows)} data · Nilai Pipeline ${formatIDR(totalAmount)}`}
            </div>
            <div className="text-[11.5px] text-[#6B7280]">
              Nilai pipeline mencakup lead aktif dan Closed Won
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
          {!loadingPreview && totalRows === 0 && (
            <span className="text-[11.5px] font-medium text-[#B45309]">
              Belum ada data untuk diunduh
            </span>
          )}
          <button
            type="button"
            disabled={downloading || loadingPreview || totalRows === 0}
            onClick={handleDownload}
            className="h-[40px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors w-full sm:w-auto"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 shrink-0" />
            )}
            <span>{downloading ? 'Menyiapkan Excel...' : 'Download Excel (.xlsx)'}</span>
          </button>
        </div>
      </section>

      {warning && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12.5px] flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
          <span>{warning}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[12.5px] flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* (c) Pratinjau Data: Kartu bersih pada Mobile (< lg), Tabel 17 Kolom pada Desktop (lg+) */}
      <section
        aria-label="Pratinjau data laporan"
        className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden min-w-0 max-w-full"
      >
        <div className="px-4 py-3 border-b border-[#F3F4F6] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[12.5px] font-semibold text-[#374151]">
            Pratinjau Laporan
          </div>
          {showPageSizeControl && (
            <div className="flex items-center gap-2 text-[12px] text-[#6B7280]">
              <label htmlFor="report-page-size" className="shrink-0">
                Baris/halaman
              </label>
              <select
                id="report-page-size"
                value={size}
                onChange={(e) => {
                  setSize(Number(e.target.value) || 25);
                  setPage(0);
                }}
                className="h-[30px] px-2 rounded-md border border-[#D1D5DB] bg-white text-[12px] text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          )}
        </div>

        {loadingPreview ? (
          <div className="py-14 px-4 flex flex-col items-center justify-center gap-2.5 text-[#6B7280]">
            <Loader2 className="w-6 h-6 text-[#5B2C91] animate-spin" />
            <div className="text-[13px] font-medium">Memuat pratinjau laporan...</div>
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center space-y-2.5">
            <div className="w-12 h-12 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-[#5B2C91]" />
            </div>
            <div className="text-[14px] font-bold text-[#111827]">
              Tidak ada data leads pada filter ini
            </div>
            <p className="text-[12.5px] text-[#6B7280] max-w-[420px]">
              {scope === 'team'
                ? 'Ubah rentang tanggal, jenis lead, atau pilihan Sales / RM untuk meninjau data sebelum mengunduh Excel.'
                : 'Ubah rentang tanggal atau jenis lead untuk meninjau data sebelum mengunduh Excel.'}
            </p>
            {hasCustomFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-1 h-[36px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Tampilkan Bulan Ini</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List (< lg) */}
            <div data-testid="report-mobile-cards" className="lg:hidden divide-y divide-[#E5E7EB]">
              {items.map((row, idx) => (
                <article
                  key={`m-${row.referenceNo}-${row.salesAccount}-${idx}`}
                  className="p-3.5 space-y-2 min-w-0"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <h3 className="text-[13.5px] font-bold text-[#111827] truncate">
                        {row.clientName || '-'}
                      </h3>
                      <p className="text-[11.5px] text-[#6B7280] truncate">
                        {row.result || row.product || '-'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 whitespace-nowrap ${statusBadgeClass(
                        row.status
                      )}`}
                    >
                      {row.status || '-'}
                    </span>
                  </div>

                  <div className="text-[14px] font-bold text-[#2D124D] tabular-nums break-words">
                    {formatIDR(row.amount)}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1 border-t border-[#F3F4F6] text-[11.5px] text-[#4B5563]">
                    <span className="inline-flex items-center gap-1 min-w-0 truncate">
                      <UserIcon className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                      <span className="truncate font-medium">{row.salesAccount || '-'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0 tabular-nums text-[#6B7280]">
                      <Calendar className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                      <span>{row.recordDate || row.createdDate || '-'}</span>
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop 17-Column Table (lg+) — untouched structure */}
            <div className="hidden lg:block w-full overflow-x-auto">
              <table className="w-full min-w-[1480px] border-collapse text-left">
                <thead>
                  <tr className="bg-[#FAF8FD] border-b border-[#E5E7EB]">
                    {COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        scope="col"
                        className={`px-3 py-2.5 text-[11.5px] font-bold text-[#2D124D] whitespace-nowrap border-r last:border-r-0 border-[#EFEAF7] ${
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] text-[12px] text-[#111827]">
                  {items.map((row, idx) => (
                    <tr
                      key={`${row.referenceNo}-${row.salesAccount}-${idx}`}
                      className="odd:bg-white even:bg-[#FAFAFC] hover:bg-[#FAF8FD] transition-colors"
                    >
                      <td className="px-3 py-2.5 text-center whitespace-nowrap tabular-nums text-[#374151]">
                        {row.recordDate || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-medium text-[#111827]">
                        {row.salesAccount || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#374151]">
                        {row.upline || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[11.5px] text-[#374151]">
                        {row.referenceNo || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-semibold text-[#111827]">
                        {row.clientName || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#374151]">
                        {row.leadsType || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#374151]">
                        {row.activity || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#374151]">
                        {row.result || '-'}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap tabular-nums text-[#374151]">
                        {row.createdDate || '-'}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap tabular-nums text-[#374151]">
                        {row.expiredDate || '-'}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap tabular-nums text-[#374151]">
                        {row.closeDate || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#111827]">
                        {row.product || '-'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#374151]">
                        {row.productCategory || '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums font-semibold text-[#111827]">
                        {formatIDR(row.amount)}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${statusBadgeClass(
                            row.status
                          )}`}
                        >
                          {row.status || '-'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums text-[#374151]">
                        {row.aging}
                      </td>
                      <td
                        className="px-3 py-2.5 max-w-[260px] truncate text-[#4B5563]"
                        title={row.remarks || ''}
                      >
                        {row.remarks || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination Footer: hanya tampil bila totalPages > 1 dan ada data */}
        {showPagination && (
          <div
            data-testid="report-pagination"
            className="px-4 py-3 border-t border-[#E5E7EB] bg-[#FAFAFC] flex flex-col sm:flex-row items-center justify-between gap-2.5"
          >
            <div className="text-[12px] text-[#4B5563] tabular-nums">
              Menampilkan {rangeStart}–{rangeEnd} dari{' '}
              {new Intl.NumberFormat('id-ID').format(totalRows)} data
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={loadingPreview || page <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="h-[34px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:opacity-45 disabled:cursor-not-allowed text-white text-[12px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>Sebelumnya</span>
              </button>

              <span className="px-2.5 text-[12px] font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                Halaman {currentPageDisplay} dari {totalPages}
              </span>

              <button
                type="button"
                disabled={loadingPreview || page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="h-[34px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:opacity-45 disabled:cursor-not-allowed text-white text-[12px] font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
