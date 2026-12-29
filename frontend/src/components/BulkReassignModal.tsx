import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';
import { api, AssignableRm } from '../api';

export interface BulkReassignSourceRm {
  userId: string;
  name: string;
  salesAccount: string;
  unitId?: string | null;
  unitName?: string | null;
  activeCount: number;
}

interface BulkReassignModalProps {
  sourceRm: BulkReassignSourceRm;
  onClose: () => void;
  onSuccess: (message: string, movedCount: number) => void;
}

function formatAttendanceSuffix(raw?: string | null): string {
  if (!raw) return '';
  const v = raw.trim().toLowerCase();
  if (v === 'cuti' || v === 'leave') return ' · Cuti';
  if (v === 'wfo') return ' · WFO';
  if (v === 'wfh') return ' · WFH';
  return '';
}

export function BulkReassignModal({ sourceRm, onClose, onSuccess }: BulkReassignModalProps) {
  const [rmOptions, setRmOptions] = useState<AssignableRm[]>([]);
  const [loadingRms, setLoadingRms] = useState(true);
  const [targetUserId, setTargetUserId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingRms(true);
    setError('');
    api
      .assignableRms(sourceRm.userId)
      .then((list) => {
        if (!active) return;
        setRmOptions(list.filter((rm) => rm.userId !== sourceRm.userId));
      })
      .catch((err: unknown) => {
        if (!active) return;
        setRmOptions([]);
        setError(err instanceof Error ? err.message : 'Gagal memuat daftar RM tujuan.');
      })
      .finally(() => {
        if (active) setLoadingRms(false);
      });
    return () => {
      active = false;
    };
  }, [sourceRm.userId]);

  const sortedOptions = useMemo(() => {
    return [...rmOptions].sort((a, b) => {
      const aSameUnit =
        (sourceRm.unitId && a.unitId === sourceRm.unitId) ||
        (sourceRm.unitName && a.unitName === sourceRm.unitName)
          ? 0
          : 1;
      const bSameUnit =
        (sourceRm.unitId && b.unitId === sourceRm.unitId) ||
        (sourceRm.unitName && b.unitName === sourceRm.unitName)
          ? 0
          : 1;
      if (aSameUnit !== bSameUnit) return aSameUnit - bSameUnit;
      const aOnLeave = ['cuti', 'leave'].includes((a.attendanceToday || '').trim().toLowerCase()) ? 1 : 0;
      const bOnLeave = ['cuti', 'leave'].includes((b.attendanceToday || '').trim().toLowerCase()) ? 1 : 0;
      if (aOnLeave !== bOnLeave) return aOnLeave - bOnLeave;
      return a.name.localeCompare(b.name, 'id');
    });
  }, [rmOptions, sourceRm.unitId, sourceRm.unitName]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!targetUserId) {
      setError('Silakan pilih akun RM tujuan terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.reassignBulkLeads({
        sourceUserId: sourceRm.userId,
        targetUserId,
        reason: reason.trim() || undefined,
      });
      onSuccess(
        `${res.message}. Riwayat pemindahan otomatis tercatat pada Pipeline History.`,
        res.movedCount
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memindahkan seluruh lead aktif.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-xl"
      >
        <div className="h-[52px] px-5 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ArrowRightLeft className="w-4 h-4 text-[#5B2C91] shrink-0" />
            <span className="text-[13.5px] font-bold text-[#111827] truncate">
              Oper Semua Lead Aktif
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!submitting) onClose();
            }}
            aria-label="Tutup modal"
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-1 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#111827] text-[13.5px] truncate">{sourceRm.name}</span>
              <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] border border-[#D1D5DB] text-[10.5px] font-semibold text-[#4B5563] shrink-0">
                Cuti
              </span>
            </div>
            <div className="text-[#6B7280]">
              {sourceRm.salesAccount}
              {sourceRm.unitName ? ` · ${sourceRm.unitName}` : ''}
            </div>
            <div className="pt-1 text-[#374151] tabular-nums">
              Jumlah lead aktif (Open &amp; Pending) yang akan dipindahkan:{' '}
              <strong className="text-[#5B2C91]">{sourceRm.activeCount} leads</strong>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[12px] font-medium text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="bulk-reassign-rm" className="block text-[12px] font-medium text-[#374151] mb-1">
              RM Tujuan *
            </label>
            <select
              id="bulk-reassign-rm"
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              disabled={loadingRms || submitting || sortedOptions.length === 0}
              required
              className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white disabled:bg-[#F9FAFB] disabled:text-[#6B7280] text-[13px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
            >
              <option value="">
                {loadingRms
                  ? 'Memuat daftar RM...'
                  : sortedOptions.length === 0
                  ? 'Tidak ada akun RM tujuan dalam cakupan'
                  : '-- Pilih akun RM tujuan --'}
              </option>
              {sortedOptions.map((rm) => (
                <option key={rm.userId} value={rm.userId}>
                  {rm.name} ({rm.salesAccount})
                  {rm.unitName ? ` — ${rm.unitName}` : ''}
                  {formatAttendanceSuffix(rm.attendanceToday)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bulk-reassign-reason" className="block text-[12px] font-medium text-[#374151] mb-1">
              Alasan Pemindahan (Opsional)
            </label>
            <textarea
              id="bulk-reassign-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
              maxLength={500}
              placeholder="Contoh: Pengalihan sementara selama RM sedang cuti resmi..."
              className="w-full p-2.5 rounded-lg border border-[#D1D5DB] disabled:bg-[#F9FAFB] text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#5B2C91] focus:outline-none"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#FAFAFC] border-t border-[#F3F4F6] flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="min-h-[42px] sm:min-h-0 sm:h-[38px] px-4 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[13px] font-semibold text-[#374151] transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || !targetUserId || sourceRm.activeCount === 0}
            className="min-h-[42px] sm:min-h-0 sm:h-[38px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
          >
            <ArrowRightLeft className="w-4 h-4 shrink-0" />
            <span>{submitting ? 'Memindahkan...' : 'Oper Semua Lead Aktif'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
