import React, { useEffect, useState } from 'react';
import { MapPin, ArrowRight, Search } from 'lucide-react';
import { api, Lead, formatDateID, formatIDR } from '../api';

function getOverdueDays(dueDate?: string | null): number {
  if (!dueDate) return 0;
  const due = new Date(dueDate.slice(0, 10) + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

export function FollowUpPage({ onOpenLead }: { onOpenLead: (leadId: string) => void }) {
  const [data, setData] = useState<{
    overdueCount: number;
    pendingCount: number;
    doneCount: number;
    totalActive: number;
    items: Lead[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pending' | 'overdue' | 'done'>('pending');
  const [q, setQ] = useState('');

  useEffect(() => {
    api
      .followUpQueue()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  const todayStr = new Date().toISOString().slice(0, 10);
  const items = (data?.items || []).filter((l) => {
    const overdue = l.isOverdue ?? (!l.actionedToday && !!l.dueDate && l.dueDate < todayStr);
    if (tab === 'overdue' && !overdue) return false;
    if (tab === 'pending' && l.actionedToday) return false;
    if (tab === 'done' && !l.actionedToday) return false;
    if (q.trim()) {
      const s = q.toLowerCase();
      if (!l.clientName.toLowerCase().includes(s) && !l.referenceNo.toLowerCase().includes(s)) return false;
    }
    return true;
  });

  const progressPct = data && data.totalActive > 0 ? Math.round((data.doneCount / data.totalActive) * 100) : 0;
  const overdueCnt = data?.overdueCount ?? 0;
  const pendingCnt = data?.pendingCount ?? 0;
  const doneCnt = data?.doneCount ?? 0;

  return (
    <div className="space-y-4">
      {/* Executive 3-Column KPI Strip */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl grid grid-cols-3 divide-x divide-[#F3F4F6]">
        <div className="p-3.5 lg:p-5">
          <div className="text-[11px] lg:text-[12px] font-medium text-[#6B7280]">
            <span className="hidden lg:inline">Overdue (Lewat Jatuh Tempo)</span>
            <span className="lg:hidden">Overdue</span>
          </div>
          <div className="text-[18px] lg:text-[26px] font-bold text-[#DC2626] mt-0.5">
            {overdueCnt} {overdueCnt === 1 ? 'Lead' : 'Leads'}
          </div>
          <div className="hidden lg:block text-[11px] text-[#9CA3AF] mt-0.5">
            Prioritas segera ditindaklanjuti hari ini
          </div>
        </div>
        <div className="p-3.5 lg:p-5">
          <div className="text-[11px] lg:text-[12px] font-medium text-[#6B7280]">
            <span className="hidden lg:inline">Belum Di-Action Hari Ini</span>
            <span className="lg:hidden">Belum Action</span>
          </div>
          <div className="text-[18px] lg:text-[26px] font-bold text-[#D97706] mt-0.5">
            {pendingCnt} {pendingCnt === 1 ? 'Lead' : 'Leads'}
          </div>
          <div className="hidden lg:block text-[11px] text-[#9CA3AF] mt-0.5">
            Target tindak lanjut sebelum 17.00 WIB
          </div>
        </div>
        <div className="p-3.5 lg:p-5">
          <div className="text-[11px] lg:text-[12px] font-medium text-[#6B7280]">
            <span className="hidden lg:inline">Sudah Di-Action Hari Ini</span>
            <span className="lg:hidden">Selesai</span>
          </div>
          <div className="text-[18px] lg:text-[26px] font-bold text-[#059669] mt-0.5">
            {doneCnt} {doneCnt === 1 ? 'Lead' : 'Leads'}
          </div>
          <div className="hidden lg:block text-[11px] text-[#9CA3AF] mt-0.5">
            Progres {progressPct}% dari total {data?.totalActive ?? 0} leads aktif
          </div>
        </div>
      </div>

      {/* Queue Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="p-3.5 lg:p-4 border-b border-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('pending')}
              className={`min-h-[44px] lg:min-h-0 lg:h-[34px] px-3 rounded-lg text-[13px] lg:text-[12px] border transition-colors ${
                tab === 'pending'
                  ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                  : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#EDE9FE]'
              }`}
            >
              Perlu Follow Up ({pendingCnt})
            </button>
            <button
              type="button"
              onClick={() => setTab('overdue')}
              className={`min-h-[44px] lg:min-h-0 lg:h-[34px] px-3 rounded-lg text-[13px] lg:text-[12px] border transition-colors ${
                tab === 'overdue'
                  ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                  : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#EDE9FE]'
              }`}
            >
              Overdue ({overdueCnt})
            </button>
            <button
              type="button"
              onClick={() => setTab('done')}
              className={`min-h-[44px] lg:min-h-0 lg:h-[34px] px-3 rounded-lg text-[13px] lg:text-[12px] border transition-colors ${
                tab === 'done'
                  ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                  : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#EDE9FE]'
              }`}
            >
              <span className="hidden sm:inline">Selesai Hari Ini ({doneCnt})</span>
              <span className="sm:hidden">Selesai ({doneCnt})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-[240px]">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama nasabah / CIF..."
              className="w-full h-[34px] pl-8 pr-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[12px] focus:bg-white focus:border-[#5B2C91] focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-[13px] text-[#6B7280]">Memuat antrean follow up...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#6B7280]">
            Tidak ada antrean lead pada tab ini.
          </div>
        ) : (
          <>
            {/* Desktop Executive Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider">
                    <th className="py-2.5 pl-5 pr-3">Nasabah &amp; Leads Type</th>
                    <th className="py-2.5 px-3">Prioritas &amp; Due Date</th>
                    <th className="py-2.5 px-3">Aktivitas Terakhir &amp; Geotag</th>
                    <th className="py-2.5 px-3 text-right">Nominal</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {items.map((l) => {
                    const overdue = l.isOverdue ?? (!l.actionedToday && !!l.dueDate && l.dueDate < todayStr);
                    const overdueDays = overdue ? getOverdueDays(l.dueDate) : 0;
                    const overdueLabel = overdueDays > 0 ? `Overdue ${overdueDays} hari` : 'Overdue';
                    return (
                      <tr key={l.leadId} className="hover:bg-[#FAFAFC]">
                        <td className="py-4 pl-5 pr-3">
                          <div className="text-[14px] font-bold text-[#111827]">{l.clientName}</div>
                          <div className="text-[11px] text-[#6B7280]">
                            Ref: {l.referenceNo} · {l.leadsType} · {l.source}
                          </div>
                        </td>
                        <td className="py-4 px-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              l.actionedToday
                                ? 'bg-emerald-50 text-emerald-700'
                                : overdue
                                ? 'bg-red-50 text-red-600'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                l.actionedToday ? 'bg-emerald-500' : overdue ? 'bg-red-500' : 'bg-amber-500'
                              }`}
                            />
                            {l.actionedToday ? 'Actioned Hari Ini' : overdue ? overdueLabel : 'Belum Di-Action'}
                          </span>
                          <div
                            className={`text-[11px] mt-1 ${
                              overdue ? 'text-red-600 font-semibold' : 'text-[#6B7280]'
                            }`}
                          >
                            Due: {formatDateID(l.dueDate)}
                          </div>
                        </td>
                        <td className="py-4 px-3">
                          <div className="text-[12px] font-medium text-[#374151]">
                            {l.lastActivitySummary || 'System — Leads Created'}
                          </div>
                          {l.lastVisitLocation ? (
                            <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] mt-0.5">
                              <MapPin className="w-3 h-3 text-[#5B2C91] shrink-0" />
                              <span className="truncate max-w-[260px]">{l.lastVisitLocation}</span>
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                              Belum ada kunjungan / geotag visit
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-3 text-right text-[13px] font-bold text-[#111827] whitespace-nowrap">
                          {formatIDR(l.amount)}
                        </td>
                        <td className="py-4 pl-3 pr-5 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenLead(l.leadId)}
                            className="inline-flex items-center gap-1.5 h-[34px] px-3.5 rounded-lg text-[12px] font-semibold bg-[#5B2C91] text-white hover:bg-[#4A1E7A] transition-colors"
                          >
                            {l.actionedToday ? 'Detail' : 'Follow Up'}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="lg:hidden p-3 space-y-3">
              {items.map((l) => {
                const overdue = l.isOverdue ?? (!l.actionedToday && !!l.dueDate && l.dueDate < todayStr);
                const overdueDays = overdue ? getOverdueDays(l.dueDate) : 0;
                const overdueLabel = overdueDays > 0 ? `Overdue ${overdueDays} hari` : 'Overdue';
                return (
                  <div key={l.leadId} className="p-3.5 rounded-[10px] border border-[#E5E7EB] bg-white space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[14px] font-bold text-[#111827] truncate">{l.clientName}</div>
                        <div className="text-[11px] text-[#6B7280] truncate">
                          Ref: {l.referenceNo} · {l.leadsType}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                          l.actionedToday
                            ? 'bg-emerald-50 text-emerald-700'
                            : overdue
                            ? 'bg-red-50 text-red-600'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            l.actionedToday ? 'bg-emerald-500' : overdue ? 'bg-red-500' : 'bg-amber-500'
                          }`}
                        />
                        {l.actionedToday ? 'Actioned' : overdue ? overdueLabel : 'Belum Di-Action'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#374151]">
                      Due: {formatDateID(l.dueDate)} · {l.lastActivitySummary || 'System — Leads Created'}
                    </div>
                    {l.lastVisitLocation && (
                      <div className="flex items-center gap-1.5 text-[11px] text-[#5B2C91] font-medium">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{l.lastVisitLocation}</span>
                      </div>
                    )}
                    <div className="border-t border-[#F3F4F6] pt-2.5 flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold text-[#111827]">{formatIDR(l.amount)}</span>
                      <button
                        type="button"
                        onClick={() => onOpenLead(l.leadId)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg text-[13.5px] font-semibold shrink-0 bg-[#5B2C91] text-white hover:bg-[#4A1E7A] transition-colors"
                      >
                        {l.actionedToday ? 'Detail' : 'Follow Up'}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

