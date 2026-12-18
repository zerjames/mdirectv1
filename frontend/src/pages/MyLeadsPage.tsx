import React, { useEffect, useState } from 'react';
import { Plus, Search, ChevronUp, ChevronDown, MapPin, ArrowRight, Shield, ArrowLeft } from 'lucide-react';
import { api, Lead, User, formatDateID, formatIDR } from '../api';

interface MyLeadsPageProps {
  mode: 'my' | 'downline';
  downlineNik?: string;
  onNewLead: () => void;
  onOpenLead: (leadId: number) => void;
  onBackToTeam?: () => void;
}

export function MyLeadsPage({ mode, downlineNik, onNewLead, onOpenLead, onBackToTeam }: MyLeadsPageProps) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [staff, setStaff] = useState<User | null>(null);
  const [status, setStatus] = useState('ACTIVE');
  const [refQuery, setRefQuery] = useState('');
  const [clientQuery, setClientQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  async function load(override?: { status?: string; ref?: string; client?: string }) {
    setLoading(true);
    try {
      const params = {
        status: override?.status ?? status,
        ref: override?.ref ?? refQuery,
        client: override?.client ?? clientQuery,
      };
      if (mode === 'downline' && downlineNik) {
        const res = await api.downlineLeads(downlineNik, params);
        setStaff(res.staff);
        setLeads(res.leads);
      } else {
        setLeads(await api.myLeads(params));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [mode, downlineNik]);

  const grouped = leads.reduce<Record<string, Lead[]>>((acc, l) => {
    const k = l.leadsType || 'Other';
    if (!acc[k]) acc[k] = [];
    acc[k].push(l);
    return acc;
  }, {});

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      {mode === 'downline' && staff && (
        <div className="bg-white border border-[#E5E7EB] rounded-[10px] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[13px] text-[#374151] font-medium">
            <Shield className="w-4 h-4 text-[#5B2C91] shrink-0" />
            <span>
              Memantau leads milik <strong>{staff.name}</strong> (NIK {staff.nik}). Perubahan data hanya dilakukan oleh
              RM pemilik lead.
            </span>
          </div>
          {onBackToTeam && (
            <button
              type="button"
              onClick={onBackToTeam}
              className="h-[34px] px-3 rounded-lg bg-white border border-[#D1D5DB] hover:bg-gray-50 text-[12px] font-semibold text-[#374151] flex items-center gap-1.5 self-start sm:self-auto shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Monitoring Team
            </button>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-end gap-2.5">
          {mode === 'my' && (
            <button
              type="button"
              onClick={onNewLead}
              className="h-[38px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              New Own Lead
            </button>
          )}

          <div className="w-full sm:w-[190px]">
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => {
                const next = e.target.value;
                setStatus(next);
                load({ status: next });
              }}
              className="w-full h-[38px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[13px] font-medium text-[#111827]"
            >
              <option value="ACTIVE">Active (Open &amp; Pending)</option>
              <option value="Open">Open</option>
              <option value="Pending">Pending</option>
              <option value="Closed">Closed</option>
              <option value="ALL">Semua Status</option>
            </select>
          </div>

          <div className="flex-1 min-w-[160px]">
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Reference No (CIF / No HP)</label>
            <input
              value={refQuery}
              onChange={(e) => setRefQuery(e.target.value)}
              placeholder="Cari nomor CIF / HP..."
              className="w-full h-[38px] px-3 rounded-lg border border-[#D1D5DB] text-[13px]"
            />
          </div>

          <div className="flex-1 min-w-[160px]">
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Client Name</label>
            <input
              value={clientQuery}
              onChange={(e) => setClientQuery(e.target.value)}
              placeholder="Cari nama nasabah..."
              className="w-full h-[38px] px-3 rounded-lg border border-[#D1D5DB] text-[13px]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => load()}
              className="h-[38px] px-3.5 rounded-lg bg-[#111827] hover:bg-black text-white text-[13px] font-semibold flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" />
              Filter
            </button>
            <button
              type="button"
              onClick={() => {
                setStatus('ACTIVE');
                setRefQuery('');
                setClientQuery('');
                load({ status: 'ACTIVE', ref: '', client: '' });
              }}
              className="h-[38px] px-3 rounded-lg bg-white border border-[#D1D5DB] hover:bg-gray-50 text-[13px] font-medium text-[#374151]"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="border-t border-[#F3F4F6] pt-3 flex flex-wrap items-center gap-5 text-[12px] text-[#6B7280]">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-600" /> Belum di-action hari ini
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Sudah di-action hari ini
          </span>
          <span className="flex items-center gap-1.5 text-[#374151] font-medium">
            <MapPin className="w-3.5 h-3.5 text-[#5B2C91]" /> Lokasi Visit tercatat
          </span>
        </div>
      </div>

      {/* Accordion Groups (Table on Desktop, Stacked Cards on Mobile) */}
      {loading ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-8 text-center text-[13px] text-[#6B7280]">
          Memuat daftar leads...
        </div>
      ) : Object.keys(grouped).length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-8 text-center text-[13px] text-[#6B7280]">
          Tidak ada leads yang cocok dengan filter.
        </div>
      ) : (
        Object.entries(grouped).map(([groupName, items]) => {
          const actionedCnt = items.filter((i) => i.actionedToday).length;
          const isCol = !!collapsed[groupName];
          return (
            <div key={groupName} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setCollapsed((p) => ({ ...p, [groupName]: !p[groupName] }))}
                className="w-full h-[46px] px-5 bg-white border-b border-[#F3F4F6] flex items-center justify-between"
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-[14px] font-bold text-[#111827]">{groupName}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[11px] font-semibold text-[#5B2C91]">
                    {actionedCnt} / {items.length}
                  </span>
                </span>
                {isCol ? (
                  <ChevronDown className="w-4 h-4 text-[#6B7280]" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-[#6B7280]" />
                )}
              </button>

              {!isCol && (
                <>
                  {/* Desktop Table */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[10px] font-semibold text-[#6B7280] uppercase">
                          <th className="py-2.5 pl-5 pr-3">Nasabah &amp; Ref</th>
                          <th className="py-2.5 px-3">Source &amp; Segment</th>
                          <th className="py-2.5 px-3">Status &amp; Due Date</th>
                          <th className="py-2.5 px-3">Lokasi Visit</th>
                          <th className="py-2.5 px-3 text-right">Nominal</th>
                          <th className="py-2.5 pl-3 pr-5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6]">
                        {items.map((l) => {
                          const isClosed = l.status.toLowerCase() === 'closed';
                          const overdue = !isClosed && !l.actionedToday && l.dueDate && l.dueDate < todayStr;
                          const isDetail = isClosed || l.actionedToday || mode === 'downline';
                          return (
                            <tr key={l.leadId} className="hover:bg-[#FAFAFC]">
                              <td className="py-3.5 pl-5 pr-3">
                                <div className="text-[13px] font-bold text-[#111827]">{l.clientName}</div>
                                <div className="text-[11px] text-[#6B7280]">
                                  Ref: {l.referenceNo} · {l.customerCategory}
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                <div className="text-[12px] font-medium text-[#374151]">
                                  {l.source} · {l.product}
                                </div>
                                <div className="text-[11px] text-[#6B7280]">{l.segment}</div>
                              </td>
                              <td className="py-3.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    isClosed
                                      ? 'bg-gray-100 text-gray-700'
                                      : l.actionedToday
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : overdue
                                      ? 'bg-red-50 text-red-600'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isClosed
                                        ? 'bg-gray-500'
                                        : l.actionedToday
                                        ? 'bg-emerald-500'
                                        : overdue
                                        ? 'bg-red-500'
                                        : 'bg-amber-500'
                                    }`}
                                  />
                                  {isClosed ? 'Closed' : l.actionedToday ? 'Actioned' : overdue ? 'Overdue' : 'Pending Today'}
                                </span>
                                <div
                                  className={`text-[11px] mt-1 ${
                                    overdue ? 'text-red-600 font-semibold' : 'text-[#6B7280]'
                                  }`}
                                >
                                  {!isClosed && <span className="font-medium text-[#374151]">{l.status}</span>}
                                  {!isClosed && ' · '}Due: {formatDateID(l.dueDate)}
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                {l.lastVisitLocation ? (
                                  <div>
                                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#374151]">
                                      <MapPin className="w-3.5 h-3.5 text-[#5B2C91] shrink-0" />
                                      <span className="truncate max-w-[230px]">{l.lastVisitLocation}</span>
                                    </div>
                                    <div className="text-[11px] text-[#6B7280] pl-5">Foto &amp; lokasi terverifikasi</div>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
                                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                                    Belum ada lokasi visit
                                  </div>
                                )}
                              </td>
                              <td className="py-3.5 px-3 text-right">
                                <div className="text-[13px] font-bold text-[#111827]">{formatIDR(l.amount)}</div>
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right">
                                <button
                                  type="button"
                                  onClick={() => onOpenLead(l.leadId)}
                                  className={`inline-flex items-center gap-1.5 h-[34px] px-3 rounded-lg text-[12px] font-semibold transition-colors ${
                                    isDetail
                                      ? 'bg-white border border-[#D1D5DB] text-[#111827] hover:bg-gray-50'
                                      : 'bg-[#5B2C91] text-white hover:bg-[#4A1E7A]'
                                  }`}
                                >
                                  {isDetail ? 'Detail' : 'Follow Up'}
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
                      const overdue = !l.actionedToday && l.dueDate && l.dueDate < todayStr;
                      const isDetail = l.actionedToday || mode === 'downline';
                      return (
                        <div
                          key={l.leadId}
                          className="border border-[#E5E7EB] rounded-[10px] overflow-hidden flex bg-white"
                        >
                          <div className={`w-[3px] shrink-0 ${l.actionedToday ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          <div className="flex-1 p-3.5 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-[14px] font-bold text-[#111827]">{l.clientName}</div>
                                <div className="text-[11px] text-[#6B7280]">
                                  Ref: {l.referenceNo} · {l.customerCategory}
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
                                  l.actionedToday ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    l.actionedToday ? 'bg-emerald-500' : 'bg-amber-500'
                                  }`}
                                />
                                {l.actionedToday ? 'Actioned' : 'Pending'}
                              </span>
                            </div>

                            <div className="flex justify-between text-[12px] text-[#374151]">
                              <span>Source: {l.source}</span>
                              <span className={overdue ? 'text-red-600 font-semibold' : ''}>
                                Due: {formatDateID(l.dueDate)}
                              </span>
                            </div>

                            <div className="border-t border-[#F3F4F6] pt-2 text-[11px] flex items-center gap-1.5">
                              <MapPin
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  l.lastVisitLocation ? 'text-[#5B2C91]' : 'text-[#9CA3AF]'
                                }`}
                              />
                              <span className={l.lastVisitLocation ? 'text-[#374151] font-medium' : 'text-[#9CA3AF]'}>
                                {l.lastVisitLocation || 'Belum ada lokasi visit'}
                              </span>
                            </div>

                            <div className="flex items-center justify-between pt-1">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-[#F3F4F6] text-[11px] font-semibold text-[#374151]">
                                  {l.status}
                                </span>
                                <span className="text-[14px] font-bold text-[#111827]">{formatIDR(l.amount)}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenLead(l.leadId)}
                                className={`inline-flex items-center gap-1 h-[32px] px-3 rounded-lg text-[12px] font-semibold ${
                                  isDetail
                                    ? 'bg-white border border-[#D1D5DB] text-[#111827]'
                                    : 'bg-[#5B2C91] text-white'
                                }`}
                              >
                                {isDetail ? 'Detail' : 'Follow Up'}
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

