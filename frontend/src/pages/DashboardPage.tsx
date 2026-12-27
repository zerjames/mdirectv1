import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  ArrowRight,
  ArrowUpDown,
  MapPin,
  FileSpreadsheet,
  Clock,
  X,
  CheckCircle2,
  Calendar,
  Users,
  Crown,
  AlertCircle,
} from 'lucide-react';
import {
  api,
  reportApiError,
  DashboardSummary,
  formatDateID,
  formatIDR,
  Lead,
  MasterData,
  TeamMember,
  User,
  VisitMapApiItem,
} from '../api';
import type { NavKey } from '../components/Layout';
import { VisitMapBranchOption, VisitMapCard, VisitMapPoint, VisitMapRmOption } from '../components/VisitMapCard';
import {
  getLeadPriorityScore,
  getMasterPriorityTokens,
  isLeadOverdue,
  isPriorityCustomer,
  MyLeadsQuickFilter,
} from '../utils/leadPriority';
import {
  CheckInMode,
  DailyCheckInRecord,
  formatWibClock,
  getWibDateKey,
  saveDailyCheckIn,
} from '../utils/checkInStorage';
import { isClosedBySystemLead, isClosedWonLead } from '../utils/leadOutcome';

interface DashboardPageProps {
  user: User;
  checkInRecord?: DailyCheckInRecord | null;
  onCheckInUpdated?: (record: DailyCheckInRecord) => void;
  onNewLead: () => void;
  onOpenLead: (leadId: string) => void;
  onNavigate: (nav: NavKey, opts?: { quickFilter?: MyLeadsQuickFilter }) => void;
  onSelectDownline: (memberKey: string, name?: string) => void;
  onAttendanceChange?: (attendance: string) => void;
}

type WorkMode = 'WFO' | 'WFH' | 'Leave';
type DateRangePreset = '7d' | '14d' | '30d' | 'mtd' | 'custom';
type DateSortOrder = 'asc' | 'desc';
type ChartSeriesFilter = 'all' | 'call' | 'visit';

interface DayActivityStat {
  key: string;
  label: string;
  shortDateLabel: string;
  fullDate: string;
  isToday: boolean;
  visit: number;
  call: number;
  total: number;
}

interface ProductStat {
  product: string;
  pipeline: number;
  closing: number;
  pipelineJt: number;
  closingJt: number;
  leadCount: number;
}

interface CustomerPriorityGroup {
  groupKey: string;
  clientName: string;
  referenceNo: string;
  segment: string;
  customerCategory: string;
  products: string[];
  totalAmount: number;
  priorityRank: 0 | 1 | 2; // 0 = Overdue, 1 = Pending Today, 2 = Actioned
  compositeRank: number;
  isMuamalatPrioritas: boolean;
  overdueDays: number;
  dueDate: string;
  visitLocation: string | null;
  primaryLeadId: string;
  leadCount: number;
}

interface EnrichedTeamMember extends TeamMember {
  overdueCount: number;
}

const RAW_COORD_REGEX = /-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/;
const ID_WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const ID_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const DAILY_CALL_TARGET = 10;
const DAILY_VISIT_TARGET = 2;

function parseDateKeyLocal(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDateKeyLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateKey(baseKey: string, deltaDays: number): string {
  const d = parseDateKeyLocal(baseKey);
  d.setDate(d.getDate() + deltaDays);
  return formatDateKeyLocal(d);
}

function diffDaysInclusive(startKey: string, endKey: string): number {
  const s = parseDateKeyLocal(startKey);
  const e = parseDateKeyLocal(endKey);
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

function toWibDateKeyFromIso(iso?: string | null): string | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return null;
  return getWibDateKey(dt);
}

function formatRangeShortID(startKey: string, endKey: string): string {
  const s = parseDateKeyLocal(startKey);
  const e = parseDateKeyLocal(endKey);
  const sDay = String(s.getDate()).padStart(2, '0');
  const eDay = String(e.getDate()).padStart(2, '0');
  const sMon = ID_MONTHS_SHORT[s.getMonth()];
  const eMon = ID_MONTHS_SHORT[e.getMonth()];
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
    return `${sDay}–${eDay} ${eMon} ${e.getFullYear()}`;
  }
  if (s.getFullYear() === e.getFullYear()) {
    return `${sDay} ${sMon}–${eDay} ${eMon} ${e.getFullYear()}`;
  }
  return `${sDay} ${sMon} ${s.getFullYear()}–${eDay} ${eMon} ${e.getFullYear()}`;
}

function formatDecimalID(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}

function getOverdueDays(dueDate?: string | null): number {
  if (!dueDate) return 0;
  const due = parseDateKeyLocal(dueDate.slice(0, 10));
  if (Number.isNaN(due.getTime())) return 0;
  const today = parseDateKeyLocal(getWibDateKey(new Date()));
  const diff = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

function sanitizeLocationText(loc?: string | null): string | null {
  if (!loc) return null;
  const trimmed = loc.trim();
  if (!trimmed) return null;
  if (RAW_COORD_REGEX.test(trimmed)) return 'Lokasi Visit Terverifikasi';
  return trimmed;
}

function formatCompactIDR(amount: number): string {
  const val = Number(amount || 0);
  if (val <= 0) return 'Rp 0';
  if (val >= 1_000_000_000) {
    const m = val / 1_000_000_000;
    const formatted = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: m % 1 === 0 ? 0 : 1,
      maximumFractionDigits: 2,
    }).format(m);
    return `Rp ${formatted} M`;
  }
  if (val >= 1_000_000) {
    const jt = val / 1_000_000;
    const formatted = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: jt < 10 && jt % 1 !== 0 ? 1 : 0,
      maximumFractionDigits: jt < 10 ? 1 : 0,
    }).format(jt);
    return `Rp ${formatted} Jt`;
  }
  if (val >= 1_000) {
    return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val / 1_000)} Rb`;
  }
  return formatIDR(val);
}

function formatJtNumber(jt: number): string {
  if (jt <= 0) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: jt < 10 && jt % 1 !== 0 ? 1 : 0,
    maximumFractionDigits: jt < 10 ? 1 : 0,
  }).format(jt);
}

function normalizeWorkMode(raw?: string | null): WorkMode {
  if (!raw) return 'WFO';
  const v = raw.trim().toLowerCase();
  if (v === 'wfh') return 'WFH';
  if (v === 'leave' || v === 'cuti') return 'Leave';
  return 'WFO';
}

export function DashboardPage({
  user,
  checkInRecord,
  onCheckInUpdated,
  onNewLead,
  onOpenLead,
  onNavigate,
  onSelectDownline,
  onAttendanceChange,
}: DashboardPageProps) {
  const isSpv = Boolean(user.canMonitorTeam || user.role === 'SPV' || user.role === 'HQ');
  const todayKey = useMemo(() => getWibDateKey(new Date()), []);

  // Global Date Range state (default: 7 Hari)
  const [datePreset, setDatePreset] = useState<DateRangePreset>('7d');
  const [startDate, setStartDate] = useState<string>(() => shiftDateKey(getWibDateKey(new Date()), -6));
  const [endDate, setEndDate] = useState<string>(() => getWibDateKey(new Date()));
  const [showMobileCustomDates, setShowMobileCustomDates] = useState<boolean>(false);

  // Chart interactive controls
  const [dateSortOrder, setDateSortOrder] = useState<DateSortOrder>('asc');
  const [seriesFilter, setSeriesFilter] = useState<ChartSeriesFilter>('all');

  const [workMode, setWorkMode] = useState<WorkMode>(() =>
    normalizeWorkMode(checkInRecord?.mode || user.attendanceToday)
  );

  useEffect(() => {
    if (checkInRecord?.mode) {
      setWorkMode(normalizeWorkMode(checkInRecord.mode));
    } else if (user.attendanceToday) {
      setWorkMode(normalizeWorkMode(user.attendanceToday));
    }
  }, [checkInRecord?.mode, user.attendanceToday]);

  const [leaveBanner, setLeaveBanner] = useState<string | null>(null);
  const [downloadingReport, setDownloadingReport] = useState(false);

  const [loading, setLoading] = useState(true);
  const [rangeLoading, setRangeLoading] = useState(false);
  const [master, setMaster] = useState<MasterData>({
    activities: [],
    activityResults: [],
    segments: [],
    products: [],
    settings: {},
  });
  const [allLeads, setAllLeads] = useState<Lead[]>([]);
  const [summaryData, setSummaryData] = useState<DashboardSummary | null>(null);
  const [apiVisits, setApiVisits] = useState<VisitMapApiItem[]>([]);
  const [members, setMembers] = useState<EnrichedTeamMember[]>([]);

  // Interactive chart hover/focus state & Mobile section tabs
  const [mobileTab, setMobileTab] = useState<'ringkasan' | 'peta' | 'grafik'>('ringkasan');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'priority' | 'due'>('all');
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [hoveredProduct, setHoveredProduct] = useState<string | null>(null);

  // Initial load: master data, leads, and team members
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    async function loadBaseData() {
      try {
        const masterRes = await api.master();
        if (!cancelled) setMaster(masterRes);

        if (isSpv) {
          const [teamRes, combinedLeads] = await Promise.all([
            api.monitoringTeam(), api.myLeads({ status: 'ALL', scope: 'team' }),
          ]);
          const enriched: EnrichedTeamMember[] = (teamRes.members || []).map((m) => ({
            ...m,
            overdueCount: m.overdueCount ?? combinedLeads.filter(l => l.ownerUserId === m.userId && isLeadOverdue(l, todayKey)).length,
          }));

          if (!cancelled) {
            setMembers(enriched);
            setAllLeads(combinedLeads);
          }
        } else {
          const leadsRes = await api.myLeads({ status: 'ALL' });
          if (!cancelled) {
            setAllLeads(leadsRes);
          }
        }
      } catch (error) {
        if (!cancelled) reportApiError(error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadBaseData();
    return () => {
      cancelled = true;
    };
  }, [isSpv, todayKey]);

  // Synchronized load whenever Global Date Range changes: Dashboard Summary + Team Visits
  useEffect(() => {
    let cancelled = false;
    setRangeLoading(true);

    async function loadRangeData() {
      try {
        const [sumRes, visitsRes] = await Promise.all([
          api.dashboardSummary({ startDate, endDate }),
          isSpv
            ? api.teamVisits({ startDate, endDate })
            : Promise.resolve([] as VisitMapApiItem[]),
        ]);
        if (!cancelled) {
          setSummaryData(sumRes);
          if (isSpv) setApiVisits(visitsRes);
        }
      } catch (error) {
        if (!cancelled) reportApiError(error);
      } finally {
        if (!cancelled) setRangeLoading(false);
      }
    }

    loadRangeData();
    return () => {
      cancelled = true;
    };
  }, [isSpv, startDate, endDate]);

  function handleSelectPreset(preset: Exclude<DateRangePreset, 'custom'>) {
    setDatePreset(preset);
    setShowMobileCustomDates(false);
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

  async function handleSwitchWorkMode(next: 'WFO' | 'WFH') {
    setLeaveBanner(null);
    try {
      const savedApi = await api.checkIn(next);
      const actualMode = (savedApi.workModeCode as CheckInMode) || next;
      setWorkMode(normalizeWorkMode(actualMode));
      onAttendanceChange?.(actualMode);
      const checkedDate = savedApi.checkedInAt ? new Date(savedApi.checkedInAt) : new Date();
      const updatedRec = saveDailyCheckIn(user.userId, {
        dateKey: savedApi.businessDate || todayKey,
        mode: actualMode,
        checkedInAtWib: `${formatWibClock(checkedDate)} WIB`,
        locationName:
          checkInRecord?.locationName ||
          (actualMode === 'WFH'
            ? 'Lokasi Kerja Jarak Jauh (Terverifikasi)'
            : `${user.unitName || 'Kantor Cabang Bank Muamalat'} (Terverifikasi)`),
        cutoffTime: master.settings.cutoff_time || '17:00',
      });
      onCheckInUpdated?.(updatedRec);
      setLeaveBanner(`Status kehadiran hari ini diperbarui ke ${actualMode} dan tersimpan di database.`);
    } catch (err: unknown) {
      setLeaveBanner(err instanceof Error ? err.message : 'Gagal memperbarui status kehadiran.');
    }
  }

  async function handleDownloadTeamReport() {
    setDownloadingReport(true);
    try {
      await api.downloadReport('team');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunduh Team Leads Report.';
      setLeaveBanner(msg);
    } finally {
      setDownloadingReport(false);
    }
  }

  const cutoffTime = master.settings.cutoff_time || '17:00';
  const rangeDays = useMemo(() => diffDaysInclusive(startDate, endDate), [startDate, endDate]);
  const shortRangeLabel = useMemo(() => formatRangeShortID(startDate, endDate), [startDate, endDate]);

  // Derived lead buckets:
  // - Realisasi Closing counts Closed Won ONLY, synchronized to [startDate, endDate]
  // - Overdue counts active overdue + Closed By System (excluded from Closing Won!)
  const leadStats = useMemo(() => {
    let activeCount = 0;
    let closedCount = 0;
    let closedWonCount = 0;
    let rangeClosedWonCount = 0;
    let closedLostCount = 0;
    let overdueCount = 0;
    let closedBySystemCount = 0;
    let pendingStatusCount = 0;
    let openStatusCount = 0;
    let closedAmount = 0;
    let rangeClosedWonAmount = 0;
    let activePipelineAmount = 0;
    let closedDonutAmt = 0;
    let closedLostDonutAmt = 0;
    let pendingDonutAmt = 0;
    let openDonutAmt = 0;
    let overdueDonutAmt = 0;

    for (const l of allLeads) {
      const amt = Number(l.amount || 0);
      const statusLower = l.status.toLowerCase();
      const isClosed = statusLower === 'closed';
      const isSystemClosed = isClosedBySystemLead(l, l.closedResult);

      if (isClosed) {
        closedCount += 1;
        if (isSystemClosed) {
          closedBySystemCount += 1;
          overdueCount += 1;
          overdueDonutAmt += amt;
        } else if (isClosedWonLead(l, l.closedResult)) {
          closedWonCount += 1;
          closedAmount += amt;
          closedDonutAmt += amt;
          const closeDateKey =
            toWibDateKeyFromIso(l.closedAt) ||
            toWibDateKeyFromIso(l.createdAt);
          if (!closeDateKey || (closeDateKey >= startDate && closeDateKey <= endDate)) {
            rangeClosedWonCount += 1;
            rangeClosedWonAmount += amt;
          }
        } else {
          closedLostCount += 1;
          closedLostDonutAmt += amt;
        }
      } else {
        activeCount += 1;
        activePipelineAmount += amt;
        const overdue = isLeadOverdue(l, todayKey);
        if (overdue) {
          overdueCount += 1;
          overdueDonutAmt += amt;
        } else if (statusLower === 'pending') {
          pendingStatusCount += 1;
          pendingDonutAmt += amt;
        } else {
          openStatusCount += 1;
          openDonutAmt += amt;
        }
      }
    }

    return {
      totalLeads: allLeads.length,
      activeCount,
      closedCount,
      closedWonCount,
      rangeClosedWonCount,
      closedLostCount,
      overdueCount,
      closedBySystemCount,
      pendingStatusCount,
      openStatusCount,
      closedAmount,
      rangeClosedWonAmount,
      activePipelineAmount,
      totalPipelineAmount: activePipelineAmount + closedAmount,
      donutAmounts: {
        closed: closedDonutAmt,
        closedLost: closedLostDonutAmt,
        pending: pendingDonutAmt,
        open: openDonutAmt,
        overdue: overdueDonutAmt,
      },
    };
  }, [allLeads, todayKey, startDate, endDate]);

  // Team attendance metrics (SPV / BM / RH / HQ)
  const teamStats = useMemo(() => {
    let wfo = 0;
    let wfh = 0;
    let leave = 0;

    for (const m of members) {
      const rawAtt = (m.attendanceToday || '').trim().toLowerCase();
      if (rawAtt === 'wfo') wfo += 1;
      else if (rawAtt === 'wfh') wfh += 1;
      else if (rawAtt === 'cuti' || rawAtt === 'leave') leave += 1;
    }

    const present = wfo + wfh;
    return {
      wfo,
      wfh,
      leave,
      present,
      totalMembers: members.length,
    };
  }, [members]);

  // Activity Trend synchronized with active [startDate, endDate]
  const rawRangeTrend = useMemo<DayActivityStat[]>(() => {
    const byDate = new Map<string, { visit: number; call: number; total: number }>();
    for (const item of summaryData?.activityTrend || []) {
      byDate.set(item.dateKey, {
        visit: Number(item.visit || 0),
        call: Number(item.call || 0),
        total: Number(item.total || Number(item.visit || 0) + Number(item.call || 0)),
      });
    }

    const days: DayActivityStat[] = [];
    const totalDays = diffDaysInclusive(startDate, endDate);
    for (let i = 0; i < totalDays; i++) {
      const key = shiftDateKey(startDate, i);
      const d = parseDateKeyLocal(key);
      const rec = byDate.get(key) || { visit: 0, call: 0, total: 0 };
      const dayNum = String(d.getDate()).padStart(2, '0');
      const monNum = String(d.getMonth() + 1).padStart(2, '0');
      days.push({
        key,
        label: totalDays <= 7 ? ID_WEEKDAYS[d.getDay()] : `${dayNum}/${monNum}`,
        shortDateLabel: `${dayNum} ${ID_MONTHS_SHORT[d.getMonth()]}`,
        fullDate: d.toLocaleDateString('id-ID', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        isToday: key === todayKey,
        visit: rec.visit,
        call: rec.call,
        total: rec.call + rec.visit,
      });
    }
    return days;
  }, [summaryData, startDate, endDate, todayKey]);

  // Sorted trend according to Urut Tanggal toggle (Terlama -> Terbaru <-> Terbaru -> Terlama)
  const displayedTrend = useMemo<DayActivityStat[]>(() => {
    return dateSortOrder === 'asc' ? rawRangeTrend : [...rawRangeTrend].reverse();
  }, [rawRangeTrend, dateSortOrder]);

  // Average Call / Hari & Average Visit / Hari metrics (synced to active date range)
  const activityKpis = useMemo(() => {
    const totalCalls =
      summaryData?.totalCalls ?? rawRangeTrend.reduce((acc, d) => acc + d.call, 0);
    const totalVisits =
      summaryData?.totalVisits ?? rawRangeTrend.reduce((acc, d) => acc + d.visit, 0);
    const activeDays = Math.max(1, summaryData?.activeDays ?? rangeDays);
    const activeRmCount = Math.max(1, summaryData?.activeRmCount ?? 1);
    const avgCallPerDay =
      summaryData?.avgCallPerDay ??
      Number((totalCalls / (isSpv ? activeRmCount * activeDays : activeDays)).toFixed(1));
    const avgVisitPerDay =
      summaryData?.avgVisitPerDay ??
      Number((totalVisits / (isSpv ? activeRmCount * activeDays : activeDays)).toFixed(1));

    return {
      totalCalls,
      totalVisits,
      activeDays,
      activeRmCount,
      avgCallPerDay,
      avgVisitPerDay,
      callTarget: summaryData?.callTargetPerDay ?? DAILY_CALL_TARGET,
      visitTarget: summaryData?.visitTargetPerDay ?? DAILY_VISIT_TARGET,
    };
  }, [summaryData, rawRangeTrend, rangeDays, isSpv]);

  // Product breakdown (Pipeline vs Closing Won in Rp Juta, Closing Won synced to active range)
  const productStats = useMemo<ProductStat[]>(() => {
    const map = new Map<string, { pipeline: number; closing: number; leadCount: number }>();
    for (const l of allLeads) {
      const prod = (l.product || 'OTHERS').trim();
      const cur = map.get(prod) || { pipeline: 0, closing: 0, leadCount: 0 };
      const amt = Number(l.amount || 0);
      cur.pipeline += amt;
      if (isClosedWonLead(l, l.closedResult)) {
        const closeDateKey = toWibDateKeyFromIso(l.closedAt) || toWibDateKeyFromIso(l.createdAt);
        if (!closeDateKey || (closeDateKey >= startDate && closeDateKey <= endDate)) {
          cur.closing += amt;
        }
      }
      cur.leadCount += 1;
      map.set(prod, cur);
    }
    return Array.from(map.entries())
      .map(([product, v]) => ({
        product,
        pipeline: v.pipeline,
        closing: v.closing,
        pipelineJt: v.pipeline / 1_000_000,
        closingJt: v.closing / 1_000_000,
        leadCount: v.leadCount,
      }))
      .sort((a, b) => b.pipeline - a.pipeline || b.closing - a.closing)
      .slice(0, 6);
  }, [allLeads, startDate, endDate]);

  const maxProductPipeline = useMemo(
    () => Math.max(1, ...productStats.map((p) => p.pipeline)),
    [productStats]
  );

  const masterPriorityTokens = useMemo(() => getMasterPriorityTokens(master), [master]);

  // Multi-product customer priority grouping (RM): active leads sorted by Muamalat Prioritas & due date
  const customerGroups = useMemo<CustomerPriorityGroup[]>(() => {
    const activeLeads = allLeads.filter((l) => l.status.toLowerCase() !== 'closed');
    const byCustomer = new Map<string, Lead[]>();

    for (const l of activeLeads) {
      const key = (l.referenceNo || '').trim() || l.clientName.trim().toUpperCase();
      const list = byCustomer.get(key) || [];
      list.push(l);
      byCustomer.set(key, list);
    }

    const groups: CustomerPriorityGroup[] = [];
    for (const [groupKey, list] of byCustomer.entries()) {
      const ranked = list.map((l) => {
        const overdue = isLeadOverdue(l, todayKey);
        const rank: 0 | 1 | 2 = overdue ? 0 : !l.actionedToday ? 1 : 2;
        const compositeRank = getLeadPriorityScore(l, todayKey, masterPriorityTokens);
        const isPriority = isPriorityCustomer(l, masterPriorityTokens);
        return { lead: l, rank, compositeRank, isPriority, overdueDays: overdue ? getOverdueDays(l.dueDate) : 0 };
      });
      ranked.sort((a, b) => {
        if (a.compositeRank !== b.compositeRank) return a.compositeRank - b.compositeRank;
        const da = a.lead.dueDate || '9999-12-31';
        const db = b.lead.dueDate || '9999-12-31';
        if (da !== db) return da.localeCompare(db);
        return Number(b.lead.amount || 0) - Number(a.lead.amount || 0);
      });

      const primary = ranked[0];
      const products: string[] = [];
      for (const item of list) {
        const p = (item.product || '').trim();
        if (p && !products.includes(p)) products.push(p);
      }

      const isMuamalatPrioritas = ranked.some((r) => r.isPriority);
      const visitLocation =
        list.map((l) => sanitizeLocationText(l.lastVisitLocation)).find((v) => v !== null) ?? null;

      const compositeRank =
        primary.rank === 0
          ? isMuamalatPrioritas
            ? 0
            : 1
          : primary.rank === 1
          ? isMuamalatPrioritas
            ? 2
            : 3
          : isMuamalatPrioritas
          ? 4
          : 5;

      groups.push({
        groupKey,
        clientName: primary.lead.clientName,
        referenceNo: primary.lead.referenceNo,
        segment: primary.lead.segment,
        customerCategory: primary.lead.customerCategory,
        products,
        totalAmount: list.reduce((sum, l) => sum + Number(l.amount || 0), 0),
        priorityRank: primary.rank,
        compositeRank,
        isMuamalatPrioritas,
        overdueDays: primary.overdueDays,
        dueDate: primary.lead.dueDate,
        visitLocation,
        primaryLeadId: primary.lead.leadId,
        leadCount: list.length,
      });
    }

    groups.sort((a, b) => {
      if (a.compositeRank !== b.compositeRank) return a.compositeRank - b.compositeRank;
      const da = a.dueDate || '9999-12-31';
      const db = b.dueDate || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      return b.totalAmount - a.totalAmount;
    });

    return groups;
  }, [allLeads, todayKey, masterPriorityTokens]);

  const filteredCustomerGroups = useMemo(() => {
    if (priorityFilter === 'priority') return customerGroups.filter((g) => g.isMuamalatPrioritas);
    if (priorityFilter === 'due') return customerGroups.filter((g) => g.priorityRank === 0 || g.priorityRank === 1);
    return customerGroups;
  }, [customerGroups, priorityFilter]);

  const priorityFilterCounts = useMemo(
    () => ({
      all: customerGroups.length,
      priority: customerGroups.filter((g) => g.isMuamalatPrioritas).length,
      due: customerGroups.filter((g) => g.priorityRank === 0 || g.priorityRank === 1).length,
    }),
    [customerGroups]
  );

  // Donut segments definition (Closed Won, Pending, Open, Overdue incl. Closed By System, Closed Lost)
  const donutSegments = useMemo(() => {
    const total = leadStats.totalLeads;
    const raw = [
      {
        key: 'closed',
        label: 'Closed Won (Berhasil)',
        shortLabel: 'Closed Won',
        count: leadStats.closedWonCount,
        amount: leadStats.donutAmounts.closed,
        color: '#059669',
        textColor: 'text-[#059669]',
      },
      {
        key: 'pending',
        label: 'Pending (Proses)',
        shortLabel: 'Pending',
        count: leadStats.pendingStatusCount,
        amount: leadStats.donutAmounts.pending,
        color: '#C59B48',
        textColor: 'text-[#B4842D]',
      },
      {
        key: 'open',
        label: 'Open (Baru)',
        shortLabel: 'Open',
        count: leadStats.openStatusCount,
        amount: leadStats.donutAmounts.open,
        color: '#5B2C91',
        textColor: 'text-[#5B2C91]',
      },
      {
        key: 'overdue',
        label: 'Overdue',
        shortLabel: 'Overdue',
        count: leadStats.overdueCount,
        amount: leadStats.donutAmounts.overdue,
        color: '#DC2626',
        textColor: 'text-[#DC2626]',
      },
      ...(leadStats.closedLostCount > 0
        ? [
            {
              key: 'closed-lost',
              label: 'Tidak Lanjut / Batal',
              shortLabel: 'Closed Lost',
              count: leadStats.closedLostCount,
              amount: leadStats.donutAmounts.closedLost,
              color: '#9CA3AF',
              textColor: 'text-[#6B7280]',
            },
          ]
        : []),
    ];

    const r = 48;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    return raw.map((seg) => {
      const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
      const fraction = total > 0 ? seg.count / total : 0;
      const dashLength = fraction * circumference;
      const dashOffset = -offset;
      offset += dashLength;
      return { ...seg, pct, dashLength, dashOffset, circumference, r };
    });
  }, [leadStats]);

  const activeDonutSeg = donutSegments.find((s) => s.key === hoveredSlice) || null;
  const activeDayStat = displayedTrend.find((d) => d.key === hoveredDay) || null;
  const activeProductStat = productStats.find((p) => p.product === hoveredProduct) || null;

  // Chart Y-axis & dashed benchmark line based on active seriesFilter
  const rmMultiplier = isSpv ? activityKpis.activeRmCount : 1;
  const chartBenchmark = useMemo(() => {
    if (seriesFilter === 'call') return activityKpis.callTarget * rmMultiplier;
    if (seriesFilter === 'visit') return activityKpis.visitTarget * rmMultiplier;
    return activityKpis.visitTarget * rmMultiplier;
  }, [seriesFilter, rmMultiplier, activityKpis.callTarget, activityKpis.visitTarget]);

  const chartBenchmarkLabel = useMemo(() => {
    if (seriesFilter === 'call') return `Patokan Call (${activityKpis.callTarget * rmMultiplier}/hr)`;
    if (seriesFilter === 'visit') return `Patokan Visit (${activityKpis.visitTarget * rmMultiplier}/hr)`;
    return `Target ${activityKpis.callTarget}C·${activityKpis.visitTarget}V${isSpv ? ' / RM' : ''}`;
  }, [seriesFilter, rmMultiplier, isSpv, activityKpis.callTarget, activityKpis.visitTarget]);

  const chartMaxVal = useMemo(() => {
    const maxData = Math.max(
      0,
      ...displayedTrend.map((d) =>
        seriesFilter === 'call' ? d.call : seriesFilter === 'visit' ? d.visit : d.total
      )
    );
    const baseMax = Math.max(chartBenchmark + 2, maxData + 1, 5);
    if (baseMax <= 6) return Math.ceil(baseMax);
    return Math.ceil(baseMax / 2) * 2;
  }, [displayedTrend, seriesFilter, chartBenchmark]);

  const yTicks = useMemo(() => {
    const step = chartMaxVal <= 6 ? 1 : chartMaxVal <= 12 ? 2 : Math.ceil(chartMaxVal / 5 / 2) * 2;
    const ticks: number[] = [];
    for (let v = 0; v <= chartMaxVal; v += step) {
      ticks.push(v);
    }
    if (ticks[ticks.length - 1] !== chartMaxVal) ticks.push(chartMaxVal);
    return ticks;
  }, [chartMaxVal]);

  // Geotagged RM Visit points directly from /api/v1/team/visits (strictly Pending & Closed, valid finite coords, zero raw coords)
  const visitMapPoints = useMemo<VisitMapPoint[]>(() => {
    if (!isSpv) return [];
    const points: VisitMapPoint[] = [];
    for (const v of apiVisits) {
      const s = (v.status || '').trim().toLowerCase();
      if (s !== 'pending' && s !== 'closed') continue;
      if (v.lat === null || v.lat === undefined || v.lng === null || v.lng === undefined) continue;
      if ((typeof v.lat === 'string' && String(v.lat).trim() === '') || (typeof v.lng === 'string' && String(v.lng).trim() === '')) continue;
      const lat = Number(v.lat);
      const lng = Number(v.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      points.push({
        id: v.id,
        leadId: v.leadId,
        clientName: v.clientName,
        rmNik: v.rmNik,
        rmName: v.rmName,
        branchId: v.branchId || null,
        branchCode: v.branchCode || null,
        branchName: v.branchName || null,
        branchRegion: v.branchRegion || null,
        bmName: v.bmName || null,
        product: v.product,
        status: v.status,
        amount: Number(v.amount || 0),
        activityType: v.activityType,
        activityResult: v.activityResult,
        visitLocation: sanitizeLocationText(v.visitLocation) || 'Lokasi Visit Terverifikasi',
        lat,
        lng,
        visitedAt: v.visitedAt,
        photoPath: v.photoPath || null,
        photoName: v.photoName || null,
      });
    }
    return points;
  }, [isSpv, apiVisits]);

  // Distinct branches for RH/HQ cascading branch -> RM filter
  const visitMapBranchOptions = useMemo<VisitMapBranchOption[]>(() => {
    const map = new Map<string, VisitMapBranchOption>();
    const bmByUnit = new Map<string, string>();
    for (const m of members) {
      const bId = m.unitId || m.unitName || '';
      if (!bId) continue;
      if (m.role === 'SPV' && !bmByUnit.has(bId)) {
        bmByUnit.set(bId, m.name);
      }
    }
    for (const m of members) {
      if (m.role === 'HQ') continue;
      const bId = m.unitId || m.unitName || '';
      if (!bId) continue;
      if (!map.has(bId)) {
        map.set(bId, {
          branchId: bId,
          branchName: m.unitName || bId,
          bmName: bmByUnit.get(bId) || null,
          region: m.region || null,
        });
      }
    }
    for (const v of visitMapPoints) {
      const bId = v.branchId || v.branchName || '';
      if (!bId) continue;
      if (!map.has(bId)) {
        map.set(bId, {
          branchId: bId,
          branchName: v.branchName || bId,
          bmName: v.bmName || bmByUnit.get(bId) || null,
          region: v.branchRegion || null,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.branchName.localeCompare(b.branchName));
  }, [members, visitMapPoints]);

  const isMultiBranchSupervisor = useMemo(
    () => user.role === 'HQ' || visitMapBranchOptions.length > 1,
    [user.role, visitMapBranchOptions.length]
  );

  const visitMapRmOptions = useMemo<VisitMapRmOption[]>(() => {
    const rmOnly = members.filter((m) => m.role === 'RM');
    const source = rmOnly.length > 0 ? rmOnly : members;
    return source.map((m) => ({
      nik: m.nik,
      name: m.name,
      branchId: m.unitId || m.unitName || null,
      branchName: m.unitName || null,
    }));
  }, [members]);

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* MOBILE SECTION TABS (< lg, 35+ ergonomics, Desktop lg+ stays full view) */}
      <div
        role="tablist"
        aria-label="Bagian Dashboard"
        className={`lg:hidden grid gap-2 ${isSpv ? 'grid-cols-3' : 'grid-cols-2'}`}
      >
        {(isSpv
          ? ([
              { key: 'ringkasan', label: 'Ringkasan' },
              { key: 'peta', label: 'Peta Visit' },
              { key: 'grafik', label: 'Grafik' },
            ] as const)
          : ([
              { key: 'ringkasan', label: 'Ringkasan' },
              { key: 'grafik', label: 'Grafik' },
            ] as const)
        ).map((t) => {
          const active = mobileTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobileTab(t.key)}
              className={`min-h-[46px] px-2.5 rounded-xl text-[14px] font-semibold transition-colors ${
                active
                  ? 'bg-[#5B2C91] hover:bg-[#4A1E7A] text-white shadow-sm'
                  : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. BAR STATUS KERJA & AKSI CEPAT (Adaptif RM vs Supervisor/BM/RH/HQ) */}
      <div
        className={`bg-white border border-[#E5E7EB] rounded-xl p-4 lg:px-5 lg:py-3.5 ${
          mobileTab === 'ringkasan' ? 'block' : 'hidden lg:block'
        }`}
      >
        {isSpv ? (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 lg:gap-2.5">
              <span className="text-[14px] lg:text-[13px] font-bold text-[#111827] mr-1">Kehadiran Tim Hari Ini:</span>
              <span className="inline-flex items-center gap-1.5 h-[32px] lg:h-[30px] px-3 lg:px-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[13px] lg:text-[12px] font-semibold text-emerald-700 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                WFO: {teamStats.wfo}
              </span>
              <span className="inline-flex items-center gap-1.5 h-[32px] lg:h-[30px] px-3 lg:px-2.5 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] text-[13px] lg:text-[12px] font-semibold text-[#5B2C91] tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-[#5B2C91]" />
                WFH: {teamStats.wfh}
              </span>
              <span className="inline-flex items-center gap-1.5 h-[32px] lg:h-[30px] px-3 lg:px-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[13px] lg:text-[12px] font-semibold text-amber-800 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Cuti: {teamStats.leave}
              </span>
              <span className="text-[13px] lg:text-[12px] text-[#4B5563] lg:text-[#6B7280] inline-flex items-center gap-1.5 tabular-nums">
                <Users className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#9CA3AF]" />
                {teamStats.totalMembers} {user.role === 'HQ' ? 'Tim Termonitor' : 'Direct Downline'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between sm:justify-end gap-2.5">
              <div className="min-h-[40px] lg:min-h-0 lg:h-[34px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] inline-flex items-center justify-center sm:justify-start gap-1.5 text-[13px] lg:text-[12px] font-semibold text-[#111827] tabular-nums">
                <Clock className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#5B2C91]" />
                <span>Cut-Off EOD: {cutoffTime} WIB</span>
              </div>
              <button
                type="button"
                onClick={handleDownloadTeamReport}
                disabled={downloadingReport}
                className="min-h-[46px] lg:min-h-0 lg:h-[34px] px-4 lg:px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[14px] lg:text-[12px] font-semibold inline-flex items-center justify-center gap-2 lg:gap-1.5 transition-colors disabled:opacity-60"
              >
                <FileSpreadsheet className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                <span>{downloadingReport ? 'Mengunduh...' : 'Team Leads Report'}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop RM Bar */}
            <div className="hidden lg:flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[13px] font-bold text-[#111827]">Status Kerja Hari Ini:</span>
                <button
                  type="button"
                  onClick={() => handleSwitchWorkMode('WFO')}
                  className={`h-[32px] px-3 rounded-lg border text-[12px] inline-flex items-center gap-1.5 transition-colors ${
                    workMode === 'WFO'
                      ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                      : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#5B2C91] hover:border-[#5B2C91] hover:text-white'
                  }`}
                >
                  {workMode === 'WFO' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  <span>{workMode === 'WFO' ? 'WFO · Aktif' : 'WFO'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchWorkMode('WFH')}
                  className={`h-[32px] px-3 rounded-lg border text-[12px] inline-flex items-center gap-1.5 transition-colors ${
                    workMode === 'WFH'
                      ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                      : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#5B2C91] hover:border-[#5B2C91] hover:text-white'
                  }`}
                >
                  {workMode === 'WFH' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  <span>{workMode === 'WFH' ? 'WFH · Aktif' : 'WFH'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('my-leaves')}
                  className={`h-[32px] px-3 rounded-lg border text-[12px] inline-flex items-center gap-1.5 transition-colors ${
                    workMode === 'Leave'
                      ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                      : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#5B2C91] hover:border-[#5B2C91] hover:text-white'
                  }`}
                >
                  {workMode === 'Leave' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  <span>{workMode === 'Leave' ? 'Cuti · Aktif' : 'Ajukan Cuti'}</span>
                </button>
                <span className="text-[12px] text-[#6B7280] pl-1 tabular-nums">
                  {workMode === 'Leave'
                    ? 'Status Cuti — Target harian dikecualikan'
                    : `Target RM: ${activityKpis.callTarget} Call & ${activityKpis.visitTarget} Visit / hari`}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="h-[34px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] inline-flex items-center text-[12px] font-semibold text-[#111827] tabular-nums">
                  Cut-Off EOD: {cutoffTime} WIB
                </div>
                <button
                  type="button"
                  onClick={onNewLead}
                  className="h-[34px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Own Lead</span>
                </button>
              </div>
            </div>

            {/* Mobile RM Bar (412px, 35+ ergonomics min-h-[44px]) */}
            <div className="lg:hidden space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-bold text-[#111827]">Status Kerja Hari Ini</span>
                <span className="text-[13px] font-semibold text-[#5B2C91] tabular-nums">
                  Cut-Off {cutoffTime} WIB
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleSwitchWorkMode('WFO')}
                  className={`min-h-[44px] rounded-lg border text-[13.5px] inline-flex items-center justify-center gap-1 transition-colors ${
                    workMode === 'WFO'
                      ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                      : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#5B2C91] hover:border-[#5B2C91] hover:text-white'
                  }`}
                >
                  <span>{workMode === 'WFO' ? 'WFO · Aktif' : 'WFO'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchWorkMode('WFH')}
                  className={`min-h-[44px] rounded-lg border text-[13.5px] inline-flex items-center justify-center gap-1 transition-colors ${
                    workMode === 'WFH'
                      ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                      : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#5B2C91] hover:border-[#5B2C91] hover:text-white'
                  }`}
                >
                  <span>{workMode === 'WFH' ? 'WFH · Aktif' : 'WFH'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('my-leaves')}
                  className={`min-h-[44px] rounded-lg border text-[13.5px] inline-flex items-center justify-center gap-1 transition-colors ${
                    workMode === 'Leave'
                      ? 'bg-[#5B2C91] border-[#5B2C91] text-white font-semibold shadow-sm'
                      : 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] font-semibold hover:bg-[#5B2C91] hover:border-[#5B2C91] hover:text-white'
                  }`}
                >
                  <span>{workMode === 'Leave' ? 'Cuti · Aktif' : 'Cuti'}</span>
                </button>
              </div>
              <div className="space-y-2.5 pt-0.5">
                <div className="text-[13px] text-[#4B5563] tabular-nums">
                  {workMode === 'Leave'
                    ? 'Status Cuti hari ini'
                    : `Target RM: ${activityKpis.callTarget} Call & ${activityKpis.visitTarget} Visit / hari`}
                </div>
                <button
                  type="button"
                  onClick={onNewLead}
                  className="w-full min-h-[46px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Own Lead</span>
                </button>
              </div>
            </div>
          </>
        )}

        {checkInRecord && (
          <div className="mt-3 pt-2.5 border-t border-[#F1F3F5] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] lg:text-[12px] text-[#4B5563]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827] tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#5B2C91] shrink-0" />
              <span>
                Check-In {checkInRecord.mode} · {checkInRecord.checkedInAtWib}
              </span>
            </span>
            <span className="hidden sm:inline text-[#D1D5DB]">|</span>
            <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
              <MapPin className="w-3.5 h-3.5 text-[#5B2C91] shrink-0" />
              <span className="truncate font-medium text-[#374151]">
                {sanitizeLocationText(checkInRecord.locationName) || 'Lokasi Terverifikasi'}
              </span>
            </span>
          </div>
        )}

        {leaveBanner && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] text-[12px] text-[#4A1E7A] flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#5B2C91] shrink-0" />
              <span>{leaveBanner}</span>
            </span>
            <button
              type="button"
              onClick={() => setLeaveBanner(null)}
              aria-label="Tutup notifikasi"
              className="text-[#6B7280] hover:text-[#111827] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 1B. GLOBAL DATE RANGE BAR (Sinkron KPI, Grafik Tren Call & Visit, Realisasi Closing & Peta Kunjungan RM) */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:px-5 lg:py-3">
        {/* Desktop Global Date Range Bar */}
        <div className="hidden lg:flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] mr-1 inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#5B2C91]" />
              <span>Rentang Tanggal</span>
            </span>
            {(
              [
                { key: '7d', label: '7 Hari' },
                { key: '14d', label: '14 Hari' },
                { key: '30d', label: '30 Hari' },
                { key: 'mtd', label: 'Bulan Ini' },
              ] as const
            ).map((opt) => {
              const active = datePreset === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectPreset(opt.key)}
                  className={`h-[32px] px-3 rounded-lg text-[12px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#5B2C91] hover:bg-[#4A1E7A] text-white shadow-sm'
                      : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}

            <div className="flex items-center gap-1.5 pl-1">
              <input
                type="date"
                aria-label="Tanggal mulai"
                value={startDate}
                max={todayKey}
                onChange={(e) => handleChangeStartDate(e.target.value)}
                className="h-[32px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
              />
              <span className="text-[12px] text-[#9CA3AF]">—</span>
              <input
                type="date"
                aria-label="Tanggal akhir"
                value={endDate}
                max={todayKey}
                onChange={(e) => handleChangeEndDate(e.target.value)}
                className="h-[32px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[11.5px] font-semibold text-[#5B2C91] tabular-nums">
            {isSpv
              ? `Range aktif: ${rangeDays} hari · Sinkron KPI, Grafik & Peta`
              : `Range aktif: ${rangeDays} hari (${shortRangeLabel})`}
          </span>
        </div>

        {/* Mobile Global Date Range Bar (412px, 44px buttons, 0 horizontal overflow) */}
        <div className="lg:hidden space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#6B7280] inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#5B2C91]" />
              <span>Rentang Tanggal</span>
            </span>
            <span className="text-[12.5px] font-semibold text-[#5B2C91] tabular-nums truncate">
              {shortRangeLabel} ({rangeDays} hr)
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { key: '7d', label: '7 Hari' },
                { key: '14d', label: '14 Hari' },
                { key: '30d', label: '30 Hari' },
                { key: 'mtd', label: 'Bln Ini' },
              ] as const
            ).map((opt) => {
              const active = datePreset === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleSelectPreset(opt.key)}
                  className={`min-h-[44px] px-1.5 rounded-lg text-[13px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#5B2C91] hover:bg-[#4A1E7A] text-white shadow-sm'
                      : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowMobileCustomDates((prev) => !prev)}
              className={`min-h-[44px] px-3 rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                datePreset === 'custom' || showMobileCustomDates
                  ? 'bg-[#5B2C91] text-white'
                  : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91]'
              }`}
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span>{showMobileCustomDates ? 'Tutup Custom' : 'Custom Tanggal'}</span>
            </button>
            <span className="px-2.5 py-1.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[12px] font-semibold text-[#5B2C91] tabular-nums">
              Range aktif: {rangeDays} hari
            </span>
          </div>

          {(showMobileCustomDates || datePreset === 'custom') && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="min-w-0">
                <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">Mulai</label>
                <input
                  type="date"
                  aria-label="Tanggal mulai mobile"
                  value={startDate}
                  max={todayKey}
                  onChange={(e) => handleChangeStartDate(e.target.value)}
                  className="w-full min-h-[44px] px-2 rounded-lg border border-[#D1D5DB] bg-white text-[13px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[11.5px] font-medium text-[#6B7280] mb-1">Sampai</label>
                <input
                  type="date"
                  aria-label="Tanggal akhir mobile"
                  value={endDate}
                  max={todayKey}
                  onChange={(e) => handleChangeEndDate(e.target.value)}
                  className="w-full min-h-[44px] px-2 rounded-lg border border-[#D1D5DB] bg-white text-[13px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. 4 KARTU KPI (Desktop 4 kolom, Mobile grid 2x2) */}
      {isSpv ? (
        /* PIMPINAN (BM / SPV / RH / HQ): 4 KPI BERSIH TANPA KARTU OVERDUE TIM */
        <div
          className={`grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 ${
            mobileTab === 'ringkasan' ? 'grid' : 'hidden lg:grid'
          }`}
        >
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:p-4">
            <div className="text-[13px] lg:text-[12px] font-medium text-[#4B5563] lg:text-[#6B7280]">Kehadiran Tim</div>
            <div className="text-[22px] lg:text-[26px] font-bold text-[#111827] mt-1 tabular-nums">
              {loading ? '...' : `${teamStats.present} / ${teamStats.totalMembers}`}
            </div>
            <div className="text-[12px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-1 tabular-nums truncate">
              {teamStats.wfo} WFO · {teamStats.wfh} WFH · {teamStats.leave} Cuti
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:p-4">
            <div className="text-[13px] lg:text-[12px] font-medium text-[#4B5563] lg:text-[#6B7280]">
              <span className="hidden sm:inline">Average Call Tim / Hari</span>
              <span className="sm:hidden">Avg Call Tim / Hr</span>
            </div>
            <div className="text-[22px] lg:text-[26px] font-bold text-[#5B2C91] mt-1 tabular-nums">
              {loading || rangeLoading ? '...' : `${formatDecimalID(activityKpis.avgCallPerDay)} / ${activityKpis.callTarget}`}
            </div>
            <div className="text-[12px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-1 tabular-nums truncate">
              <span className="hidden sm:inline">
                {activityKpis.totalCalls} Call · {activityKpis.activeDays} hari aktif · Target {activityKpis.callTarget}/hr
              </span>
              <span className="sm:hidden">
                {activityKpis.totalCalls} Call · Target {activityKpis.callTarget}/hr
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:p-4">
            <div className="text-[13px] lg:text-[12px] font-medium text-[#4B5563] lg:text-[#6B7280]">
              <span className="hidden sm:inline">Average Visit Tim / Hari</span>
              <span className="sm:hidden">Avg Visit Tim / Hr</span>
            </div>
            <div className="text-[22px] lg:text-[26px] font-bold text-[#9A7225] mt-1 tabular-nums">
              {loading || rangeLoading ? '...' : `${formatDecimalID(activityKpis.avgVisitPerDay)} / ${activityKpis.visitTarget}`}
            </div>
            <div className="text-[12px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-1 tabular-nums truncate">
              <span className="hidden sm:inline">
                {activityKpis.totalVisits} Visit · {activityKpis.activeDays} hari aktif · Target {activityKpis.visitTarget}/hr
              </span>
              <span className="sm:hidden">
                {activityKpis.totalVisits} Visit · Target {activityKpis.visitTarget}/hr
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:p-4">
            <div className="text-[13px] lg:text-[12px] font-medium text-[#4B5563] lg:text-[#6B7280]">
              <span className="hidden sm:inline">Realisasi Closing Cabang</span>
              <span className="sm:hidden">Closing Cabang</span>
            </div>
            <div className="text-[22px] lg:text-[26px] font-bold text-[#059669] mt-1 tabular-nums truncate">
              {loading ? '...' : formatCompactIDR(leadStats.rangeClosedWonAmount)}
            </div>
            <div className="text-[12px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-1 tabular-nums truncate">
              <span className="hidden sm:inline">
                {leadStats.rangeClosedWonCount} Closed Won · Kecualikan Lost
              </span>
              <span className="sm:hidden">
                {leadStats.rangeClosedWonCount} Won · Sesuai range
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* RM: Average Call / Hari, Average Visit / Hari, Overdue (Lewat Tenggat) Merah, Realisasi Closing */
        <div
          className={`grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 ${
            mobileTab === 'ringkasan' ? 'grid' : 'hidden lg:grid'
          }`}
        >
          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:p-4">
            <div className="text-[13px] lg:text-[12px] font-medium text-[#4B5563] lg:text-[#6B7280]">
              <span className="hidden sm:inline">Average Call / Hari</span>
              <span className="sm:hidden">Avg Call / Hari</span>
            </div>
            <div className="text-[22px] lg:text-[26px] font-bold text-[#5B2C91] mt-1 tabular-nums">
              {loading || rangeLoading ? '...' : `${formatDecimalID(activityKpis.avgCallPerDay)} / ${activityKpis.callTarget}`}
            </div>
            <div className="text-[12px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-1 tabular-nums truncate">
              <span className="hidden sm:inline">
                {activityKpis.totalCalls} Call · {activityKpis.activeDays} hari aktif · Target {activityKpis.callTarget}/hr
              </span>
              <span className="sm:hidden">
                {activityKpis.totalCalls} Call · Target {activityKpis.callTarget}/hr
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:p-4">
            <div className="text-[13px] lg:text-[12px] font-medium text-[#4B5563] lg:text-[#6B7280]">
              <span className="hidden sm:inline">Average Visit / Hari</span>
              <span className="sm:hidden">Avg Visit / Hari</span>
            </div>
            <div className="text-[22px] lg:text-[26px] font-bold text-[#9A7225] mt-1 tabular-nums">
              {loading || rangeLoading ? '...' : `${formatDecimalID(activityKpis.avgVisitPerDay)} / ${activityKpis.visitTarget}`}
            </div>
            <div className="text-[12px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-1 tabular-nums truncate">
              <span className="hidden sm:inline">
                {activityKpis.totalVisits} Visit · {activityKpis.activeDays} hari aktif · Target {activityKpis.visitTarget}/hr
              </span>
              <span className="sm:hidden">
                {activityKpis.totalVisits} Visit · Target {activityKpis.visitTarget}/hr
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('my-leads', { quickFilter: 'overdue' })}
            className="bg-[#FEF2F2] border border-[#FECACA] hover:border-[#FCA5A5] rounded-xl p-3.5 lg:p-4 text-left transition-colors"
          >
            <div className="text-[13px] lg:text-[12px] font-semibold text-[#B91C1C]">
              <span className="hidden sm:inline">Overdue (Lewat Tenggat)</span>
              <span className="sm:hidden">Overdue</span>
            </div>
            <div className="text-[22px] lg:text-[26px] font-bold text-[#DC2626] mt-1 tabular-nums">
              {loading ? '...' : `${leadStats.overdueCount} ${leadStats.overdueCount === 1 ? 'Lead' : 'Leads'}`}
            </div>
            <div className="text-[11px] font-semibold text-[#DC2626] mt-1 leading-snug">
              Termasuk Closed By System
            </div>
          </button>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:p-4">
            <div className="text-[13px] lg:text-[12px] font-medium text-[#4B5563] lg:text-[#6B7280]">
              Realisasi Closing
            </div>
            <div className="text-[22px] lg:text-[26px] font-bold text-[#059669] mt-1 tabular-nums truncate">
              {loading ? '...' : formatCompactIDR(leadStats.rangeClosedWonAmount)}
            </div>
            <div className="text-[12px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-1 tabular-nums truncate">
              <span className="hidden sm:inline">
                {leadStats.rangeClosedWonCount} Closed Won · Kecualikan Lost
              </span>
              <span className="sm:hidden">
                {leadStats.rangeClosedWonCount} Won · Sesuai range
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 3. GRAFIK ANALITIK BARIS ATAS: Tren Call & Visit per Tanggal (Kiri 7 col) + Komposisi Pipeline Donut (Kanan 5 col) */}
      <div
        className={`grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch ${
          mobileTab === 'grafik' ? 'grid' : 'hidden lg:grid'
        }`}
      >
        {/* Chart 1: Tren Call & Visit per Tanggal */}
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-4 lg:p-5 flex flex-col">
          <div className="flex flex-col gap-3 mb-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="text-[14px] lg:text-[15px] font-bold text-[#111827]">
                  {isSpv ? 'Tren Call & Visit Tim per Tanggal' : 'Tren Call & Visit per Tanggal'}
                </h2>
                <p className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                  Patokan 10 Call &amp; 2 Visit / hr · Ikut range aktif ({rangeDays} hari)
                </p>
              </div>

              {/* Sort Date Toggle Button (reverses X-axis real-time) */}
              <button
                type="button"
                onClick={() => setDateSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                className="min-h-[44px] lg:min-h-0 lg:h-[32px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] lg:text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {dateSortOrder === 'asc'
                    ? 'Urut Tanggal: Terlama -> Terbaru'
                    : 'Urut Tanggal: Terbaru -> Terlama'}
                </span>
              </button>
            </div>

            {/* Series Filter (Semua | Call | Visit) + Legend */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1.5">
                {(
                  [
                    { key: 'all', label: 'Semua' },
                    { key: 'call', label: 'Call' },
                    { key: 'visit', label: 'Visit' },
                  ] as const
                ).map((opt) => {
                  const active = seriesFilter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSeriesFilter(opt.key)}
                      className={`min-h-[44px] lg:min-h-0 lg:h-[30px] px-3 rounded-lg text-[13px] lg:text-[11.5px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#5B2C91] hover:bg-[#4A1E7A] text-white shadow-sm'
                          : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-medium text-[#4B5563]">
                {(seriesFilter === 'all' || seriesFilter === 'call') && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-[#5B2C91]" />
                    Call
                  </span>
                )}
                {(seriesFilter === 'all' || seriesFilter === 'visit') && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-[#C59B48]" />
                    Visit
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span className="w-3.5 border-t-2 border-dashed border-[#111827]" />
                  {chartBenchmarkLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Tooltip Strip */}
          <div className="min-h-[26px] mb-1.5 flex items-center justify-between text-[11px]">
            {activeDayStat ? (
              <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1 rounded-lg bg-[#111827] text-white tabular-nums">
                <span className="font-semibold">{activeDayStat.fullDate}</span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-[#8B5CF6]" />
                  Call: {activeDayStat.call}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-sm bg-[#C59B48]" />
                  Visit: {activeDayStat.visit}
                </span>
                <span className="font-semibold text-[#E9D5FF]">Total: {activeDayStat.total}</span>
              </div>
            ) : (
              <span className="text-[#9CA3AF]">
                Arahkan kursor atau ketuk batang grafik untuk rincian Call &amp; Visit per tanggal
              </span>
            )}
          </div>

          {/* Responsive SVG Bar Chart (scrolls internally ONLY if > 10 days so page stays 0 overflow) */}
          <div className="w-full flex-1 flex items-end overflow-x-auto pb-1">
            {(() => {
              const svgW = Math.max(560, displayedTrend.length * 46 + 54);
              const svgH = 228;
              const padLeft = 36;
              const padRight = 14;
              const padTop = 24;
              const padBottom = 36;
              const plotW = svgW - padLeft - padRight;
              const plotH = svgH - padTop - padBottom;
              const colW = plotW / Math.max(1, displayedTrend.length);
              const barW = Math.min(36, Math.max(16, colW * 0.52));
              const yPos = (val: number) => padTop + plotH - (val / chartMaxVal) * plotH;
              const benchmarkY = yPos(Math.min(chartBenchmark, chartMaxVal));

              return (
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  style={{ minWidth: displayedTrend.length > 10 ? `${svgW}px` : undefined }}
                  className="w-full h-auto overflow-visible"
                  role="img"
                  aria-label="Grafik Tren Call dan Visit per Tanggal"
                >
                  {/* Horizontal gridlines + Y labels */}
                  {yTicks.map((t) => {
                    const y = yPos(t);
                    const isBenchTick = t === chartBenchmark;
                    return (
                      <g key={t}>
                        <line
                          x1={padLeft}
                          x2={svgW - padRight}
                          y1={y}
                          y2={y}
                          stroke="#F3F4F6"
                          strokeWidth="1"
                        />
                        <text
                          x={padLeft - 9}
                          y={y + 4.5}
                          textAnchor="end"
                          fontSize="12.5"
                          fontWeight={isBenchTick ? '700' : '600'}
                          fill={isBenchTick ? '#111827' : '#6B7280'}
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {t}
                        </text>
                      </g>
                    );
                  })}

                  {/* Bars: Call (#5B2C91) + Visit (#C59B48) with direct value labels above bars */}
                  {displayedTrend.map((d, idx) => {
                    const cx = padLeft + colW * idx + colW / 2;
                    const x = cx - barW / 2;
                    const isHovered = hoveredDay === d.key;

                    const showCall = seriesFilter === 'all' || seriesFilter === 'call';
                    const showVisit = seriesFilter === 'all' || seriesFilter === 'visit';
                    const callVal = showCall ? d.call : 0;
                    const visitVal = showVisit ? d.visit : 0;
                    const totalVal = callVal + visitVal;

                    const callH = (callVal / chartMaxVal) * plotH;
                    const visitH = (visitVal / chartMaxVal) * plotH;
                    const callY = padTop + plotH - callH;
                    const visitY = callY - visitH;
                    const topY = visitVal > 0 ? visitY : callY;

                    return (
                      <g
                        key={d.key}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredDay(d.key)}
                        onMouseLeave={() => setHoveredDay(null)}
                        onClick={() => setHoveredDay((prev) => (prev === d.key ? null : d.key))}
                      >
                        <rect
                          x={padLeft + colW * idx + 3}
                          y={padTop}
                          width={Math.max(8, colW - 6)}
                          height={plotH}
                          rx="6"
                          fill={isHovered ? '#FAF8FD' : 'transparent'}
                        />

                        {totalVal === 0 ? (
                          <rect
                            x={x}
                            y={padTop + plotH - 4}
                            width={barW}
                            height={4}
                            rx="2"
                            fill="#E5E7EB"
                          />
                        ) : (
                          <>
                            {callVal > 0 && (
                              <rect
                                x={x}
                                y={callY}
                                width={barW}
                                height={Math.max(4, callH)}
                                rx={visitVal > 0 ? 0 : 4}
                                fill={isHovered ? '#4A1E7A' : '#5B2C91'}
                              />
                            )}
                            {visitVal > 0 && (
                              <rect
                                x={x}
                                y={visitY}
                                width={barW}
                                height={Math.max(4, visitH)}
                                rx="4"
                                fill={isHovered ? '#B58932' : '#C59B48'}
                              />
                            )}
                            {/* Direct value number above bar */}
                            <text
                              x={cx}
                              y={Math.max(14, topY - 6)}
                              textAnchor="middle"
                              fontSize="12.5"
                              fontWeight="700"
                              fill="#111827"
                              style={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                              {totalVal}
                            </text>
                          </>
                        )}

                        {/* X-axis label */}
                        <text
                          x={cx}
                          y={svgH - 12}
                          textAnchor="middle"
                          fontSize={displayedTrend.length > 10 ? '11' : '12.5'}
                          fontWeight={d.isToday || isHovered ? '700' : '600'}
                          fill={d.isToday || isHovered ? '#111827' : totalVal > 0 ? '#374151' : '#6B7280'}
                        >
                          {d.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Dashed Benchmark Line */}
                  <line
                    x1={padLeft}
                    x2={svgW - padRight}
                    y1={benchmarkY}
                    y2={benchmarkY}
                    stroke="#111827"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    pointerEvents="none"
                  />
                </svg>
              );
            })()}
          </div>
        </div>

        {/* Chart 2: Komposisi Status Pipeline (Donut Chart) */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-4 lg:p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-[14px] lg:text-[15px] font-bold text-[#111827]">Komposisi Status Pipeline</h2>
            <p className="hidden sm:block text-[12px] text-[#6B7280] mt-0.5">
              Distribusi leads aktif &amp; hasil (Overdue termasuk Closed By System)
            </p>
          </div>

          <div className="my-4 flex flex-row lg:flex-col xl:flex-row items-center gap-3.5 xl:gap-4">
            {/* Donut SVG */}
            <div className="relative w-[108px] h-[108px] sm:w-[124px] sm:h-[124px] shrink-0">
              <svg
                viewBox="0 0 132 132"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label="Donut Status Pipeline"
              >
                <circle cx="66" cy="66" r="48" fill="none" stroke="#F3F4F6" strokeWidth="18" />
                {leadStats.totalLeads > 0 &&
                  donutSegments.map((seg) => {
                    if (seg.count === 0) return null;
                    const isFocused = hoveredSlice === seg.key;
                    const isDimmed = hoveredSlice !== null && !isFocused;
                    return (
                      <circle
                        key={seg.key}
                        cx="66"
                        cy="66"
                        r={seg.r}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={isFocused ? 20 : 18}
                        strokeDasharray={`${seg.dashLength} ${seg.circumference - seg.dashLength}`}
                        strokeDashoffset={seg.dashOffset}
                        opacity={isDimmed ? 0.35 : 1}
                        className="cursor-pointer transition-all duration-200"
                        onMouseEnter={() => setHoveredSlice(seg.key)}
                        onMouseLeave={() => setHoveredSlice(null)}
                        onClick={() => setHoveredSlice((prev) => (prev === seg.key ? null : seg.key))}
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                <span className="text-[20px] sm:text-[22px] font-bold text-[#111827] leading-tight tabular-nums">
                  {activeDonutSeg ? activeDonutSeg.count : leadStats.totalLeads}
                </span>
                <span className="text-[10px] text-[#6B7280] font-medium leading-tight mt-0.5">
                  {activeDonutSeg ? activeDonutSeg.shortLabel : 'Total Leads'}
                </span>
              </div>
            </div>

            {/* Legend */}
            <div className="flex-1 w-full min-w-0 space-y-2.5">
              {donutSegments.map((seg) => {
                const isFocused = hoveredSlice === seg.key;
                return (
                  <button
                    key={seg.key}
                    type="button"
                    onMouseEnter={() => setHoveredSlice(seg.key)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    onClick={() => setHoveredSlice((prev) => (prev === seg.key ? null : seg.key))}
                    className={`w-full flex items-center justify-between gap-2 text-left rounded-md px-1.5 py-0.5 -mx-1.5 transition-colors ${
                      isFocused ? 'bg-[#FAF8FD]' : 'hover:bg-gray-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="text-[12px] text-[#374151] whitespace-nowrap">{seg.label}</span>
                    </span>
                    <span
                      className={`text-[12px] font-bold shrink-0 whitespace-nowrap tabular-nums ${
                        seg.key === 'overdue' ? 'text-[#DC2626]' : 'text-[#111827]'
                      }`}
                    >
                      {seg.count} ({seg.pct}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Detail Footer */}
          <div className="pt-2.5 border-t border-[#F3F4F6] flex items-center justify-between gap-2 text-[11px] text-[#6B7280] tabular-nums">
            {activeDonutSeg ? (
              <>
                <span className="font-semibold text-[#111827]">{activeDonutSeg.label}</span>
                <span className="font-semibold text-[#5B2C91]">{formatCompactIDR(activeDonutSeg.amount)}</span>
              </>
            ) : (
              <>
                <span>Total Nilai Pipeline</span>
                <span className="font-semibold text-[#111827]">
                  {formatCompactIDR(leadStats.totalPipelineAmount)}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3B. PETA SEBARAN KUNJUNGAN RM (LEAFLET) — KHUSUS SUPERVISOR / BM / RH / HQ */}
      {isSpv && (
        <div className={mobileTab === 'peta' ? 'block' : 'hidden lg:block'}>
          <VisitMapCard
            visits={visitMapPoints}
            onPhotoExpired={() => { api.teamVisits({ startDate, endDate }).then(setApiVisits).catch(reportApiError); }}
            rmOptions={visitMapRmOptions}
            branchOptions={visitMapBranchOptions}
            isMultiBranch={isMultiBranchSupervisor}
            startDate={startDate}
            endDate={endDate}
            rangeLabel={`${shortRangeLabel} · ${rangeDays} hari`}
            loading={loading || rangeLoading}
            onOpenLead={onOpenLead}
          />
        </div>
      )}

      {/* 4. BARIS BAWAH: Prioritas Bawah (Kiri 8 col) + Pipeline vs Closing per Produk (Kanan 4 col) */}
      <div
        className={`grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start ${
          mobileTab === 'ringkasan' || mobileTab === 'grafik' ? 'grid' : 'hidden lg:grid'
        }`}
      >
        {/* Chart 3: Pipeline vs Closing per Produk (Rp Juta) */}
        <div
          className={`order-1 lg:order-2 lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-4 lg:p-5 ${
            mobileTab === 'grafik' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="text-[14px] lg:text-[15px] font-bold text-[#111827]">
                <span className="hidden sm:inline">Pipeline vs Closing per Produk</span>
                <span className="sm:hidden">Pipeline vs Closing Won (Rp Jt)</span>
              </h2>
              <p className="hidden sm:block text-[12px] text-[#6B7280] mt-0.5">
                Hanya menghitung Closed Won (Rp Juta)
              </p>
            </div>
            <div className="flex items-center gap-2.5 text-[11px] font-medium text-[#6B7280] shrink-0 pt-0.5">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-[2px] bg-[#DDD6FE]" />
                Pipeline
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-[2px] bg-[#5B2C91]" />
                Closing Won
              </span>
            </div>
          </div>

          {loading ? (
            <div className="py-6 text-center text-[12px] text-[#6B7280]">Memuat grafik produk...</div>
          ) : productStats.length === 0 ? (
            <div className="py-6 text-center text-[12px] text-[#6B7280]">Belum ada data pipeline produk.</div>
          ) : (
            <div className="space-y-3.5">
              {productStats.map((item) => {
                const pipePct =
                  item.pipeline > 0 ? Math.max(4, Math.round((item.pipeline / maxProductPipeline) * 100)) : 0;
                const closePct =
                  item.closing > 0 ? Math.max(4, Math.round((item.closing / maxProductPipeline) * 100)) : 0;
                const isFocused = hoveredProduct === item.product;

                return (
                  <div
                    key={item.product}
                    onMouseEnter={() => setHoveredProduct(item.product)}
                    onMouseLeave={() => setHoveredProduct(null)}
                    onClick={() => setHoveredProduct((prev) => (prev === item.product ? null : item.product))}
                    className={`rounded-lg p-1.5 -mx-1.5 cursor-pointer transition-colors ${
                      isFocused ? 'bg-[#FAF8FD]' : 'hover:bg-gray-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[12px] font-semibold text-[#111827] truncate">{item.product}</span>
                      <span className="text-[12px] font-bold text-[#111827] shrink-0 tabular-nums whitespace-nowrap">
                        Rp {formatJtNumber(item.closingJt)} Jt / {formatJtNumber(item.pipelineJt)} Jt
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-[7px] w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#DDD6FE] transition-all duration-300"
                          style={{ width: `${pipePct}%` }}
                        />
                      </div>
                      <div className="h-[7px] w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#5B2C91] transition-all duration-300"
                          style={{ width: `${closePct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Interactive Product Tooltip Footer */}
              <div className="pt-2.5 border-t border-[#F3F4F6] text-[11px] text-[#6B7280] tabular-nums">
                {activeProductStat ? (
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-[#111827]">
                      {activeProductStat.product} ({activeProductStat.leadCount} leads)
                    </span>
                    <span className="font-semibold text-[#5B2C91]">
                      Closing{' '}
                      {activeProductStat.pipeline > 0
                        ? Math.round((activeProductStat.closing / activeProductStat.pipeline) * 100)
                        : 0}
                      % · {formatIDR(activeProductStat.closing)}
                    </span>
                  </div>
                ) : (
                  <span>Klik atau arahkan kursor pada produk untuk rincian realisasi</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Priority Section */}
        <div
          className={`order-2 lg:order-1 lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden ${
            mobileTab === 'ringkasan' ? 'block' : 'hidden lg:block'
          }`}
        >
          {isSpv ? (
            <>
              <div className="px-4 lg:px-5 py-3.5 lg:py-4 border-b border-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-bold text-[#111827] leading-snug">Ringkasan Downline Cabang</h2>
                  <p className="text-[12.5px] lg:text-[12px] text-[#6B7280] mt-0.5">
                    Kehadiran harian, progres follow-up, dan realisasi leads per staf cabang
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('monitoring-team')}
                  className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-4 lg:px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[13.5px] lg:text-[12px] font-semibold text-white inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                  <span>Monitoring Team</span>
                  <ArrowRight className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                </button>
              </div>

              {loading ? (
                <div className="p-8 text-center text-[13px] text-[#6B7280]">Memuat ringkasan tim...</div>
              ) : members.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#6B7280]">Belum ada data direct downline.</div>
              ) : (
                <>
                  {/* Desktop Executive Table */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider">
                          <th className="py-2.5 pl-5 pr-3">Sales / Staff</th>
                          <th className="py-2.5 px-3">Kehadiran</th>
                          <th className="py-2.5 px-3 text-right">Actioned / Active</th>
                          <th className="py-2.5 px-3 text-right">Closed</th>
                          <th className="py-2.5 pl-3 pr-5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6]">
                        {members.map((m) => {
                          const mode = normalizeWorkMode(m.attendanceToday);
                          const badgeClass =
                            mode === 'Leave'
                              ? 'bg-amber-50 text-amber-800'
                              : mode === 'WFH'
                              ? 'bg-[#FAF8FD] text-[#5B2C91]'
                              : 'bg-emerald-50 text-emerald-700';
                          const dotClass =
                            mode === 'Leave' ? 'bg-amber-500' : mode === 'WFH' ? 'bg-[#5B2C91]' : 'bg-emerald-500';

                          return (
                            <tr key={m.userId} className="hover:bg-[#FAFAFC]">
                              <td className="py-3.5 pl-5 pr-3">
                                <div className="text-[13px] font-bold text-[#111827]">{m.name}</div>
                                <div className="text-[11px] text-[#6B7280]">
                                  {m.salesAccount} · {m.position}
                                  {m.unitName ? ` · ${m.unitName}` : ''}
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeClass}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                                  {m.attendanceToday}
                                </span>
                              </td>
                              <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                                <div className="text-[13px] font-bold text-[#5B2C91]">
                                  {m.actionedCount} / {m.activeCount}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-right text-[13px] font-semibold text-[#374151] tabular-nums">
                                {m.closedCount}
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right">
                                <button
                                  type="button"
                                  onClick={() => onSelectDownline(m.userId, m.name)}
                                  className="inline-flex items-center gap-1.5 h-[32px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12px] font-semibold text-white transition-colors"
                                >
                                  <span>Lihat Leads</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Cards (412px, zero overflow) */}
                  <div className="lg:hidden p-3 space-y-2.5">
                    {members.map((m) => {
                      const mode = normalizeWorkMode(m.attendanceToday);
                      const badgeClass =
                        mode === 'Leave'
                          ? 'bg-amber-50 text-amber-800'
                          : mode === 'WFH'
                          ? 'bg-[#FAF8FD] text-[#5B2C91]'
                          : 'bg-emerald-50 text-emerald-700';
                      const dotClass =
                        mode === 'Leave' ? 'bg-amber-500' : mode === 'WFH' ? 'bg-[#5B2C91]' : 'bg-emerald-500';

                      return (
                        <div
                          key={m.userId}
                          className="p-3.5 rounded-[10px] border border-[#E5E7EB] bg-white space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[15px] font-bold text-[#111827] truncate">{m.name}</div>
                              <div className="text-[13px] text-[#4B5563] truncate">
                                {m.salesAccount} · {m.position}
                              </div>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold shrink-0 ${badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                              {m.attendanceToday}
                            </span>
                          </div>
                          <div className="border-t border-[#F3F4F6] pt-3 flex flex-col gap-2.5">
                            <div className="flex items-center gap-4 text-[13px] tabular-nums">
                              <span>
                                <span className="text-[#6B7280]">Actioned: </span>
                                <strong className="text-[#5B2C91]">
                                  {m.actionedCount}/{m.activeCount}
                                </strong>
                              </span>
                              <span>
                                <span className="text-[#6B7280]">Closed: </span>
                                <strong className="text-[#111827]">{m.closedCount}</strong>
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectDownline(m.userId, m.name)}
                              className="w-full min-h-[44px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[13.5px] font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <span>Lihat Leads</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              {/* RM Priority Section: Multi-Produk Customer Grouping + Muamalat Prioritas Filter */}
              <div className="px-4 lg:px-5 py-3.5 lg:py-4 border-b border-[#F3F4F6] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-bold text-[#111827] leading-snug">
                      <span className="hidden sm:inline">Prioritas Nasabah Hari Ini (Multi-Produk)</span>
                      <span className="sm:hidden">Prioritas Nasabah Hari Ini</span>
                    </h2>
                    <p className="text-[12.5px] lg:text-[12px] text-[#6B7280] mt-0.5">
                      Urutan prioritas menggabungkan status Muamalat Prioritas &amp; tenggat jatuh tempo
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('my-leads')}
                    className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-4 lg:px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[13.5px] lg:text-[12px] font-semibold text-white inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                  >
                    <span className="hidden sm:inline">Semua Leads</span>
                    <span className="sm:hidden">Lihat Semua</span>
                    <ArrowRight className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                  </button>
                </div>

                {/* Priority Filter Pills: Semua | Muamalat Prioritas | Tenggat / Overdue */}
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { key: 'all', label: 'Semua', count: priorityFilterCounts.all, icon: null },
                      {
                        key: 'priority',
                        label: 'Muamalat Prioritas',
                        count: priorityFilterCounts.priority,
                        icon: <Crown className="w-3.5 h-3.5 shrink-0" />,
                      },
                      {
                        key: 'due',
                        label: 'Tenggat / Overdue',
                        count: priorityFilterCounts.due,
                        icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
                      },
                    ] as const
                  ).map((opt) => {
                    const active = priorityFilter === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setPriorityFilter(opt.key)}
                        className={`min-h-[44px] lg:min-h-0 lg:h-[32px] px-3 rounded-lg text-[13px] lg:text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors tabular-nums ${
                          active
                            ? 'bg-[#5B2C91] hover:bg-[#4A1E7A] text-white shadow-sm'
                            : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]'
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[11px] lg:text-[10px] font-bold ${
                            active ? 'bg-white/20 text-white' : 'bg-white text-[#5B2C91]'
                          }`}
                        >
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {loading ? (
                <div className="p-8 text-center text-[13px] text-[#6B7280]">Memuat prioritas nasabah...</div>
              ) : filteredCustomerGroups.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#6B7280]">
                  Tidak ada nasabah aktif yang cocok dengan filter prioritas ini.
                </div>
              ) : (
                <>
                  {/* Desktop Executive Table */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider">
                          <th className="py-2.5 pl-5 pr-3">Nasabah &amp; Produk</th>
                          <th className="py-2.5 px-3">Status &amp; Due Date</th>
                          <th className="py-2.5 px-3 text-right">Nominal</th>
                          <th className="py-2.5 pl-3 pr-5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6]">
                        {filteredCustomerGroups.slice(0, 8).map((g) => {
                          const isOverdue = g.priorityRank === 0;
                          const isPending = g.priorityRank === 1;
                          const isActioned = g.priorityRank === 2;
                          const statusLabel = isOverdue
                            ? g.overdueDays > 0
                              ? `Overdue ${g.overdueDays} hari`
                              : 'Overdue'
                            : isPending
                            ? 'Pending Today'
                            : 'Actioned';

                          return (
                            <tr key={g.groupKey} className="hover:bg-[#FAFAFC]">
                              <td className="py-3.5 pl-5 pr-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[13px] font-bold text-[#111827]">{g.clientName}</span>
                                  {g.isMuamalatPrioritas && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF9EC] border border-[#C59B48] text-[10px] font-semibold text-[#8A5A12]">
                                      <Crown className="w-3 h-3 text-[#C59B48] shrink-0" />
                                      <span>Muamalat Prioritas</span>
                                    </span>
                                  )}
                                </div>
                                {g.visitLocation ? (
                                  <div className="flex items-center gap-1 text-[11px] text-[#6B7280] mt-0.5">
                                    <MapPin className="w-3 h-3 text-[#5B2C91] shrink-0" />
                                    <span className="truncate max-w-[300px]">{g.visitLocation}</span>
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-[#6B7280] mt-0.5">
                                    Ref: {g.referenceNo} · {g.segment || g.customerCategory}
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                  {g.products.map((prod) => (
                                    <span
                                      key={prod}
                                      className="px-2 py-0.5 rounded bg-[#FAF8FD] border border-[#DDD6FE] text-[10px] font-semibold text-[#5B2C91]"
                                    >
                                      {prod}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-3.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                    isOverdue
                                      ? 'bg-red-50 text-[#DC2626]'
                                      : isPending
                                      ? 'bg-amber-50 text-amber-700'
                                      : 'bg-emerald-50 text-emerald-700'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isOverdue ? 'bg-[#DC2626]' : isPending ? 'bg-amber-500' : 'bg-emerald-500'
                                    }`}
                                  />
                                  {statusLabel}
                                </span>
                                <div
                                  className={`text-[11px] mt-1 ${
                                    isOverdue ? 'text-[#DC2626] font-medium' : 'text-[#6B7280]'
                                  }`}
                                >
                                  {isActioned
                                    ? g.visitLocation
                                      ? 'Visit & GPS terverifikasi'
                                      : 'Tindak lanjut hari ini selesai'
                                    : `Due: ${formatDateID(g.dueDate)}`}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                                <span className="text-[13px] font-bold text-[#111827]">
                                  {formatIDR(g.totalAmount)}
                                </span>
                              </td>
                              <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => onOpenLead(g.primaryLeadId)}
                                  className="inline-flex items-center gap-1.5 h-[32px] px-3.5 rounded-lg text-[12px] font-semibold bg-[#5B2C91] text-white hover:bg-[#4A1E7A] transition-colors"
                                >
                                  <span>{isActioned ? 'Detail' : 'Follow Up'}</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Cards (412px, 35+ ergonomics) */}
                  <div className="lg:hidden p-3 space-y-2.5">
                    {filteredCustomerGroups.slice(0, 8).map((g) => {
                      const isOverdue = g.priorityRank === 0;
                      const isPending = g.priorityRank === 1;
                      const isActioned = g.priorityRank === 2;
                      const statusLabel = isOverdue
                        ? g.overdueDays > 0
                          ? `Overdue ${g.overdueDays} hari`
                          : 'Overdue'
                        : isPending
                        ? 'Pending Today'
                        : 'Actioned';

                      return (
                        <div
                          key={g.groupKey}
                          className="p-3.5 rounded-[10px] border border-[#E5E7EB] bg-white space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[15px] font-bold text-[#111827] truncate">{g.clientName}</div>
                              {g.isMuamalatPrioritas && (
                                <div className="mt-1">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF9EC] border border-[#C59B48] text-[12px] font-semibold text-[#8A5A12]">
                                    <Crown className="w-3.5 h-3.5 text-[#C59B48] shrink-0" />
                                    <span>Muamalat Prioritas</span>
                                  </span>
                                </div>
                              )}
                              {g.visitLocation ? (
                                <div className="flex items-start gap-1.5 text-[13px] text-[#4B5563] mt-0.5">
                                  <MapPin className="w-4 h-4 text-[#5B2C91] shrink-0 mt-0.5" />
                                  <span className="line-clamp-2 break-words">{g.visitLocation}</span>
                                </div>
                              ) : (
                                <div className="text-[13px] text-[#4B5563] truncate mt-0.5">
                                  CIF {g.referenceNo} · {g.segment || g.customerCategory}
                                </div>
                              )}
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-full text-[12px] font-semibold shrink-0 ${
                                isOverdue
                                  ? 'bg-red-50 text-[#DC2626]'
                                  : isPending
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {g.products.map((prod) => (
                              <span
                                key={prod}
                                className="px-2.5 py-0.5 rounded bg-[#FAF8FD] border border-[#DDD6FE] text-[12px] font-semibold text-[#5B2C91]"
                              >
                                {prod}
                              </span>
                            ))}
                          </div>

                          <div className="border-t border-[#F3F4F6] pt-3 flex items-center justify-between gap-2">
                            <span className="text-[15px] font-bold text-[#111827] whitespace-nowrap tabular-nums">
                              {formatIDR(g.totalAmount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenLead(g.primaryLeadId)}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-lg text-[13.5px] font-semibold shrink-0 bg-[#5B2C91] text-white hover:bg-[#4A1E7A] transition-colors"
                            >
                              <span>{isActioned ? 'Detail' : 'Follow Up'}</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
