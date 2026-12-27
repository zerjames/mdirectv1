import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, ArrowRight } from 'lucide-react';
import { api, TeamMember, User, reportApiError } from '../api';

export function MonitoringTeamPage({
  onSelectMember,
}: {
  onSelectMember: (memberKey: string, name?: string) => void;
}) {
  const [spv, setSpv] = useState<User | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .monitoringTeam()
      .then((res) => {
        setSpv(res.supervisor);
        setMembers(res.members);
      })
      .catch(reportApiError)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
      <div className="p-4 lg:p-5 border-b border-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[15px] font-bold text-[#111827]">{spv?.name || 'Supervisor'}</div>
          <div className="text-[12px] text-[#6B7280]">
            {spv?.position || 'Supervisor'} · {spv?.unitName || 'Bank Muamalat'} · Tim Termonitor ({members.length})
          </div>
        </div>
        <button
          type="button"
          onClick={() => api.downloadReport('team').catch((e) => alert(e.message))}
          className="min-h-[46px] lg:min-h-0 lg:h-[38px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[14px] lg:text-[13px] font-semibold inline-flex items-center justify-center gap-2 w-full sm:w-auto transition-colors"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Team Leads Report
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-center text-[13px] text-[#6B7280]">Memuat data tim...</div>
      ) : members.length === 0 ? (
        <div className="p-8 text-center text-[13px] text-[#6B7280]">Belum ada data tim dalam cakupan posisi/unit Anda.</div>
      ) : (
        <>
          {/* Desktop Executive Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider">
                  <th className="py-2.5 pl-6 pr-3">Sales / Staff</th>
                  <th className="py-2.5 px-3">Unit Organisasi</th>
                  <th className="py-2.5 px-3">Kehadiran Hari Ini</th>
                  <th className="py-2.5 px-3 text-right">Actioned / Active</th>
                  <th className="py-2.5 px-3 text-right">Closed</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {members.map((m) => {
                  const attLower = (m.attendanceToday || '').toLowerCase();
                  const isLeave = attLower === 'leave' || attLower === 'cuti';
                  const isMissing = attLower.includes('belum');
                  return (
                    <tr key={m.userId} className="hover:bg-[#FAFAFC]">
                      <td className="py-4 pl-6 pr-3">
                        <div className="text-[14px] font-semibold text-[#111827]">{m.name}</div>
                        <div className="text-[12px] text-[#6B7280]">
                          {m.salesAccount} · {m.position}
                        </div>
                      </td>
                      <td className="py-4 px-3 text-[12px] font-medium text-[#374151]">
                        {m.unitName || m.mktCodes}
                      </td>
                      <td className="py-4 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isLeave
                              ? 'bg-amber-50 text-amber-800'
                              : isMissing
                              ? 'bg-gray-100 text-gray-600'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isLeave ? 'bg-amber-500' : isMissing ? 'bg-gray-400' : 'bg-emerald-500'
                            }`}
                          />
                          {m.attendanceToday}
                        </span>
                      </td>
                      <td className="py-4 px-3 text-right text-[14px] font-bold text-[#5B2C91]">
                        {m.actionedCount} / {m.activeCount}
                      </td>
                      <td className="py-4 px-3 text-right text-[14px] font-medium text-[#374151]">{m.closedCount}</td>
                      <td className="py-4 pl-3 pr-6 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectMember(m.userId, m.name)}
                          className="inline-flex items-center gap-1.5 h-[34px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12px] font-semibold text-white transition-colors"
                        >
                          Lihat Leads <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards (412px without horizontal clipping) */}
          <div className="lg:hidden p-3 space-y-3">
            {members.map((m) => {
              const attLower = (m.attendanceToday || '').toLowerCase();
              const isLeave = attLower === 'leave' || attLower === 'cuti';
              const isMissing = attLower.includes('belum');
              return (
                <div key={m.userId} className="p-3.5 rounded-[10px] border border-[#E5E7EB] bg-white space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[#111827] truncate">{m.name}</div>
                      <div className="text-[11px] text-[#6B7280] truncate">
                        {m.salesAccount} · {m.position}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        isLeave
                          ? 'bg-amber-50 text-amber-800'
                          : isMissing
                          ? 'bg-gray-100 text-gray-600'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isLeave ? 'bg-amber-500' : isMissing ? 'bg-gray-400' : 'bg-emerald-500'
                        }`}
                      />
                      {m.attendanceToday}
                    </span>
                  </div>

                  <div className="text-[12px] text-[#374151]">
                    <span className="text-[#6B7280]">Unit: </span>
                    <span className="font-medium">{m.unitName || m.mktCodes}</span>
                  </div>

                  <div className="border-t border-[#F3F4F6] pt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-4 text-[12px]">
                      <div>
                        <span className="text-[#6B7280]">Actioned/Active: </span>
                        <span className="font-bold text-[#5B2C91]">
                          {m.actionedCount} / {m.activeCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6B7280]">Closed: </span>
                        <span className="font-semibold text-[#111827]">{m.closedCount}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectMember(m.userId, m.name)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[13.5px] font-semibold text-white shrink-0 transition-colors"
                    >
                      Lihat Leads <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
