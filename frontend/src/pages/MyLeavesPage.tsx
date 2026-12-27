import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Calendar, CheckCircle2, Clock, Info, XCircle, CalendarCheck } from 'lucide-react';
import { api, formatDateID, formatDateTimeID, LeaveRequest, MasterItem, User } from '../api';
import { getWibDateKey } from '../utils/checkInStorage';

interface MyLeavesPageProps {
  user: User;
  initialTab?: 'my' | 'approvals';
  onBack: () => void;
  onAttendanceRefresh?: () => void;
}

export function MyLeavesPage({
  user,
  initialTab = 'my',
  onBack,
  onAttendanceRefresh,
}: MyLeavesPageProps) {
  const isSpv = Boolean(user.canMonitorTeam || user.role === 'SPV' || user.role === 'HQ');
  const todayWib = getWibDateKey();

  const [tab, setTab] = useState<'my' | 'approvals'>(isSpv && initialTab === 'approvals' ? 'approvals' : 'my');
  const [leaveTypes, setLeaveTypes] = useState<MasterItem[]>([]);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(todayWib);
  const [endDate, setEndDate] = useState(todayWib);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [myLeaves, setMyLeaves] = useState<LeaveRequest[]>([]);
  const [teamApprovals, setTeamApprovals] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setTab(isSpv && initialTab === 'approvals' ? 'approvals' : 'my');
  }, [initialTab, isSpv]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [masterRes, myRes, appRes] = await Promise.all([
        api.master(),
        api.myLeaves(),
        isSpv ? api.teamLeaveApprovals() : Promise.resolve([]),
      ]);
      if (masterRes?.leaveTypes && masterRes.leaveTypes.length > 0) {
        setLeaveTypes(masterRes.leaveTypes);
        setLeaveTypeId((prev) => prev || masterRes.leaveTypes![0].id);
      }
      setMyLeaves(myRes);
      setTeamApprovals(appRes);
    } catch (error) {
      setFeedback({ type: 'error', text: 'Gagal memuat riwayat/persetujuan: ' + (error instanceof Error ? error.message : 'Server tidak dapat dihubungi.') });
    } finally {
      setLoading(false);
    }
  }, [isSpv]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!leaveTypeId || !reason.trim()) {
      setFeedback({ type: 'error', text: 'Jenis cuti dan keterangan wajib diisi.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.submitLeave({
        leaveTypeId,
        startDate,
        endDate,
        reason: reason.trim(),
      });
      setReason('');
      setFeedback({ type: 'success', text: res.message || 'Pengajuan cuti berhasil disimpan ke database.' });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim pengajuan cuti.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDecision(leaveId: string, decision: 'APPROVED' | 'REJECTED') {
    setFeedback(null);
    setDecidingId(leaveId);
    try {
      const res = await api.decideLeave(leaveId, decision);
      setFeedback({ type: 'success', text: res.message });
      await loadData();
      onAttendanceRefresh?.();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses keputusan cuti.',
      });
    } finally {
      setDecidingId(null);
    }
  }

  function statusBadge(code: string) {
    const c = (code || '').toUpperCase();
    if (c === 'APPROVED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
          <CheckCircle2 className="w-3 h-3" /> Disetujui
        </span>
      );
    }
    if (c === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700">
          <XCircle className="w-3 h-3" /> Ditolak
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
        <Clock className="w-3 h-3" /> Menunggu Persetujuan
      </span>
    );
  }

  const pendingApprovalsCount = teamApprovals.filter((a) => a.statusCode === 'PENDING').length;

  return (
    <div className="max-w-[920px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-4 lg:px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] inline-flex items-center gap-1.5 text-[13.5px] lg:text-[12px] font-semibold text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          <span>Kembali ke Dashboard</span>
        </button>

        {isSpv && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('my')}
              className={`min-h-[44px] lg:min-h-0 lg:h-[34px] px-3.5 rounded-lg text-[13px] lg:text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                tab === 'my'
                  ? 'bg-[#5B2C91] text-white'
                  : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Pengajuan Saya ({myLeaves.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('approvals')}
              className={`min-h-[44px] lg:min-h-0 lg:h-[34px] px-3.5 rounded-lg text-[13px] lg:text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                tab === 'approvals'
                  ? 'bg-[#5B2C91] text-white'
                  : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>Persetujuan Tim ({pendingApprovalsCount})</span>
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-[13px] font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'my' && (
        <>
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-bold text-[#111827]">
                <Calendar className="w-4 h-4 text-[#5B2C91]" />
                <span>Formulir Pengajuan Cuti / Izin</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[11px] font-semibold text-[#5B2C91]">
                {user.salesAccount}
              </span>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="p-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-start gap-2.5 text-[12.5px] text-[#4B5563]">
                <Info className="w-4 h-4 text-[#5B2C91] shrink-0 mt-0.5" />
                <span>
                  Pengajuan cuti tersimpan langsung ke database dan diteruskan ke kursi atasan langsung Anda (
                  <strong>{user.uplinePositionName || user.uplineName || 'Supervisor Cabang'}</strong>). Status
                  kehadiran <strong>CUTI</strong> aktif otomatis pada tanggal cuti setelah disetujui.
                </span>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#374151] mb-1">Jenis Cuti / Izin *</label>
                <select
                  value={leaveTypeId}
                  onChange={(e) => setLeaveTypeId(e.target.value)}
                  required
                  className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[13.5px] lg:text-[13px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                >
                  {leaveTypes.map((lt) => (
                    <option key={lt.id} value={lt.id}>
                      {lt.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-medium text-[#374151] mb-1">Tanggal Mulai *</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border border-[#D1D5DB] text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-[#374151] mb-1">Tanggal Selesai *</label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] lg:min-h-0 lg:h-[40px] px-3 rounded-lg border border-[#D1D5DB] text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#374151] mb-1">Keterangan / Alasan *</label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Tuliskan keterangan cuti atau izin untuk Supervisor..."
                  required
                  className="w-full p-3 rounded-lg border border-[#D1D5DB] text-[13.5px] lg:text-[13px] focus:border-[#5B2C91] focus:outline-none"
                />
              </div>

              <div className="border-t border-[#F3F4F6] pt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[46px] lg:min-h-0 lg:h-[40px] px-5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[14px] lg:text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Mengirim...' : 'Kirim Pengajuan Cuti'}</span>
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="min-h-[46px] lg:min-h-0 lg:h-[40px] px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[14px] lg:text-[13px] font-semibold inline-flex items-center justify-center transition-colors"
                >
                  <span>Batal</span>
                </button>
              </div>
            </form>
          </div>

          {/* Riwayat Pengajuan Cuti Saya */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#F3F4F6] flex items-center justify-between">
              <span className="text-[13.5px] font-bold text-[#111827]">Riwayat Pengajuan Cuti Saya</span>
              <span className="text-[11.5px] text-[#6B7280]">{myLeaves.length} pengajuan</span>
            </div>
            {loading ? (
              <div className="p-6 text-center text-[13px] text-[#6B7280]">Memuat riwayat cuti...</div>
            ) : myLeaves.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#6B7280]">Belum ada riwayat pengajuan cuti.</div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {myLeaves.map((lr) => (
                  <div key={lr.leaveRequestId} className="p-4 lg:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-bold text-[#111827]">{lr.leaveTypeName}</span>
                        {statusBadge(lr.statusCode)}
                      </div>
                      <div className="text-[12.5px] text-[#374151]">
                        {formatDateID(lr.startDate)} — {formatDateID(lr.endDate)} · Approver: {lr.approverPositionName}
                      </div>
                      <div className="text-[12px] text-[#6B7280]">{lr.reason}</div>
                      {lr.decidedByName && (
                        <div className="text-[11px] text-[#6B7280]">
                          Diputuskan oleh {lr.decidedByName} pada {formatDateTimeID(lr.decidedAt)}
                        </div>
                      )}
                    </div>
                    <div className="text-[11px] text-[#9CA3AF] shrink-0">
                      Diajukan {formatDateTimeID(lr.submittedAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'approvals' && isSpv && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
            <div>
              <div className="text-[14px] font-bold text-[#111827]">Daftar Permohonan Cuti / Izin Tim</div>
              <div className="text-[12px] text-[#6B7280]">
                Hanya pengisi aktif kursi atasan langsung (approver position) yang dapat menyetujui atau menolak
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[11px] font-semibold text-[#5B2C91]">
              {teamApprovals.length} data
            </span>
          </div>

          {loading ? (
            <div className="p-8 text-center text-[13px] text-[#6B7280]">Memuat permohonan cuti tim...</div>
          ) : teamApprovals.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#6B7280]">
              Tidak ada permohonan cuti dari tim yang perlu ditinjau.
            </div>
          ) : (
            <div className="divide-y divide-[#F3F4F6]">
              {teamApprovals.map((lr) => (
                <div key={lr.leaveRequestId} className="p-4 lg:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-bold text-[#111827]">{lr.applicantName}</span>
                      <span className="text-[11.5px] text-[#6B7280]">({lr.applicantSalesAccount})</span>
                      {statusBadge(lr.statusCode)}
                    </div>
                    <div className="text-[12.5px] text-[#374151]">
                      <strong>{lr.leaveTypeName}</strong> · {formatDateID(lr.startDate)} — {formatDateID(lr.endDate)}
                    </div>
                    <div className="text-[12px] text-[#6B7280]">
                      {lr.applicantPosition} · {lr.applicantUnitName} · Approver: {lr.approverPositionName}
                    </div>
                    <div className="text-[12.5px] text-[#4B5563] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 mt-1">
                      {lr.reason}
                    </div>
                    {lr.decidedByName && (
                      <div className="text-[11px] text-[#6B7280]">
                        Diputuskan oleh {lr.decidedByName} · {formatDateTimeID(lr.decidedAt)}
                      </div>
                    )}
                  </div>

                  {lr.canApprove ? (
                    <div className="grid grid-cols-2 lg:flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={decidingId === lr.leaveRequestId}
                        onClick={() => handleDecision(lr.leaveRequestId, 'APPROVED')}
                        className="min-h-[44px] lg:min-h-0 lg:h-[36px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] lg:text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                        <span>Setujui</span>
                      </button>
                      <button
                        type="button"
                        disabled={decidingId === lr.leaveRequestId}
                        onClick={() => handleDecision(lr.leaveRequestId, 'REJECTED')}
                        className="min-h-[44px] lg:min-h-0 lg:h-[36px] px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[13px] lg:text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                      >
                        <XCircle className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11.5px] text-[#6B7280] shrink-0">
                      {lr.statusCode === 'PENDING' ? 'Mode Monitoring (Bukan Approver Langsung)' : 'Sudah Diproses'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
