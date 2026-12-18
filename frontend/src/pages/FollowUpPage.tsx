import React, { useEffect, useState } from 'react';
import { MapPin, ArrowRight, Search } from 'lucide-react';
import { api, Lead, formatDateID, formatIDR } from '../api';

export function FollowUpPage({ onOpenLead }: { onOpenLead: (leadId: number) => void }) {
  const [data, setData] = useState<{
    overdueCount: number;
    pendingCount: number;
    doneCount: number;
    totalActive: number;
    items: Lead[];
  } | null>(null);
  const [tab, setTab] = useState<'all' | 'overdue' | 'pending' | 'done'>('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    api.followUpQueue().then(setData);
  }, []);

  const todayStr = new Date().toISOString().slice(0, 10);
  const items = (data?.items || []).filter((l) => {
    const overdue = !l.actionedToday && l.dueDate && l.dueDate < todayStr;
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

  return (
    <div className="space-y-4">
      {/* Executive 3-Column KPI Strip */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl grid grid-cols-3 divide-x divide-[#F3F4F6]">
        <div className="p-3.5 lg:p-5">
          <div className="text-[11px] lg:text-[12px] font-medium text-[#6B7280]">Overdue</div>
          <div className="text-[18px] lg:text-[26px] font-bold text-[#DC2626] mt-0.5">
            {data?.overdueCount ?? 0} Lead
          </div>
          <div className="hidden lg:block text-[11px] text-[#9CA3AF] mt-0.5">
            Prioritas segera ditindaklanjuti hari ini
          </div>
        </div>
        <div className="p-3.5 lg:p-5">
          <div className="text-[11px] lg:text-[12px] font-medium text-[#6B7280]">Belum Di-Action</div>
          <div className="text-[18px] lg:text-[26px] font-bold text-[#D97706] mt-0.5">
            {data?.pendingCount ?? 0} Leads
          </div>
          <div className="hidden lg:block text-[11px] text-[#9CA3AF] mt-0.5">
            Target tindak lanjut sebelum 17.00 WIB
          </div>
        </div>
        <div className="p-3.5 lg:p-5">
          <div className="text-[11px] lg:text-[12px] font-medium text-[#6B7280]">Selesai Hari Ini</div>
          <div className="text-[18px] lg:text-[26px] font-bold text-[#059669] mt-0.5">
            {data?.doneCount ?? 0} Leads
          </div>
          <div className="hidden lg:block text-[11px] text-[#9CA3AF] mt-0.5">
            Progres {progressPct}% dari {data?.totalActive ?? 0} leads aktif
          </div>
        </div>
      </div>

      {/* Queue Card */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', `Semua Antrean (${data?.totalActive ?? 0})`],
                ['overdue', `Overdue (${data?.overdueCount ?? 0})`],
                ['pending', `Belum Di-Action (${data?.pendingCount ?? 0})`],
                ['done', `Selesai Hari Ini (${data?.doneCount ?? 0})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`h-[34px] px-3 rounded-lg text-[12px] border transition-colors ${
                  tab === k
                    ? 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold'
                    : 'bg-white border-[#E5E7EB] text-[#4B5563] font-medium hover:bg-gray-50'
                }`}
              >
                {label}
              </button>
            ))}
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

        {/* Desktop Table */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[10px] font-semibold text-[#6B7280] uppercase">
                <th className="py-2.5 pl-5 pr-3">Nasabah &amp; Leads Type</th>
                <th className="py-2.5 px-3">Prioritas &amp; Due Date</th>
                <th className="py-2.5 px-3">Aktivitas Terakhir &amp; Lokasi</th>
                <th className="py-2.5 px-3 text-right">Nominal</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {items.map((l) => {
                const overdue = !l.actionedToday && l.dueDate && l.dueDate < todayStr;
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
                        {l.actionedToday ? 'Actioned Hari Ini' : overdue ? 'Overdue' : 'Belum Di-Action'}
                      </span>
                      <div className={`text-[11px] mt-1 ${overdue ? 'text-red-600 font-semibold' : 'text-[#6B7280]'}`}>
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
                          <span>{l.lastVisitLocation}</span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#9CA3AF] mt-0.5">Belum ada kunjungan / lokasi visit</div>
                      )}
                    </td>
                    <td className="py-4 px-3 text-right text-[13px] font-bold text-[#111827]">{formatIDR(l.amount)}</td>
                    <td className="py-4 pl-3 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenLead(l.leadId)}
                        className={`inline-flex items-center gap-1.5 h-[34px] px-3.5 rounded-lg text-[12px] font-semibold ${
                          l.actionedToday
                            ? 'bg-white border border-[#D1D5DB] text-[#111827] hover:bg-gray-50'
                            : 'bg-[#5B2C91] text-white hover:bg-[#4A1E7A]'
                        }`}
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

        {/* Mobile Cards */}
        <div className="lg:hidden p-3 space-y-3">
          {items.map((l) => {
            const overdue = !l.actionedToday && l.dueDate && l.dueDate < todayStr;
            return (
              <div key={l.leadId} className="p-3.5 rounded-[10px] border border-[#E5E7EB] space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[14px] font-bold text-[#111827]">{l.clientName}</div>
                    <div className="text-[11px] text-[#6B7280]">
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
                    {l.actionedToday ? 'Actioned' : overdue ? 'Overdue' : 'Belum Action'}
                  </span>
                </div>
                <div className="text-[11px] text-[#374151]">
                  Due: {formatDateID(l.dueDate)} · {l.lastActivitySummary || 'Leads Created'}
                </div>
                {l.lastVisitLocation && (
                  <div className="flex items-center gap-1.5 text-[11px] text-[#5B2C91] font-medium">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{l.lastVisitLocation}</span>
                  </div>
                )}
                <div className="border-t border-[#F3F4F6] pt-2.5 flex items-center justify-between">
                  <span className="text-[14px] font-bold text-[#111827]">{formatIDR(l.amount)}</span>
                  <button
                    type="button"
                    onClick={() => onOpenLead(l.leadId)}
                    className={`inline-flex items-center gap-1 h-[32px] px-3 rounded-lg text-[12px] font-semibold ${
                      l.actionedToday
                        ? 'bg-white border border-[#D1D5DB] text-[#111827]'
                        : 'bg-[#5B2C91] text-white'
                    }`}
                  >
                    {l.actionedToday ? 'Detail' : 'Follow Up'}
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

