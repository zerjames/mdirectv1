import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Search,
  Users,
  X,
} from 'lucide-react';
import { api, TeamMember, User, reportApiError } from '../api';
import { BulkReassignModal, BulkReassignSourceRm } from '../components/BulkReassignModal';
import { getWibDateKey } from '../utils/checkInStorage';
import {
  CALL_TARGET_PER_DAY,
  VISIT_TARGET_PER_DAY,
  EvaluatedTeamMember,
  PerformanceFilterKey,
  TrafficLightStatus,
  TRAFFIC_LIGHT_STYLES,
  diffDaysInclusive,
  evaluateMemberPerformance,
  formatAvgID,
  formatRangeShortID,
  getMetricColorClasses,
  normalizeAttendanceInfo,
  shiftDateKey,
  sortEvaluatedMembers,
} from '../utils/salesPerformance';

type DateRangePreset = '7d' | '14d' | '30d' | 'mtd' | 'custom';

interface BranchOption {
  id: string;
  label: string;
}

interface BranchHeadSummary {
  head: TeamMember;
  unitKey: string;
  unitName: string;
  attendanceDisplay: string;
  attendanceTone: 'wfo' | 'wfh' | 'cuti' | 'missing';
  rms: EvaluatedTeamMember[];
  rmCount: number;
  redCount: number;
  yellowCount: number;
  greenCount: number;
  cutiCount: number;
  totalLeads: number;
  totalActiveLeads: number;
  totalClosedTotal: number;
  totalClosedWon: number;
  totalClosedLost: number;
}

const PERFORMANCE_STATUS_LABELS: Record<TrafficLightStatus, string> = {
  RED: 'Di bawah target',
  YELLOW: 'Mendekati',
  GREEN: 'Tercapai',
  CUTI: 'Cuti',
};

function getStatusReasonText(item: EvaluatedTeamMember): string {
  if (item.status === 'CUTI') {
    return 'Cuti: cuti resmi, dikecualikan dari target harian';
  }
  const label = PERFORMANCE_STATUS_LABELS[item.status];
  return `${label}: ${item.sublabel.toLowerCase()}`;
}

export function MonitoringTeamPage({
  onSelectMember,
  initialSelectedHeadUserId = null,
  onSelectedHeadChange,
  onOpenTeamReport,
}: {
  onSelectMember: (memberKey: string, name?: string) => void;
  initialSelectedHeadUserId?: string | null;
  onSelectedHeadChange?: (headUserId: string | null) => void;
  onOpenTeamReport?: () => void;
}) {
  const todayKey = useMemo(() => getWibDateKey(new Date()), []);

  const [datePreset, setDatePreset] = useState<DateRangePreset>('7d');
  const [startDate, setStartDate] = useState<string>(() => shiftDateKey(getWibDateKey(new Date()), -6));
  const [endDate, setEndDate] = useState<string>(() => getWibDateKey(new Date()));

  const [statusFilter, setStatusFilter] = useState<PerformanceFilterKey>('ALL');
  const [selectedBranch, setSelectedBranch] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // HQ 2-level drill-down state: null = Level 1 (Daftar Kepala Cabang), userId = Level 2 (Tim Sales di bawah BM)
  const [selectedHeadUserId, setSelectedHeadUserId] = useState<string | null>(
    initialSelectedHeadUserId || null
  );

  useEffect(() => {
    setSelectedHeadUserId(initialSelectedHeadUserId || null);
  }, [initialSelectedHeadUserId]);

  const [spv, setSpv] = useState<User | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [callTarget, setCallTarget] = useState<number>(CALL_TARGET_PER_DAY);
  const [visitTarget, setVisitTarget] = useState<number>(VISIT_TARGET_PER_DAY);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [bulkSourceRm, setBulkSourceRm] = useState<BulkReassignSourceRm | null>(null);
  const [bulkNotice, setBulkNotice] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    setErrorMessage(null);
    if (members.length === 0) setLoading(true);
    else setRefreshing(true);

    api
      .monitoringTeam({ startDate, endDate })
      .then((res) => {
        if (cancelled) return;
        setSpv(res.supervisor);
        setMembers(res.members || []);
        if (res.callTargetPerDay) setCallTarget(res.callTargetPerDay);
        if (res.visitTargetPerDay) setVisitTarget(res.visitTargetPerDay);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat data tim.');
          reportApiError(err);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, reloadNonce]);

  function handleSelectPreset(preset: DateRangePreset) {
    setDatePreset(preset);
    if (preset === 'custom') return;
    setEndDate(todayKey);
    if (preset === '7d') {
      setStartDate(shiftDateKey(todayKey, -6));
    } else if (preset === '14d') {
      setStartDate(shiftDateKey(todayKey, -13));
    } else if (preset === '30d') {
      setStartDate(shiftDateKey(todayKey, -29));
    } else {
      setStartDate(`${todayKey.slice(0, 7)}-01`);
    }
  }

  function handleChangeStartDate(nextStart: string) {
    if (!nextStart) return;
    setDatePreset('custom');
    if (nextStart > endDate) {
      setStartDate(endDate);
      setEndDate(nextStart);
    } else {
      setStartDate(nextStart);
    }
  }

  function handleChangeEndDate(nextEnd: string) {
    if (!nextEnd) return;
    setDatePreset('custom');
    if (nextEnd < startDate) {
      setEndDate(startDate);
      setStartDate(nextEnd);
    } else {
      setEndDate(nextEnd);
    }
  }

  async function handleDownloadTeamReport() {
    if (onOpenTeamReport) {
      onOpenTeamReport();
      return;
    }
    setDownloading(true);
    try {
      await api.downloadReport('team');
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Gagal mengunduh Team Leads Report.');
    } finally {
      setDownloading(false);
    }
  }

  const rangeDays = useMemo(() => diffDaysInclusive(startDate, endDate), [startDate, endDate]);
  const shortRangeLabel = useMemo(() => formatRangeShortID(startDate, endDate), [startDate, endDate]);

  // Evaluate and sort strictly Merah -> Kuning -> Hijau -> Cuti
  const evaluatedAll = useMemo<EvaluatedTeamMember[]>(() => {
    return sortEvaluatedMembers(
      members.map((m) => evaluateMemberPerformance(m, callTarget, visitTarget))
    );
  }, [members, callTarget, visitTarget]);

  // HQ 2-level drill-down applies when logged in as HQ and there is at least one Kepala Cabang / BM (role === 'SPV')
  const spvHeads = useMemo(() => members.filter((m) => m.role === 'SPV'), [members]);
  const isHqDrillDown = spv?.role === 'HQ' && spvHeads.length > 0;

  // Build Level 1 Branch Head summaries for HQ
  const branchHeadSummaries = useMemo<BranchHeadSummary[]>(() => {
    if (!isHqDrillDown) return [];

    const rmsAll = evaluatedAll.filter((item) => item.member.role === 'RM');

    const summaries: BranchHeadSummary[] = spvHeads.map((head) => {
      const unitKey = head.unitId || head.unitCode || head.unitName || head.userId;
      const unitName = head.unitName || head.mktCodes || head.unitCode || 'Cabang';
      const att = normalizeAttendanceInfo(head.attendanceToday, Boolean(head.onLeave));

      const rms = sortEvaluatedMembers(
        rmsAll.filter((item) => {
          const m = item.member;
          if (head.unitId && m.unitId) return m.unitId === head.unitId;
          if (head.unitCode && m.unitCode) return m.unitCode === head.unitCode;
          return (m.unitName || m.mktCodes) === unitName;
        })
      );

      let redCount = 0;
      let yellowCount = 0;
      let greenCount = 0;
      let cutiCount = 0;
      let totalLeads = 0;
      let totalActiveLeads = 0;
      let totalClosedTotal = 0;
      let totalClosedWon = 0;
      let totalClosedLost = 0;

      for (const r of rms) {
        if (r.status === 'RED') redCount += 1;
        else if (r.status === 'YELLOW') yellowCount += 1;
        else if (r.status === 'GREEN') greenCount += 1;
        else cutiCount += 1;
        const mActive = Number(r.member.activeLeads ?? r.member.activeCount ?? 0);
        const mClosedTotal = Number(r.member.closedTotal ?? r.member.closedCount ?? 0);
        const mTotal = Number(r.member.totalLeads ?? mActive + mClosedTotal);
        const mClosedWon = Math.min(Number(r.member.closedWon ?? r.closedWonCount ?? 0), mClosedTotal);
        const mClosedLost = Number(r.member.closedLost ?? Math.max(0, mClosedTotal - mClosedWon));
        totalLeads += mTotal;
        totalActiveLeads += mActive;
        totalClosedTotal += mClosedTotal;
        totalClosedWon += mClosedWon;
        totalClosedLost += mClosedLost;
      }

      return {
        head,
        unitKey,
        unitName,
        attendanceDisplay: att.label,
        attendanceTone: att.tone,
        rms,
        rmCount: rms.length,
        redCount,
        yellowCount,
        greenCount,
        cutiCount,
        totalLeads,
        totalActiveLeads,
        totalClosedTotal,
        totalClosedWon,
        totalClosedLost,
      };
    });

    return summaries.sort((a, b) => {
      if (b.redCount !== a.redCount) return b.redCount - a.redCount;
      if (b.yellowCount !== a.yellowCount) return b.yellowCount - a.yellowCount;
      return a.head.name.localeCompare(b.head.name, 'id');
    });
  }, [isHqDrillDown, spvHeads, evaluatedAll]);

  const activeBranchHead = useMemo(
    () => branchHeadSummaries.find((b) => b.head.userId === selectedHeadUserId) || null,
    [branchHeadSummaries, selectedHeadUserId]
  );

  // Level 1 active when HQ and no Kepala Cabang selected
  const isHqLevel1 = isHqDrillDown && !activeBranchHead;

  // RMs to display in RM mode (either SPV/BM direct subordinates OR HQ Level 2 under selected Kepala Cabang)
  const scopedRms = useMemo<EvaluatedTeamMember[]>(() => {
    if (isHqDrillDown && activeBranchHead) {
      return activeBranchHead.rms;
    }
    return evaluatedAll;
  }, [isHqDrillDown, activeBranchHead, evaluatedAll]);

  // Branch dropdown options (only for non-HQ multi-branch regional supervisors)
  const branchOptions = useMemo<BranchOption[]>(() => {
    if (isHqDrillDown) return [];
    const seen = new Map<string, BranchOption>();
    for (const item of scopedRms) {
      const m = item.member;
      const unitKey = m.unitId || m.unitCode || m.unitName || '';
      if (!unitKey || seen.has(unitKey)) continue;
      seen.set(unitKey, {
        id: unitKey,
        label: m.unitName || m.mktCodes || m.unitCode || 'Cabang',
      });
    }
    return Array.from(seen.values()).sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [isHqDrillDown, scopedRms]);

  const showBranchFilter = !isHqDrillDown && branchOptions.length > 1;

  // Level 1 filtered branch heads (Search first for dynamic tab counts)
  const baseFilteredHeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return branchHeadSummaries;
    return branchHeadSummaries.filter((b) => {
      const hay = `${b.head.name} ${b.head.salesAccount} ${b.head.nik} ${b.unitName} ${b.head.position}`.toLowerCase();
      return hay.includes(q);
    });
  }, [branchHeadSummaries, searchQuery]);

  const headStatusCounts = useMemo(() => {
    const counts = { ALL: baseFilteredHeads.length, RED: 0, YELLOW: 0, GREEN: 0, CUTI: 0 };
    for (const b of baseFilteredHeads) {
      if (b.redCount > 0) counts.RED += 1;
      if (b.yellowCount > 0) counts.YELLOW += 1;
      if (b.greenCount > 0) counts.GREEN += 1;
      if (b.cutiCount > 0) counts.CUTI += 1;
    }
    return counts;
  }, [baseFilteredHeads]);

  const visibleHeads = useMemo(() => {
    if (statusFilter === 'ALL') return baseFilteredHeads;
    if (statusFilter === 'RED') return baseFilteredHeads.filter((b) => b.redCount > 0);
    if (statusFilter === 'YELLOW') return baseFilteredHeads.filter((b) => b.yellowCount > 0);
    if (statusFilter === 'GREEN') return baseFilteredHeads.filter((b) => b.greenCount > 0);
    return baseFilteredHeads.filter((b) => b.cutiCount > 0);
  }, [baseFilteredHeads, statusFilter]);

  // RM mode filtered members (Branch + Search first for dynamic tab counts)
  const baseFilteredRms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedRms.filter((item) => {
      const m = item.member;
      if (selectedBranch !== 'ALL') {
        const unitKey = m.unitId || m.unitCode || m.unitName || '';
        if (unitKey !== selectedBranch) return false;
      }
      if (q) {
        const hay = `${m.name} ${m.salesAccount} ${m.nik} ${m.username || ''} ${m.unitName || ''} ${m.position}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedRms, selectedBranch, searchQuery]);

  const rmStatusCounts = useMemo(() => {
    const counts = { ALL: baseFilteredRms.length, RED: 0, YELLOW: 0, GREEN: 0, CUTI: 0 };
    for (const item of baseFilteredRms) counts[item.status] += 1;
    return counts;
  }, [baseFilteredRms]);

  const visibleRms = useMemo(() => {
    if (statusFilter === 'ALL') return baseFilteredRms;
    return baseFilteredRms.filter((item) => item.status === statusFilter);
  }, [baseFilteredRms, statusFilter]);

  const activeCounts = isHqLevel1 ? headStatusCounts : rmStatusCounts;

  const statusTabs: {
    key: PerformanceFilterKey;
    label: string;
    count: number;
    dotColor?: string;
  }[] = [
    { key: 'ALL', label: 'Semua', count: activeCounts.ALL },
    { key: 'RED', label: PERFORMANCE_STATUS_LABELS.RED, count: activeCounts.RED, dotColor: 'bg-[#DC2626]' },
    { key: 'YELLOW', label: PERFORMANCE_STATUS_LABELS.YELLOW, count: activeCounts.YELLOW, dotColor: 'bg-[#D97706]' },
    { key: 'GREEN', label: PERFORMANCE_STATUS_LABELS.GREEN, count: activeCounts.GREEN, dotColor: 'bg-[#15803D]' },
    { key: 'CUTI', label: PERFORMANCE_STATUS_LABELS.CUTI, count: activeCounts.CUTI, dotColor: 'bg-[#6B7280]' },
  ];

  function handleOpenBranchTeam(headUserId: string) {
    setSelectedHeadUserId(headUserId);
    onSelectedHeadChange?.(headUserId);
    setStatusFilter('ALL');
    setSearchQuery('');
  }

  function handleBackToBranchHeads() {
    setSelectedHeadUserId(null);
    onSelectedHeadChange?.(null);
    setStatusFilter('ALL');
    setSearchQuery('');
  }

  function handleRowKeyDown(e: React.KeyboardEvent, action: () => void) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      action();
    }
  }

  // Branch / unit header shown once above the table
  const currentBranchHeading = useMemo(() => {
    if (isHqLevel1) return spv?.unitName || 'Kantor Pusat';
    if (activeBranchHead) return activeBranchHead.unitName;
    if (selectedBranch !== 'ALL') {
      const found = branchOptions.find((b) => b.id === selectedBranch);
      if (found) return found.label;
    }
    return spv?.unitName || scopedRms[0]?.member.unitName || 'Bank Muamalat';
  }, [isHqLevel1, activeBranchHead, selectedBranch, branchOptions, spv?.unitName, scopedRms]);

  return (
    <div className="space-y-3 min-w-0">
      {bulkNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-[10px] px-4 py-3 flex items-start justify-between gap-3 text-[12px] text-emerald-800 font-medium">
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span className="break-words">{bulkNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setBulkNotice('')}
            aria-label="Tutup notifikasi"
            className="text-emerald-700 hover:text-emerald-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SINGLE CLEAN WHITE CARD: Header + Toolbar + Table/Cards */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        {/* Top Area inside Card: Context Heading + Toolbar + Optional Custom Dates */}
        <div className="px-4 sm:px-5 py-4 border-b border-[#E5E7EB] space-y-3">
          {/* Context Line: HQ Back Button (Level 2) + Single Branch Name Above Table */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {isHqDrillDown && activeBranchHead && (
                <button
                  type="button"
                  onClick={handleBackToBranchHeads}
                  className="h-[32px] px-2.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>Daftar Kepala Cabang</span>
                </button>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[15px] font-semibold text-[#111827] leading-snug truncate">
                    {isHqLevel1 ? 'Kepala Cabang / BM' : currentBranchHeading}
                  </h2>
                  {refreshing && (
                    <span className="text-[11px] font-medium text-[#6B7280]">Memperbarui...</span>
                  )}
                </div>
                <p className="text-[12px] text-[#6B7280] truncate tabular-nums">
                  {isHqLevel1
                    ? `${currentBranchHeading} · ${visibleHeads.length} Kepala Cabang · ${shortRangeLabel} (${rangeDays} hr)`
                    : activeBranchHead
                    ? `Kepala Cabang: ${activeBranchHead.head.name} · ${visibleRms.length} RM · ${shortRangeLabel} (${rangeDays} hr)`
                    : `${visibleRms.length} RM · ${shortRangeLabel} (${rangeDays} hr)`}
                </p>
              </div>
            </div>
          </div>

          {/* Toolbar Row: Search + Date Range Dropdown (+ optional Branch dropdown) + Secondary Team Leads Report */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
              {/* Search Name / NIK */}
              <div className="relative flex-1 sm:max-w-[280px] min-w-0">
                <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isHqLevel1 ? 'Cari kepala cabang atau unit...' : 'Cari nama atau NIK...'}
                  aria-label={isHqLevel1 ? 'Cari kepala cabang atau unit' : 'Cari nama atau NIK'}
                  className="w-full h-[38px] lg:h-[36px] pl-9 pr-8 rounded-lg bg-white border border-[#D1D5DB] text-[13px] lg:text-[12.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5B2C91]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Hapus pencarian"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#374151]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Optional Multi-Branch Filter (non-HQ regional supervisors only) */}
              {showBranchFilter && (
                <div className="relative sm:w-[200px] min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label="Filter cabang"
                    value={selectedBranch}
                    onChange={(e) => setSelectedBranch(e.target.value)}
                    className="w-full appearance-none h-[38px] lg:h-[36px] pl-8 pr-7 rounded-lg bg-white border border-[#D1D5DB] text-[13px] lg:text-[12.5px] font-medium text-[#111827] focus:outline-none focus:border-[#5B2C91] truncate cursor-pointer"
                  >
                    <option value="ALL">Semua Cabang</option>
                    {branchOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              )}

              {/* Date Range Dropdown (7d, 14d, 30d, Bulan Ini, Custom) */}
              <div className="relative sm:w-[168px] shrink-0">
                <Calendar className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  aria-label="Rentang tanggal"
                  value={datePreset}
                  onChange={(e) => handleSelectPreset(e.target.value as DateRangePreset)}
                  className="w-full appearance-none h-[38px] lg:h-[36px] pl-8 pr-7 rounded-lg bg-white border border-[#D1D5DB] text-[13px] lg:text-[12.5px] font-medium text-[#111827] focus:outline-none focus:border-[#5B2C91] cursor-pointer"
                >
                  <option value="7d">7 Hari Terakhir</option>
                  <option value="14d">14 Hari Terakhir</option>
                  <option value="30d">30 Hari Terakhir</option>
                  <option value="mtd">Bulan Ini</option>
                  <option value="custom">Custom Tanggal</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Status Filter Dropdown (Desktop: sejajar di kanan filter tanggal; Mobile: di bawah filter tanggal) */}
              <div className="relative w-full sm:w-auto sm:min-w-[205px] shrink-0">
                <select
                  aria-label="Filter status performa"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as PerformanceFilterKey)}
                  className="w-full appearance-none h-[38px] lg:h-[36px] pl-3 pr-8 rounded-lg bg-white border border-[#D1D5DB] text-[13px] lg:text-[12.5px] font-medium text-[#111827] focus:outline-none focus:border-[#5B2C91] cursor-pointer tabular-nums"
                >
                  {statusTabs.map((tab) => (
                    <option key={tab.key} value={tab.key}>
                      {`Status: ${tab.label} (${tab.count})`}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            {/* Primary Solid Purple Button: Team Leads Report */}
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadTeamReport}
              className="h-[38px] lg:h-[36px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:opacity-60 text-white text-[13px] lg:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-white shrink-0" />
              <span>{downloading ? 'Mengunduh...' : 'Team Leads Report'}</span>
            </button>
          </div>

          {/* Custom Date Inputs (ONLY visible when datePreset === 'custom') */}
          {datePreset === 'custom' && (
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 pt-0.5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                <label htmlFor="mt-start-date" className="text-[11.5px] font-medium text-[#6B7280] shrink-0">
                  Dari
                </label>
                <input
                  id="mt-start-date"
                  type="date"
                  value={startDate}
                  max={todayKey}
                  onChange={(e) => handleChangeStartDate(e.target.value)}
                  className="w-full sm:w-[140px] h-[36px] px-2.5 rounded-lg bg-white border border-[#D1D5DB] text-[12.5px] text-[#111827] focus:outline-none focus:border-[#5B2C91] tabular-nums"
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                <label htmlFor="mt-end-date" className="text-[11.5px] font-medium text-[#6B7280] shrink-0">
                  Sampai
                </label>
                <input
                  id="mt-end-date"
                  type="date"
                  value={endDate}
                  max={todayKey}
                  onChange={(e) => handleChangeEndDate(e.target.value)}
                  className="w-full sm:w-[140px] h-[36px] px-2.5 rounded-lg bg-white border border-[#D1D5DB] text-[12.5px] text-[#111827] focus:outline-none focus:border-[#5B2C91] tabular-nums"
                />
              </div>
            </div>
          )}
        </div>

        {/* Content Body: Loading / Error / Empty / HQ Level 1 / RM View */}
        {loading ? (
          <div className="py-10 px-4 text-center text-[13px] text-[#6B7280]">
            Memuat data performa tim...
          </div>
        ) : errorMessage && members.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2.5">
            <p className="text-[13.5px] font-medium text-[#DC2626]">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="h-[34px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12.5px] font-semibold transition-colors"
            >
              Muat Ulang
            </button>
          </div>
        ) : isHqLevel1 ? (
          /* ================= HQ LEVEL 1: DAFTAR KEPALA CABANG / BM ================= */
          visibleHeads.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2.5">
              <p className="text-[13.5px] font-medium text-[#4B5563]">
                Tidak ada Kepala Cabang yang cocok dengan filter saat ini.
              </p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setSearchQuery('');
                }}
                className="h-[34px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12.5px] font-semibold transition-colors"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <>
              {/* Desktop 1440px: Clickable Branch Head Rows */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider">
                      <th className="py-2.5 pl-5 pr-3">Kepala Cabang / Unit</th>
                      <th className="py-2.5 px-3">Sebaran Status RM</th>
                      <th className="py-2.5 px-3 text-right">Leads Aktif</th>
                      <th className="py-2.5 px-3 text-right">Closing / Closed</th>
                      <th className="py-2.5 pl-2 pr-5 w-10" aria-label="Buka tim sales" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {visibleHeads.map((b) => (
                      <tr
                        key={b.head.userId}
                        role="button"
                        tabIndex={0}
                        aria-label={`Lihat tim sales ${b.head.name} (${b.unitName})`}
                        onClick={() => handleOpenBranchTeam(b.head.userId)}
                        onKeyDown={(e) => handleRowKeyDown(e, () => handleOpenBranchTeam(b.head.userId))}
                        className="group cursor-pointer hover:bg-[#F9FAFB] focus:outline-none focus-visible:bg-[#FAF8FD] transition-colors"
                      >
                        <td className="py-3.5 pl-5 pr-3 align-middle">
                          <div className="text-[13.5px] font-semibold text-[#111827] leading-snug">
                            {b.head.name}
                          </div>
                          <div className="text-[12px] text-[#6B7280] mt-0.5 flex items-center gap-1.5">
                            <span>{b.head.salesAccount}</span>
                            <span>·</span>
                            <span>{b.unitName}</span>
                            <span>·</span>
                            <span>{b.attendanceDisplay}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#374151]">
                              <Users className="w-3 h-3 text-[#6B7280]" />
                              {b.rmCount} RM
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                          <div className="inline-flex flex-nowrap items-center gap-2 text-[12px] font-semibold tabular-nums">
                            <span className="inline-flex items-center gap-1 text-[#DC2626]">
                              <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
                              <span>Di bawah target {b.redCount}</span>
                            </span>
                            <span className="text-[#E5E7EB]">·</span>
                            <span className="inline-flex items-center gap-1 text-[#B45309]">
                              <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                              <span>Mendekati {b.yellowCount}</span>
                            </span>
                            <span className="text-[#E5E7EB]">·</span>
                            <span className="inline-flex items-center gap-1 text-[#15803D]">
                              <span className="w-2 h-2 rounded-full bg-[#15803D]" />
                              <span>Tercapai {b.greenCount}</span>
                            </span>
                            <span className="text-[#E5E7EB]">·</span>
                            <span className="inline-flex items-center gap-1 text-[#6B7280]">
                              <span className="w-2 h-2 rounded-full bg-[#9CA3AF]" />
                              <span>Cuti {b.cutiCount}</span>
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap tabular-nums">
                          <div className="text-[13.5px] font-semibold text-[#111827]">
                            {b.totalActiveLeads}{' '}
                            <span className="text-[#9CA3AF] font-normal">/ {b.totalLeads}</span>
                          </div>
                          <div className="text-[11px] text-[#6B7280]">{b.totalClosedTotal} closed</div>
                        </td>

                        <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap tabular-nums">
                          <div className="text-[13.5px] font-semibold text-[#111827]">
                            {b.totalClosedTotal}{' '}
                            <span className="text-[11.5px] font-normal text-[#6B7280]">Closed</span>
                          </div>
                          <div className="text-[11px] text-[#6B7280]">
                            <span className={b.totalClosedWon > 0 ? 'font-semibold text-[#15803D]' : 'text-[#6B7280]'}>
                              {b.totalClosedWon} Won
                            </span>
                            {' · '}
                            <span>{b.totalClosedLost} Lost</span>
                          </div>
                        </td>

                        <td className="py-3.5 pl-2 pr-5 align-middle text-right">
                          <ChevronRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#111827] inline-block transition-colors" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile 412px: Stacked Clickable Branch Head Cards */}
              <div className="lg:hidden divide-y divide-[#F3F4F6]">
                {visibleHeads.map((b) => (
                  <div
                    key={b.head.userId}
                    role="button"
                    tabIndex={0}
                    aria-label={`Lihat tim sales ${b.head.name} (${b.unitName})`}
                    onClick={() => handleOpenBranchTeam(b.head.userId)}
                    onKeyDown={(e) => handleRowKeyDown(e, () => handleOpenBranchTeam(b.head.userId))}
                    className="p-4 cursor-pointer hover:bg-[#F9FAFB] active:bg-[#F3F4F6] focus:outline-none focus-visible:bg-[#FAF8FD] space-y-2.5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-semibold text-[#111827] truncate">
                          {b.head.name}
                        </div>
                        <div className="text-[12px] text-[#6B7280] mt-0.5 truncate">
                          {b.unitName} · {b.rmCount} RM · {b.attendanceDisplay}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#9CA3AF] shrink-0 mt-0.5" />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[11.5px] font-semibold tabular-nums">
                      <div className="flex items-center justify-center gap-1 py-1 px-2 rounded bg-[#FEE2E2] text-[#DC2626]">
                        <span>Di bawah target {b.redCount}</span>
                      </div>
                      <div className="flex items-center justify-center gap-1 py-1 px-2 rounded bg-[#FEF3C7] text-[#B45309]">
                        <span>Mendekati {b.yellowCount}</span>
                      </div>
                      <div className="flex items-center justify-center gap-1 py-1 px-2 rounded bg-[#DCFCE7] text-[#15803D]">
                        <span>Tercapai {b.greenCount}</span>
                      </div>
                      <div className="flex items-center justify-center gap-1 py-1 px-2 rounded bg-[#F3F4F6] text-[#4B5563]">
                        <span>Cuti {b.cutiCount}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6B7280] tabular-nums">
                      <span>
                        Leads aktif:{' '}
                        <strong className="text-[#111827]">
                          {b.totalActiveLeads} / {b.totalLeads}
                        </strong>
                      </span>
                      <span>
                        Closed: <strong className="text-[#111827]">{b.totalClosedTotal}</strong>{' '}
                        (
                        <strong className={b.totalClosedWon > 0 ? 'text-[#15803D]' : 'text-[#374151]'}>
                          {b.totalClosedWon} Won
                        </strong>
                        {' · '}
                        {b.totalClosedLost} Lost)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )
        ) : scopedRms.length === 0 ? (
          <div className="py-10 px-4 text-center text-[13px] text-[#6B7280]">
            Belum ada data sales/RM dalam cakupan posisi/unit ini.
          </div>
        ) : visibleRms.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2.5">
            <p className="text-[13.5px] font-medium text-[#4B5563]">
              {statusFilter !== 'ALL'
                ? 'Tidak ada RM dengan status ini.'
                : 'Tidak ada RM yang cocok dengan filter saat ini.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setSelectedBranch('ALL');
                setSearchQuery('');
              }}
              className="h-[34px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12.5px] font-semibold transition-colors"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          /* ================= RM VIEW (SPV/BM LANGSUNG ATAU HQ LEVEL 2) ================= */
          <>
            {/* DESKTOP 1440px: CLEAN CLICKABLE TABLE (NO Status col, NO Action col, NO Progress Bars) */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider">
                    <th className="py-2.5 pl-5 pr-3">RM</th>
                    <th className="py-2.5 px-3 text-right">Avg Call / Hr</th>
                    <th className="py-2.5 px-3 text-right">Avg Visit / Hr</th>
                    <th className="py-2.5 px-3 text-right">Leads Aktif</th>
                    <th className="py-2.5 px-3 text-right">Closing / Closed</th>
                    <th className="py-2.5 pl-2 pr-5 text-right" aria-label="Buka detail leads RM" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {visibleRms.map((item) => {
                    const m = item.member;
                    const stStyle = TRAFFIC_LIGHT_STYLES[item.status];
                    const callColors = getMetricColorClasses(item.status, item.callMet);
                    const visitColors = getMetricColorClasses(item.status, item.visitMet);
                    const statusReason = getStatusReasonText(item);
                    const activeLeads = Number(m.activeLeads ?? m.activeCount ?? 0);
                    const closedTotal = Number(m.closedTotal ?? m.closedCount ?? 0);
                    const totalLeads = Number(m.totalLeads ?? activeLeads + closedTotal);
                    const closedWon = Math.min(Number(m.closedWon ?? item.closedWonCount ?? 0), closedTotal);
                    const closedLost = Number(m.closedLost ?? Math.max(0, closedTotal - closedWon));

                    return (
                      <tr
                        key={m.userId}
                        onClick={() => onSelectMember(m.userId, m.name)}
                        className="group cursor-pointer hover:bg-[#F9FAFB] transition-colors"
                      >
                        {/* Col 1: Status Dot (tooltip + aria-label) + RM Name; NIK · Check-in below */}
                        <td className="py-3.5 pl-5 pr-3 align-middle">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              title={statusReason}
                              aria-label={statusReason}
                              role="img"
                              className={`w-2.5 h-2.5 rounded-full shrink-0 mt-[5px] ${stStyle.dotClass}`}
                            />
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-semibold text-[#111827] leading-snug truncate">
                                {m.name}
                              </div>
                              <div className="text-[12px] text-[#6B7280] mt-0.5 truncate">
                                {m.salesAccount} · {item.attendanceDisplay}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Col 2: Avg Call / Hr (numeric only, colored by existing rule) */}
                        <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap tabular-nums">
                          {item.onLeave ? (
                            <span className="text-[13px] text-[#6B7280]">—</span>
                          ) : (
                            <span className={`text-[13.5px] font-semibold ${callColors.textClass}`}>
                              {formatAvgID(item.avgCall)}{' '}
                              <span className="text-[#9CA3AF] font-normal">/ {item.callTarget}</span>
                            </span>
                          )}
                        </td>

                        {/* Col 3: Avg Visit / Hr (numeric only, colored by existing rule) */}
                        <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap tabular-nums">
                          {item.onLeave ? (
                            <span className="text-[13px] text-[#6B7280]">—</span>
                          ) : (
                            <span className={`text-[13.5px] font-semibold ${visitColors.textClass}`}>
                              {formatAvgID(item.avgVisit)}{' '}
                              <span className="text-[#9CA3AF] font-normal">/ {item.visitTarget}</span>
                            </span>
                          )}
                        </td>

                        {/* Col 4: Leads Aktif (Aktif / Total) */}
                        <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap tabular-nums">
                          <div className="text-[13.5px] font-semibold text-[#111827]">
                            {activeLeads}{' '}
                            <span className="text-[#9CA3AF] font-normal">/ {totalLeads}</span>
                          </div>
                          <div className="text-[11px] text-[#6B7280]">{m.actionedCount} hari ini</div>
                        </td>

                        {/* Col 5: Closing / Closed (Closed total + Won · Lost) */}
                        <td className="py-3.5 px-3 align-middle text-right whitespace-nowrap tabular-nums">
                          <div className="text-[13.5px] font-semibold text-[#111827]">
                            {closedTotal}{' '}
                            <span className="text-[11.5px] font-normal text-[#6B7280]">Closed</span>
                          </div>
                          <div className="text-[11px] text-[#6B7280]">
                            <span className={closedWon > 0 ? 'font-semibold text-[#15803D]' : 'text-[#6B7280]'}>
                              {closedWon} Won
                            </span>
                            {' · '}
                            <span>{closedLost} Lost</span>
                          </div>
                        </td>

                        {/* Trailing action (Bulk Reassign when RM is on leave) + chevron */}
                        <td className="py-3.5 pl-2 pr-5 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {item.onLeave && m.role !== 'SPV' && m.role !== 'HQ' && (
                              <button
                                type="button"
                                disabled={m.activeCount === 0}
                                title={
                                  m.activeCount === 0
                                    ? 'Tidak ada lead aktif (Open/Pending)'
                                    : `Oper semua ${m.activeCount} lead aktif dari ${m.name}`
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setBulkSourceRm({
                                    userId: m.userId,
                                    name: m.name,
                                    salesAccount: m.salesAccount,
                                    unitId: m.unitId,
                                    unitName: m.unitName,
                                    activeCount: m.activeCount,
                                  });
                                }}
                                className="h-[30px] px-2.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:bg-[#E5E7EB] disabled:text-[#6B7280] text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                                <span>Oper Semua Lead Aktif</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectMember(m.userId, m.name);
                              }}
                              onKeyDown={(e) => e.stopPropagation()}
                              className="h-[32px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                            >
                              <span>Detail</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* MOBILE 412px: CLEAN STACKED CLICKABLE RM CARDS (NO progress bars, 0 horizontal overflow) */}
            <div className="lg:hidden divide-y divide-[#F3F4F6]">
              {visibleRms.map((item) => {
                const m = item.member;
                const stStyle = TRAFFIC_LIGHT_STYLES[item.status];
                const callColors = getMetricColorClasses(item.status, item.callMet);
                const visitColors = getMetricColorClasses(item.status, item.visitMet);
                const statusReason = getStatusReasonText(item);
                const activeLeads = Number(m.activeLeads ?? m.activeCount ?? 0);
                const closedTotal = Number(m.closedTotal ?? m.closedCount ?? 0);
                const totalLeads = Number(m.totalLeads ?? activeLeads + closedTotal);
                const closedWon = Math.min(Number(m.closedWon ?? item.closedWonCount ?? 0), closedTotal);
                const closedLost = Number(m.closedLost ?? Math.max(0, closedTotal - closedWon));

                return (
                  <div
                    key={m.userId}
                    className="p-4 hover:bg-[#F9FAFB] space-y-2.5 transition-colors"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`Buka leads ${m.name} (${statusReason})`}
                      onClick={() => onSelectMember(m.userId, m.name)}
                      onKeyDown={(e) => handleRowKeyDown(e, () => onSelectMember(m.userId, m.name))}
                      className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2C91]/25 rounded-md space-y-2.5"
                    >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          title={statusReason}
                          aria-label={statusReason}
                          role="img"
                          className={`w-2.5 h-2.5 rounded-full shrink-0 mt-[6px] ${stStyle.dotClass}`}
                        />
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-semibold text-[#111827] leading-snug truncate">
                            {m.name}
                          </div>
                          <div className="text-[12px] text-[#6B7280] mt-0.5 truncate">
                            {m.salesAccount} · {item.attendanceDisplay}
                          </div>
                        </div>
                      </div>
                    </div>

                    {item.onLeave ? (
                      <div className="pl-5 text-[12.5px] text-[#6B7280]">
                        Cuti resmi · dikecualikan dari target harian
                      </div>
                    ) : (
                      <div className="pl-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums">
                        <div>
                          <span className="text-[#6B7280]">Call </span>
                          <span className={`font-semibold ${callColors.textClass}`}>
                            {formatAvgID(item.avgCall)} / {item.callTarget}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#6B7280]">Visit </span>
                          <span className={`font-semibold ${visitColors.textClass}`}>
                            {formatAvgID(item.avgVisit)} / {item.visitTarget}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="pl-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#6B7280] tabular-nums">
                      <span>
                        Leads aktif:{' '}
                        <strong className="text-[#111827]">
                          {activeLeads} / {totalLeads}
                        </strong>{' '}
                        <span className="text-[11px]">({m.actionedCount} hr ini)</span>
                      </span>
                      <span>
                        Closed: <strong className="text-[#111827]">{closedTotal}</strong>{' '}
                        (
                        <strong className={closedWon > 0 ? 'text-[#15803D]' : 'text-[#374151]'}>
                          {closedWon} Won
                        </strong>
                        {' · '}
                        {closedLost} Lost)
                      </span>
                    </div>
                    </div>

                    <div className="pt-1 space-y-2">
                      {item.onLeave && m.role !== 'SPV' && m.role !== 'HQ' && (
                        <button
                          type="button"
                          disabled={m.activeCount === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            setBulkSourceRm({
                              userId: m.userId,
                              name: m.name,
                              salesAccount: m.salesAccount,
                              unitId: m.unitId,
                              unitName: m.unitName,
                              activeCount: m.activeCount,
                            });
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          className="w-full min-h-[44px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:bg-[#E5E7EB] disabled:text-[#6B7280] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                          <span>Oper Semua Lead Aktif ({m.activeCount})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectMember(m.userId, m.name);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <span>Detail</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Status Legend Footnote below table */}
      <p className="text-[12px] text-[#6B7280] leading-relaxed px-0.5 tabular-nums">
        <span className="font-semibold text-[#374151]">Keterangan status:</span>{' '}
        <span className="font-medium text-[#DC2626]">Di bawah target</span>: Call &lt; {callTarget}/hr &amp; Visit &lt;{' '}
        {visitTarget}/hr · <span className="font-medium text-[#B45309]">Mendekati</span>: salah satu target Call atau
        Visit tercapai · <span className="font-medium text-[#15803D]">Tercapai</span>: Call &ge; {callTarget}/hr &amp;
        Visit &ge; {visitTarget}/hr · <span className="font-medium text-[#4B5563]">Cuti</span>: cuti resmi.
      </p>

      {bulkSourceRm && (
        <BulkReassignModal
          sourceRm={bulkSourceRm}
          onClose={() => setBulkSourceRm(null)}
          onSuccess={(message) => {
            setBulkSourceRm(null);
            setBulkNotice(message);
            setReloadNonce((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
