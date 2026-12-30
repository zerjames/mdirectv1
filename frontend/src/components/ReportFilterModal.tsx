import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Calendar, Download, FileSpreadsheet, X } from 'lucide-react';
import { api, MasterItem, TeamMember } from '../api';
import { getWibDateKey } from '../utils/checkInStorage';
import { shiftDateKey } from '../utils/salesPerformance';

interface ReportFilterModalProps {
  scope: 'my' | 'team';
  onClose: () => void;
}

type DatePreset = 'all' | '7d' | '30d' | 'mtd' | 'custom';

export function ReportFilterModal({ scope, onClose }: ReportFilterModalProps) {
  const todayKey = useMemo(() => getWibDateKey(new Date()), []);
  const [preset, setPreset] = useState<DatePreset>('mtd');
  const [startDate, setStartDate] = useState<string>(() => `${getWibDateKey(new Date()).slice(0, 7)}-01`);
  const [endDate, setEndDate] = useState<string>(() => getWibDateKey(new Date()));
  const [leadTypeId, setLeadTypeId] = useState<string>('');
  const [rmUserId, setRmUserId] = useState<string>('');

  const [leadTypes, setLeadTypes] = useState<MasterItem[]>([]);
  const [rmOptions, setRmOptions] = useState<TeamMember[]>([]);
  const [loadingOptions, setLoadingOptions] = useState<boolean>(true);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [warning, setWarning] = useState<string>('');
  const [error, setError] = useState<string>('');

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
    }
    Promise.allSettled(tasks).finally(() => {
      if (!cancelled) setLoadingOptions(false);
    });
    return () => {
      cancelled = true;
    };
  }, [scope]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !downloading) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [downloading, onClose]);

  function applyPreset(next: DatePreset) {
    setPreset(next);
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
    }
  }

  async function handleDownload(e: React.FormEvent) {
    e.preventDefault();
    setWarning('');
    setError('');
    setDownloading(true);
    try {
      const result = await api.downloadReport(scope, {
        startDate: preset === 'all' ? undefined : startDate || undefined,
        endDate: preset === 'all' ? undefined : endDate || undefined,
        leadTypeId: leadTypeId || undefined,
        rmUserId: scope === 'team' && rmUserId ? rmUserId : undefined,
      });
      if (!result.downloaded && result.rowCount === 0) {
        setWarning(
          'Tidak ada data leads yang cocok dengan filter yang dipilih. Ubah rentang tanggal atau filter lalu coba lagi.'
        );
        return;
      }
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh laporan Excel.');
    } finally {
      setDownloading(false);
    }
  }

  const title = scope === 'team' ? 'Unduh Team Leads Report' : 'Unduh Leads Report';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-filter-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/45"
        onClick={() => {
          if (!downloading) onClose();
        }}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-[440px] bg-white rounded-xl border border-[#E5E7EB] shadow-2xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-[#5B2C91]" />
            </div>
            <div className="min-w-0">
              <h2 id="report-filter-title" className="text-[14.5px] font-bold text-[#111827] truncate">
                {title}
              </h2>
              <p className="text-[11.5px] text-[#6B7280] truncate">Format XLSX standar 17 kolom</p>
            </div>
          </div>
          <button
            type="button"
            disabled={downloading}
            onClick={onClose}
            aria-label="Tutup modal filter laporan"
            className="w-8 h-8 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:text-[#111827] hover:bg-[#F9FAFB] inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleDownload} className="p-4 space-y-4">
          {warning && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[12px] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <span>{warning}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[12px] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Rentang Tanggal */}
          <div className="space-y-2">
            <label className="block text-[12px] font-semibold text-[#374151]">Rentang Tanggal</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { key: 'all', label: 'Semua' },
                  { key: '7d', label: '7 Hari' },
                  { key: '30d', label: '30 Hari' },
                  { key: 'mtd', label: 'Bulan Ini' },
                ] as const
              ).map((opt) => {
                const active = preset === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => applyPreset(opt.key)}
                    className={`h-[32px] px-2 rounded-lg text-[11.5px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#5B2C91] text-white'
                        : 'bg-white border border-[#D1D5DB] text-[#374151] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div>
                <label htmlFor="report-start-date" className="block text-[11px] text-[#6B7280] mb-1">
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
                      setWarning('');
                    }}
                    className="w-full h-[36px] pl-8 pr-2 rounded-lg border border-[#D1D5DB] bg-white text-[12px] text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="report-end-date" className="block text-[11px] text-[#6B7280] mb-1">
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
                      setWarning('');
                    }}
                    className="w-full h-[36px] pl-8 pr-2 rounded-lg border border-[#D1D5DB] bg-white text-[12px] text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Jenis Lead */}
          <div className="space-y-1">
            <label htmlFor="report-lead-type" className="block text-[12px] font-semibold text-[#374151]">
              Jenis Lead
            </label>
            <select
              id="report-lead-type"
              value={leadTypeId}
              disabled={loadingOptions}
              onChange={(e) => {
                setLeadTypeId(e.target.value);
                setWarning('');
              }}
              className="w-full h-[38px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
            >
              <option value="">Semua Jenis Lead</option>
              {leadTypes.map((lt) => (
                <option key={lt.id} value={lt.id}>
                  {lt.name}
                </option>
              ))}
            </select>
          </div>

          {/* Pilihan RM (khusus Team Leads Report) */}
          {scope === 'team' && (
            <div className="space-y-1">
              <label htmlFor="report-rm-user" className="block text-[12px] font-semibold text-[#374151]">
                Sales / RM
              </label>
              <select
                id="report-rm-user"
                value={rmUserId}
                disabled={loadingOptions}
                onChange={(e) => {
                  setRmUserId(e.target.value);
                  setWarning('');
                }}
                className="w-full h-[38px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
              >
                <option value="">Semua RM ({rmOptions.length})</option>
                {rmOptions.map((rm) => (
                  <option key={rm.userId} value={rm.userId}>
                    {rm.name} ({rm.salesAccount})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="pt-2 border-t border-[#F3F4F6] flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={onClose}
              className="h-[36px] px-3.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-[12.5px] font-semibold transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={downloading}
              className="h-[36px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:opacity-60 text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{downloading ? 'Menyiapkan...' : 'Unduh Excel (.xlsx)'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
