import React, { useEffect, useState } from 'react';
import { FileSpreadsheet, ArrowRight } from 'lucide-react';
import { api, TeamMember, User } from '../api';

export function MonitoringTeamPage({ onSelectMember }: { onSelectMember: (nik: string) => void }) {
  const [spv, setSpv] = useState<User | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);

  useEffect(() => {
    api.monitoringTeam().then((res) => {
      setSpv(res.supervisor);
      setMembers(res.members);
    });
  }, []);

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
      <div className="p-5 border-b border-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[15px] font-bold text-[#111827]">{spv?.name || 'Supervisor'}</div>
          <div className="text-[12px] text-[#6B7280]">
            {spv?.position} · Direct Downline ({members.length})
          </div>
        </div>
        <button
          type="button"
          onClick={() => api.downloadReport('team').catch((e) => alert(e.message))}
          className="h-[38px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Team Leads Report (XLSX)
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[10px] font-semibold text-[#6B7280] uppercase">
              <th className="py-2.5 pl-6 pr-3">Sales / Staff</th>
              <th className="py-2.5 px-3">Kode MKT</th>
              <th className="py-2.5 px-3">Kehadiran Hari Ini</th>
              <th className="py-2.5 px-3 text-right">Actioned / Active</th>
              <th className="py-2.5 px-3 text-right">Closed</th>
              <th className="py-2.5 pl-3 pr-6 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6]">
            {members.map((m) => {
              const isLeave = m.attendanceToday === 'Leave';
              return (
                <tr key={m.nik} className="hover:bg-[#FAFAFC]">
                  <td className="py-4 pl-6 pr-3">
                    <div className="text-[14px] font-semibold text-[#111827]">{m.name}</div>
                    <div className="text-[12px] text-[#6B7280]">
                      NIK {m.nik} · {m.position}
                    </div>
                  </td>
                  <td className="py-4 px-3 text-[12px] font-medium text-[#374151]">{m.mktCodes}</td>
                  <td className="py-4 px-3">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        isLeave ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isLeave ? 'bg-amber-500' : 'bg-emerald-500'}`} />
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
                      onClick={() => onSelectMember(m.nik)}
                      className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-lg bg-white border border-[#D1D5DB] hover:bg-gray-50 text-[12px] font-semibold text-[#111827]"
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
    </div>
  );
}

