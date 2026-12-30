import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  ArrowRight,
  ArrowUpDown,
  MapPin,
  Clock,
  X,
  CheckCircle2,
  Calendar,
  Crown,
  AlertCircle,
  ChevronDown,
  Lock,
  Info,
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
  WorkSchedule,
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
  formatClockWithZone,
  getDateKeyInTimeZone,
  resolveWorkSchedule,
  saveDailyCheckIn,
} from '../utils/checkInStorage';
import { isClosedBySystemLead, isClosedWonLead } from '../utils/leadOutcome';
import {
  TRAFFIC_LIGHT_STYLES,
  evaluateMemberPerformance,
  formatAvgID,
  getMetricColorClasses,
  normalizeAttendanceInfo,
  sortEvaluatedMembers,
} from '../utils/salesPerformance';

interface DashboardPageProps {
  user: User;
  checkInRecord?: DailyCheckInRecord | null;
  onCheckInUpdated?: (record: DailyCheckInRecord) => void;
  onNewLead: () => void;
  onOpenLead: (leadId: string) => void;
  onNavigate: (nav: NavKey, opts?: { quickFilter?: MyLeadsQuickFilter; branchHeadId?: string }) => void;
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
  wonLeadCount: number;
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

function toBranchDateKeyFromIso(iso?: string | null, timeZone: string = 'Asia/Jakarta'): string | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return null;
  return getDateKeyInTimeZone(dt, timeZone);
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

function formatRangeCompactID(startKey: string, endKey: string): string {
  const s = parseDateKeyLocal(startKey);
  const e = parseDateKeyLocal(endKey);
  const sDay = String(s.getDate()).padStart(2, '0');
  const eDay = String(e.getDate()).padStart(2, '0');
  const sMon = ID_MONTHS_SHORT[s.getMonth()];
  const eMon = ID_MONTHS_SHORT[e.getMonth()];
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
    return `${sDay}–${eDay} ${eMon}`;
  }
  if (s.getFullYear() === e.getFullYear()) {
    return `${sDay} ${sMon}–${eDay} ${eMon}`;
  }
  return `${sDay} ${sMon} ${s.getFullYear()}–${eDay} ${eMon} ${e.getFullYear()}`;
}

function formatDecimalID(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}

function getOverdueDays(dueDate?: string | null, timeZone: string = 'Asia/Jakarta'): number {
  if (!dueDate) return 0;
  const due = parseDateKeyLocal(dueDate.slice(0, 10));
  if (Number.isNaN(due.getTime())) return 0;
  const today = parseDateKeyLocal(getDateKeyInTimeZone(new Date(), timeZone));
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

function getClosingProgress(item: Pick<ProductStat, 'closing' | 'pipeline' | 'wonLeadCount' | 'leadCount'>): {
  barWidthPct: number;
  ariaValue: number;
  pctLabel: string;
} {
  if (item.pipeline <= 0 || item.closing <= 0) {
    return { barWidthPct: 0, ariaValue: 0, pctLabel: '0%' };
  }
  const hasRemaining = item.closing < item.pipeline || item.wonLeadCount < item.leadCount;
  if (!hasRemaining) {
    return { barWidthPct: 100, ariaValue: 100, pctLabel: '100%' };
  }
  const raw = Math.min(100, Math.max(0, (item.closing / item.pipeline) * 100));
  const barWidthPct = raw > 96 ? 96 : Math.max(2, raw);
  const ariaValue = Math.min(99, Math.max(1, Math.floor(raw)));
  let pctLabel: string;
  if (raw >= 99) {
    const floored = Math.min(99.9, Math.floor(raw * 10) / 10);
    pctLabel = `${formatDecimalID(floored)}%`;
  } else if (raw < 1) {
    const rounded = Math.max(0.1, Math.round(raw * 10) / 10);
    pctLabel = `${formatDecimalID(rounded)}%`;
  } else {
    pctLabel = `${Math.min(99, Math.round(raw))}%`;
  }
  return { barWidthPct, ariaValue, pctLabel };
}

function normalizeWorkMode(raw?: string | null): WorkMode {
  if (!raw) return 'WFO';
  const v = raw.trim().toLowerCase();
  if (v === 'wfh' || v === 'wfa') return 'WFH';
  if (v === 'leave' || v === 'cuti') return 'Leave';
  return 'WFO';
}

function resolveCheckInClock(
  user: User,
  schedule: WorkSchedule,
  checkInRecord?: DailyCheckInRecord | null
): string | null {
  if (user.attendanceCheckedInAt) {
    const dt = new Date(user.attendanceCheckedInAt);
    if (!Number.isNaN(dt.getTime())) {
      return formatClockWithZone(dt, schedule);
    }
  }
  if (checkInRecord?.checkedInAtWib) {
    return checkInRecord.checkedInAtWib;
  }
  return null;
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
  const initialTz = user.workSchedule?.timezone || 'Asia/Jakarta';
  const [master, setMaster] = useState<MasterData>({
    activities: [],
    activityResults: [],
    segments: [],
    products: [],
    settings: {},
  });
  const workSchedule = useMemo(() => resolveWorkSchedule(user, master), [user, master]);
  const todayKey = useMemo(
    () => getDateKeyInTimeZone(new Date(), workSchedule.timezone),
    [workSchedule.timezone]
  );

  // Global Date Range state (default: 7 Hari)
  const [datePreset, setDatePreset] = useState<DateRangePreset>('7d');
  const [startDate, setStartDate] = useState<string>(() =>
    shiftDateKey(getDateKeyInTimeZone(new Date(), initialTz), -6)
  );
  const [endDate, setEndDate] = useState<string>(() => getDateKeyInTimeZone(new Date(), initialTz));

  // Chart interactive controls
  const [dateSortOrder, setDateSortOrder] = useState<DateSortOrder>('asc');
  const [seriesFilter, setSeriesFilter] = useState<ChartSeriesFilter>('all');

  // Check-in address hover/click popover & KPI details popover
  const [checkInPinned, setCheckInPinned] = useState(false);
  const [checkInHovered, setCheckInHovered] = useState(false);
  const checkInPopoverRef = useRef<HTMLDivElement | null>(null);
  const [openKpiTooltip, setOpenKpiTooltip] = useState<'call' | 'visit' | null>(null);
  const kpiTooltipRef = useRef<HTMLDivElement | null>(null);

  // Viewport & proportional Mobile trend chart measurement (Desktop >= 1024px untouched)
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const trendChartBoxRef = useRef<HTMLDivElement | null>(null);
  const [trendChartWidth, setTrendChartWidth] = useState<number>(308);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopViewport(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  useEffect(() => {
    if (!checkInPinned && !openKpiTooltip) return;
    function handleOutsideClick(e: MouseEvent) {
      if (checkInPinned && checkInPopoverRef.current && !checkInPopoverRef.current.contains(e.target as Node)) {
        setCheckInPinned(false);
      }
      if (openKpiTooltip && kpiTooltipRef.current && !kpiTooltipRef.current.contains(e.target as Node)) {
        setOpenKpiTooltip(null);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setCheckInPinned(false);
        setOpenKpiTooltip(null);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [checkInPinned, openKpiTooltip]);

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

  const [leaveBanner, setLeaveBanner] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [loading, setLoading] = useState(true);
  const [rangeLoading, setRangeLoading] = useState(false);
  const [allLeads, setAllLeads] = useState<Lead[]>([]);
  const [summaryData, setSummaryData] = useState<DashboardSummary | null>(null);
  const [apiVisits, setApiVisits] = useState<VisitMapApiItem[]>([]);
  const [members, setMembers] = useState<EnrichedTeamMember[]>([]);

  // Interactive chart hover/focus state & Mobile section tabs
  const [mobileTab, setMobileTab] = useState<'ringkasan' | 'peta' | 'grafik'>('ringkasan');

  useEffect(() => {
    const el = trendChartBoxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setTrendChartWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mobileTab, isDesktopViewport]);
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'priority' | 'due'>('all');
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [hoveredProduct, setHoveredProduct] = useState<string | null>(null);

  // Initial load: master data and leads
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    async function loadBaseData() {
      try {
        const masterRes = await api.master();
        if (!cancelled) setMaster(masterRes);

        if (isSpv) {
          const combinedLeads = await api.myLeads({ status: 'ALL', scope: 'team' });
          if (!cancelled) {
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

  // Synchronized load whenever Global Date Range changes: Dashboard Summary + Team Visits + Team Performance
  useEffect(() => {
    let cancelled = false;
    setRangeLoading(true);

    async function loadRangeData() {
      try {
        const [sumRes, visitsRes, teamRes] = await Promise.all([
          api.dashboardSummary({ startDate, endDate }),
          isSpv ? api.teamVisits({ startDate, endDate }) : Promise.resolve([] as VisitMapApiItem[]),
          isSpv ? api.monitoringTeam({ startDate, endDate }) : Promise.resolve(null),
        ]);
        if (!cancelled) {
          setSummaryData(sumRes);
          if (isSpv) {
            setApiVisits(visitsRes);
            if (teamRes) {
              setMembers(
                (teamRes.members || []).map((m) => ({
                  ...m,
                  overdueCount: m.overdueCount ?? 0,
                }))
              );
            }
          }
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

  async function handleSwitchWorkMode(next: 'WFO' | 'WFH') {
    if (isAttendanceLocked) return;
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
        checkedInAtWib: formatClockWithZone(checkedDate, workSchedule),
        locationName:
          checkInRecord?.locationName ||
          (actualMode === 'WFH'
            ? 'Lokasi Kerja Jarak Jauh (Terverifikasi)'
            : `${user.unitName || 'Kantor Cabang Bank Muamalat'} (Terverifikasi)`),
        cutoffTime: workSchedule.cutoffTime,
        startTime: workSchedule.startTime,
        timezone: workSchedule.timezone,
        timezoneLabel: workSchedule.timezoneLabel,
      });
      onCheckInUpdated?.(updatedRec);
      setLeaveBanner({
        tone: 'success',
        message: `Check-in ${actualMode} berhasil disimpan dan terkunci untuk hari ini.`,
      });
    } catch (err: unknown) {
      setLeaveBanner({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Gagal memperbarui status kehadiran.',
      });
    }
  }

  const cutoffTime = workSchedule.cutoffTime;
  const timezoneLabel = workSchedule.timezoneLabel;
  const rangeDays = useMemo(() => diffDaysInclusive(startDate, endDate), [startDate, endDate]);
  const shortRangeLabel = useMemo(() => formatRangeShortID(startDate, endDate), [startDate, endDate]);
  const compactRangeLabel = useMemo(() => formatRangeCompactID(startDate, endDate), [startDate, endDate]);
  const mobileRangeLabel = useMemo(() => {
    if (datePreset === '7d') return `7 Hari Terakhir (${compactRangeLabel})`;
    if (datePreset === '14d') return `14 Hari Terakhir (${compactRangeLabel})`;
    if (datePreset === '30d') return `30 Hari Terakhir (${compactRangeLabel})`;
    if (datePreset === 'mtd') return `Bulan Ini (${compactRangeLabel})`;
    return `Custom ${compactRangeLabel} (${rangeDays} hr)`;
  }, [datePreset, compactRangeLabel, rangeDays]);

  const attendanceInfo = useMemo(() => {
    const raw = checkInRecord?.mode || user.attendanceToday;
    return normalizeAttendanceInfo(raw, false);
  }, [checkInRecord?.mode, user.attendanceToday]);

  const isAttendanceLocked =
    attendanceInfo.tone === 'wfo' ||
    attendanceInfo.tone === 'wfh' ||
    attendanceInfo.tone === 'cuti';

  const checkInClock = useMemo(
    () => resolveCheckInClock(user, workSchedule, checkInRecord),
    [user, workSchedule, checkInRecord]
  );

  const checkInAddress = useMemo(() => {
    const fromRec = sanitizeLocationText(checkInRecord?.locationName);
    if (fromRec) return fromRec;
    if (attendanceInfo.tone === 'cuti') return 'Cuti resmi disetujui';
    if (attendanceInfo.tone === 'wfh') return 'Lokasi Kerja Jarak Jauh (WFH)';
    if (attendanceInfo.tone === 'wfo') return user.unitName || 'Kantor Cabang Bank Muamalat';
    return 'Belum melakukan check-in hari ini';
  }, [checkInRecord?.locationName, attendanceInfo.tone, user.unitName]);

  // Derived lead buckets (synchronized to active period overlap: created <= endDate && (!closed || closed >= startDate)):
  // - Realisasi Closing counts Closed Won ONLY, synchronized to [startDate, endDate]
  // - Overdue counts active overdue ONLY (Closed By System is tracked in its own bucket)
  // - totalPipelineAmount = activePipelineAmount + closedAmount (excludes Closed By System & Closed Lost)
  const leadStats = useMemo(() => {
    let totalLeads = 0;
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
    let closedBySystemDonutAmt = 0;
    let pendingDonutAmt = 0;
    let openDonutAmt = 0;
    let overdueDonutAmt = 0;

    for (const l of allLeads) {
      const createdDateKey = toBranchDateKeyFromIso(l.createdAt, workSchedule.timezone);
      if (createdDateKey && createdDateKey > endDate) continue;

      const amt = Number(l.amount || 0);
      const statusLower = l.status.toLowerCase();
      const isClosed = statusLower === 'closed';
      const closeDateKey = isClosed
        ? toBranchDateKeyFromIso(l.closedAt, workSchedule.timezone) || createdDateKey
        : null;
      if (isClosed && closeDateKey && closeDateKey < startDate) continue;

      totalLeads += 1;
      const isSystemClosed = isClosedBySystemLead(l, l.closedResult);

      if (isClosed) {
        closedCount += 1;
        if (isSystemClosed) {
          closedBySystemCount += 1;
          closedBySystemDonutAmt += amt;
        } else if (isClosedWonLead(l, l.closedResult)) {
          closedWonCount += 1;
          closedAmount += amt;
          closedDonutAmt += amt;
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
      totalLeads,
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
        closedBySystem: closedBySystemDonutAmt,
        pending: pendingDonutAmt,
        open: openDonutAmt,
        overdue: overdueDonutAmt,
      },
    };
  }, [allLeads, todayKey, startDate, endDate, workSchedule.timezone]);

  // Team attendance metrics (SPV / BM / RH / HQ)
  const teamStats = useMemo(() => {
    let wfo = 0;
    let wfh = 0;
    let leave = 0;
    let notCheckedIn = 0;

    for (const m of members) {
      const rawAtt = (m.attendanceToday || '').trim().toLowerCase();
      if (m.onLeave || rawAtt === 'cuti' || rawAtt === 'leave') leave += 1;
      else if (rawAtt === 'wfo') wfo += 1;
      else if (rawAtt === 'wfh' || rawAtt === 'wfa') wfh += 1;
      else notCheckedIn += 1;
    }

    const present = wfo + wfh;
    return {
      wfo,
      wfh,
      leave,
      notCheckedIn,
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
      const dateShort = `${d.getDate()} ${ID_MONTHS_SHORT[d.getMonth()]}`;
      days.push({
        key,
        label: dateShort,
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

  // Sorted trend according to date sort order toggle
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

  // Evaluated & sorted downline performance (Merah -> Kuning -> Hijau -> Cuti, synced to Global Date Range)
  const evaluatedDownline = useMemo(
    () =>
      sortEvaluatedMembers(
        members.map((m) =>
          evaluateMemberPerformance(m, activityKpis.callTarget, activityKpis.visitTarget)
        )
      ),
    [members, activityKpis.callTarget, activityKpis.visitTarget]
  );

  // HQ Branch Head summary list (consistent with Monitoring Team Level 1)
  const isHqBranchView = useMemo(
    () => user.role === 'HQ' && members.some((m) => m.role === 'SPV'),
    [user.role, members]
  );

  const hqBranchHeads = useMemo(() => {
    if (!isHqBranchView) return [];
    const heads = members.filter((m) => m.role === 'SPV');
    const rmEvaluated = evaluatedDownline.filter((item) => item.member.role === 'RM');

    return heads
      .map((head) => {
        const unitName = head.unitName || head.mktCodes || head.unitCode || 'Cabang';
        const att = normalizeAttendanceInfo(head.attendanceToday, Boolean(head.onLeave));
        const rms = rmEvaluated.filter((item) => {
          const m = item.member;
          if (head.unitId && m.unitId) return m.unitId === head.unitId;
          if (head.unitCode && m.unitCode) return m.unitCode === head.unitCode;
          return (m.unitName || m.mktCodes) === unitName;
        });

        let redCount = 0;
        let yellowCount = 0;
        let greenCount = 0;
        let cutiCount = 0;
        let totalActiveLeads = 0;
        let totalClosedWon = 0;

        for (const r of rms) {
          if (r.status === 'RED') redCount += 1;
          else if (r.status === 'YELLOW') yellowCount += 1;
          else if (r.status === 'GREEN') greenCount += 1;
          else cutiCount += 1;
          totalActiveLeads += r.member.activeCount;
          totalClosedWon += r.closedWonCount;
        }

        return {
          head,
          unitName,
          attendanceDisplay: att.label,
          attendanceTone: att.tone,
          rmCount: rms.length,
          redCount,
          yellowCount,
          greenCount,
          cutiCount,
          totalActiveLeads,
          totalClosedWon,
        };
      })
      .sort((a, b) => {
        if (b.redCount !== a.redCount) return b.redCount - a.redCount;
        if (b.yellowCount !== a.yellowCount) return b.yellowCount - a.yellowCount;
        return a.head.name.localeCompare(b.head.name, 'id');
      });
  }, [isHqBranchView, members, evaluatedDownline]);

  // Product breakdown (100% synced with Donut Total Nilai Pipeline:
  // excludes Overdue Closed By System and Closed Lost / Tidak Lanjut / Batal)
  const productStats = useMemo<ProductStat[]>(() => {
    const map = new Map<string, { pipeline: number; closing: number; leadCount: number; wonLeadCount: number }>();
    for (const l of allLeads) {
      const createdDateKey = toBranchDateKeyFromIso(l.createdAt, workSchedule.timezone);
      if (createdDateKey && createdDateKey > endDate) continue;

      const statusLower = l.status.toLowerCase();
      const isClosed = statusLower === 'closed';
      const closeDateKey = isClosed
        ? toBranchDateKeyFromIso(l.closedAt, workSchedule.timezone) || createdDateKey
        : null;
      if (isClosed && closeDateKey && closeDateKey < startDate) continue;

      const isSystemClosed = isClosed && isClosedBySystemLead(l, l.closedResult);
      const isWon = isClosed && !isSystemClosed && isClosedWonLead(l, l.closedResult);
      const isLost = isClosed && !isSystemClosed && !isWon;

      if (isSystemClosed || isLost) continue;

      const prod = (l.product || 'OTHERS').trim();
      const cur = map.get(prod) || { pipeline: 0, closing: 0, leadCount: 0, wonLeadCount: 0 };
      const amt = Number(l.amount || 0);
      cur.pipeline += amt;
      if (isWon) {
        if (!closeDateKey || (closeDateKey >= startDate && closeDateKey <= endDate)) {
          cur.closing += amt;
          cur.wonLeadCount += 1;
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
        wonLeadCount: v.wonLeadCount,
      }))
      .sort((a, b) => b.pipeline - a.pipeline || b.closing - a.closing);
  }, [allLeads, startDate, endDate, workSchedule.timezone]);

  const maxProductPipeline = useMemo(
    () => Math.max(1, ...productStats.map((p) => p.pipeline)),
    [productStats]
  );

  const masterPriorityTokens = useMemo(() => getMasterPriorityTokens(master), [master]);

  // Multi-product customer priority grouping (RM)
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
        return {
          lead: l,
          overdue,
          rank,
          compositeRank,
          isPriority,
          overdueDays: overdue ? getOverdueDays(l.dueDate, workSchedule.timezone) : 0,
        };
      });
      ranked.sort((a, b) => {
        if (a.overdue !== b.overdue) return a.overdue ? 1 : -1;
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
        primary.rank === 1
          ? isMuamalatPrioritas
            ? 0
            : 1
          : primary.rank === 2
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

  // Donut segments definition (hide 0-count rows in legend per requirement B.4)
  const donutSegments = useMemo(() => {
    const total = leadStats.totalLeads;
    const raw = [
      {
        key: 'closed',
        label: 'Closed Won',
        shortLabel: 'Closed Won',
        count: leadStats.closedWonCount,
        amount: leadStats.donutAmounts.closed,
        color: '#059669',
      },
      {
        key: 'pending',
        label: 'Pending',
        shortLabel: 'Pending',
        count: leadStats.pendingStatusCount,
        amount: leadStats.donutAmounts.pending,
        color: '#C59B48',
      },
      {
        key: 'open',
        label: 'Open',
        shortLabel: 'Open',
        count: leadStats.openStatusCount,
        amount: leadStats.donutAmounts.open,
        color: '#5B2C91',
      },
      {
        key: 'overdue',
        label: 'Overdue',
        shortLabel: 'Overdue',
        count: leadStats.overdueCount,
        amount: leadStats.donutAmounts.overdue,
        color: '#DC2626',
      },
      {
        key: 'closed-system',
        label: 'Closed By System',
        shortLabel: 'System',
        count: leadStats.closedBySystemCount,
        amount: leadStats.donutAmounts.closedBySystem,
        color: '#64748B',
      },
      {
        key: 'closed-lost',
        label: 'Tidak Lanjut / Batal',
        shortLabel: 'Tidak Lanjut',
        count: leadStats.closedLostCount,
        amount: leadStats.donutAmounts.closedLost,
        color: '#9CA3AF',
      },
    ];

    const r = 46;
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

  const visibleDonutLegend = useMemo(
    () => donutSegments.filter((seg) => seg.count > 0),
    [donutSegments]
  );

  const activeDonutSeg = donutSegments.find((s) => s.key === hoveredSlice) || null;
  const activeDayStat = displayedTrend.find((d) => d.key === hoveredDay) || null;
  const activeProductStat = productStats.find((p) => p.product === hoveredProduct) || null;

  const successRatePct =
    leadStats.totalLeads > 0 ? (leadStats.closedWonCount / leadStats.totalLeads) * 100 : 0;
  const successRateLabel =
    successRatePct <= 0
      ? '0%'
      : Math.round(successRatePct * 10) % 10 === 0
      ? `${Math.round(successRatePct)}%`
      : `${formatDecimalID(successRatePct)}%`;

  // Trend chart scale, targets (multiplied by activeRmCount for team view), and empty check
  const chartCallTarget = isSpv
    ? activityKpis.callTarget * activityKpis.activeRmCount
    : activityKpis.callTarget;
  const chartVisitTarget = isSpv
    ? activityKpis.visitTarget * activityKpis.activeRmCount
    : activityKpis.visitTarget;

  const hasTrendActivity = useMemo(() => {
    return displayedTrend.some((d) => {
      if (seriesFilter === 'call') return d.call > 0;
      if (seriesFilter === 'visit') return d.visit > 0;
      return d.call > 0 || d.visit > 0;
    });
  }, [displayedTrend, seriesFilter]);

  const chartMaxVal = useMemo(() => {
    const maxData = Math.max(
      0,
      ...displayedTrend.map((d) =>
        seriesFilter === 'call'
          ? d.call
          : seriesFilter === 'visit'
          ? d.visit
          : Math.max(d.call, d.visit)
      )
    );
    if (seriesFilter === 'visit') {
      const minScale = Math.max(4, chartVisitTarget);
      const top = Math.max(maxData, minScale);
      return Math.ceil(top / 2) * 2;
    }
    const minScale = Math.max(10, chartCallTarget);
    const top = Math.max(maxData, minScale);
    if (top <= 20) return Math.ceil(top / 2) * 2;
    return Math.ceil(top / 5) * 5;
  }, [displayedTrend, seriesFilter, chartCallTarget, chartVisitTarget]);

  const yTicks = useMemo(() => {
    if (chartMaxVal <= 4) return [0, 1, 2, 3, 4];
    if (chartMaxVal <= 10) return [0, 2, 4, 6, 8, 10];
    const step = chartMaxVal <= 20 ? 4 : Math.ceil(chartMaxVal / 5 / 2) * 2;
    const ticks: number[] = [];
    for (let v = 0; v <= chartMaxVal; v += step) {
      ticks.push(v);
    }
    if (ticks[ticks.length - 1] !== chartMaxVal) ticks.push(chartMaxVal);
    return ticks;
  }, [chartMaxVal]);

  const hideBarDirectNumbers = displayedTrend.length >= 14;

  // Geotagged RM Visit points directly from /api/v1/team/visits synced with latest lead status (strictly Pending & Closed, valid finite coords)
  const visitMapPoints = useMemo<VisitMapPoint[]>(() => {
    if (!isSpv) return [];
    const leadById = new Map(allLeads.map((l) => [l.leadId, l]));
    const points: VisitMapPoint[] = [];
    for (const v of apiVisits) {
      const latestLead = leadById.get(v.leadId);
      const effectiveStatus = latestLead?.status || v.status || '';
      const effectiveStatusCode = latestLead?.statusCode || v.statusCode || null;
      const effectiveStatusName = latestLead?.statusName || v.statusName || null;
      const effectiveClosedResult =
        latestLead?.closedResult ||
        v.closedResult ||
        ((effectiveStatus || '').trim().toLowerCase().startsWith('closed') ? effectiveStatusName : null);
      const s = effectiveStatus.trim().toLowerCase();
      const isClosed =
        s === 'closed' ||
        s.startsWith('closed') ||
        (effectiveStatusCode || '').trim().toUpperCase() === 'CLOSED_BY_SYSTEM';
      if (s !== 'pending' && !isClosed) continue;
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
        status: isClosed ? 'Closed' : 'Pending',
        statusCode: effectiveStatusCode,
        statusName: effectiveStatusName,
        closedResult: effectiveClosedResult,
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
  }, [isSpv, apiVisits, allLeads]);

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

  const attendanceDotColor =
    attendanceInfo.tone === 'cuti'
      ? 'bg-[#D97706]'
      : attendanceInfo.tone === 'wfo' || attendanceInfo.tone === 'wfh'
      ? 'bg-[#10B981]'
      : 'bg-[#9CA3AF]';

  const checkInPopoverVisible = checkInPinned || checkInHovered;

  return (
    <div className="space-y-6 lg:-mt-4 min-w-0">
      {/* MOBILE SECTION TABS (< lg, 412px friendly) */}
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
              className={`min-h-[42px] px-2.5 rounded-lg text-[13.5px] font-semibold transition-colors ${
                active
                  ? 'bg-[#5B2C91] hover:bg-[#4A1E7A] text-white'
                  : 'bg-white border border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. SATU BARIS ATAS COMPACT: Status Kerja & Check-In (hover/klik alamat), Cut-Off, Rentang Tanggal, Ajukan Cuti, Aksi Utama */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl px-3 sm:px-3.5 py-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 lg:gap-2.5">
          {/* Baris 1 Mobile / Left Desktop: Work Mode (only before check-in) + Read-Only Locked Check-in Badge + Cut-Off */}
          <div className="flex flex-wrap items-center justify-between lg:justify-start gap-x-1.5 gap-y-1.5 lg:gap-2 min-w-0">
            {!isSpv && !isAttendanceLocked && (
              <div
                className="inline-flex items-center rounded-lg bg-[#F3F4F6] p-0.5 shrink-0"
                role="group"
                aria-label="Pilih mode check-in"
              >
                {(['WFO', 'WFH'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleSwitchWorkMode(mode)}
                    className="h-[30px] px-2.5 rounded-md text-[12px] font-semibold text-[#4B5563] hover:bg-white hover:text-[#111827] transition-colors"
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}

            {/* Status & Check-in Time read-only badge with hover/click address popover */}
            <div
              ref={checkInPopoverRef}
              className="relative min-w-0"
              onMouseEnter={() => setCheckInHovered(true)}
              onMouseLeave={() => setCheckInHovered(false)}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => setCheckInPinned((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setCheckInPinned((prev) => !prev);
                  }
                }}
                aria-expanded={checkInPopoverVisible}
                title={
                  isAttendanceLocked
                    ? 'Status kehadiran hari ini sudah terkunci dan tidak dapat diubah lagi'
                    : 'Belum melakukan check-in hari ini'
                }
                className={`h-[30px] lg:h-[32px] px-2 lg:px-2.5 rounded-lg border text-[11px] sm:text-[12px] inline-flex items-center gap-1 lg:gap-1.5 transition-colors max-w-full select-none cursor-default ${
                  isAttendanceLocked
                    ? 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]'
                    : 'border-[#E5E7EB] bg-white text-[#6B7280]'
                }`}
              >
                <span className={`w-1.5 h-1.5 lg:w-2 lg:h-2 rounded-full shrink-0 ${attendanceDotColor}`} />
                {isAttendanceLocked && (
                  <Lock
                    className={`w-3 h-3 shrink-0 ${
                      attendanceInfo.tone === 'cuti' ? 'text-[#B45309]' : 'text-[#5B2C91]'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="font-semibold text-[#111827] shrink-0">{attendanceInfo.label}</span>
                {checkInClock && attendanceInfo.tone !== 'missing' && attendanceInfo.tone !== 'cuti' && (
                  <span className="text-[#6B7280] tabular-nums whitespace-nowrap">
                    · <span className="hidden lg:inline">Check-In </span>
                    {checkInClock}
                  </span>
                )}
                <MapPin className="w-3 h-3 lg:w-3.5 lg:h-3.5 text-[#6B7280] shrink-0" />
              </div>

              {checkInPopoverVisible && (
                <div
                  role="tooltip"
                  className="absolute left-0 top-full mt-1.5 z-30 w-[260px] sm:w-[300px] rounded-xl bg-white border border-[#E5E7EB] shadow-lg p-3 text-left"
                >
                  <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[#111827]">
                    <span className="inline-flex items-center gap-1.5">
                      {isAttendanceLocked && (
                        <Lock className="w-3 h-3 text-[#5B2C91] shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {attendanceInfo.label}
                        {checkInClock && attendanceInfo.tone !== 'missing' && attendanceInfo.tone !== 'cuti'
                          ? ` · Check-In ${checkInClock}`
                          : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCheckInPinned(false);
                        setCheckInHovered(false);
                      }}
                      aria-label="Tutup alamat check-in"
                      className="text-[#9CA3AF] hover:text-[#374151]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-start gap-1.5 text-[12px] text-[#4B5563] leading-snug">
                    <MapPin className="w-3.5 h-3.5 text-[#6B7280] shrink-0 mt-0.5" />
                    <span className="break-words">{checkInAddress}</span>
                  </div>
                  {isAttendanceLocked && (
                    <div className="mt-2 pt-2 border-t border-[#F3F4F6] text-[11px] text-[#6B7280]">
                      Status kehadiran hari ini sudah terkunci dan tidak dapat diubah lagi.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Cut-Off Info */}
            <span
              title={`Jam kerja ${workSchedule.startTime}–${cutoffTime} ${timezoneLabel}`}
              className="inline-flex items-center gap-1 text-[11px] sm:text-[12px] text-[#4B5563] tabular-nums whitespace-nowrap lg:px-1 shrink-0"
            >
              <Clock className="w-3 h-3 lg:w-3.5 lg:h-3.5 text-[#9CA3AF] shrink-0" />
              <span>
                Cut-Off {cutoffTime} {timezoneLabel}
              </span>
            </span>
          </div>

          {/* Baris 2 Mobile / Right Desktop: Date Range Dropdown (+ Custom inputs) + Ajukan Cuti (Mobile: hanya di tab Ringkasan) + Primary Action */}
          <div className="flex flex-col lg:flex-row lg:flex-nowrap items-stretch lg:items-center gap-2 shrink-0">
            <div className="flex items-center gap-2 lg:contents">
              {/* Date Range Select */}
              <div className="relative flex-1 min-w-0 lg:flex-initial lg:order-1">
                <Calendar className="w-3.5 h-3.5 text-[#6B7280] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                <select
                  aria-label="Rentang tanggal"
                  value={datePreset}
                  onChange={(e) => handleSelectPreset(e.target.value as DateRangePreset)}
                  className="w-full lg:w-auto appearance-none h-[36px] lg:h-[32px] pl-8 pr-7 rounded-lg border border-[#D1D5DB] bg-white text-[12px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none cursor-pointer"
                >
                  <option value="7d">7 Hari Terakhir</option>
                  <option value="14d">14 Hari Terakhir</option>
                  <option value="30d">30 Hari Terakhir</option>
                  <option value="mtd">Bulan Ini</option>
                  <option value="custom">
                    {datePreset === 'custom' ? `Custom ${compactRangeLabel}` : 'Custom Tanggal'}
                  </option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
              </div>

              {/* Action Buttons: Ajukan Cuti (Mobile hanya di tab Ringkasan; tersembunyi di Desktop) + RM Primary CTA */}
              <div
                className={`${
                  mobileTab === 'ringkasan'
                    ? isSpv
                      ? 'flex lg:hidden'
                      : 'flex'
                    : isSpv
                    ? 'hidden'
                    : 'hidden lg:flex'
                } items-center gap-1.5 lg:gap-2 shrink-0 lg:order-3`}
              >
                <button
                  type="button"
                  onClick={() => onNavigate('my-leaves')}
                  className="lg:hidden h-[36px] px-2.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center justify-center whitespace-nowrap transition-colors shrink-0"
                >
                  {workMode === 'Leave' ? 'Cuti · Aktif' : 'Ajukan Cuti'}
                </button>

                {!isSpv && (
                  <button
                    type="button"
                    onClick={onNewLead}
                    className="h-[36px] lg:h-[32px] px-3 lg:px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>New Own Lead</span>
                  </button>
                )}
              </div>
            </div>

            {datePreset === 'custom' && (
              <div className="grid grid-cols-2 lg:flex items-center gap-1.5 w-full lg:w-auto lg:order-2">
                <input
                  type="date"
                  aria-label="Tanggal mulai"
                  value={startDate}
                  max={todayKey}
                  onChange={(e) => handleChangeStartDate(e.target.value)}
                  className="w-full lg:w-[126px] h-[36px] lg:h-[32px] px-2 rounded-lg border border-[#D1D5DB] bg-white text-[12px] text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
                />
                <span className="hidden lg:inline text-[11px] text-[#9CA3AF]">–</span>
                <input
                  type="date"
                  aria-label="Tanggal akhir"
                  value={endDate}
                  max={todayKey}
                  onChange={(e) => handleChangeEndDate(e.target.value)}
                  className="w-full lg:w-[126px] h-[36px] lg:h-[32px] px-2 rounded-lg border border-[#D1D5DB] bg-white text-[12px] text-[#111827] focus:border-[#5B2C91] focus:outline-none tabular-nums"
                />
              </div>
            )}
          </div>
        </div>

        {leaveBanner && (
          <div
            className={`mt-2 px-3 py-1.5 rounded-lg border text-[12px] flex items-center justify-between gap-2 ${
              leaveBanner.tone === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                : 'bg-[#F9FAFB] border-[#E5E7EB] text-[#374151]'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {leaveBanner.tone === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              )}
              <span>{leaveBanner.message}</span>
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

      {/* 2. EMPAT KARTU ANGKA PENDEK: Call/RM/hari, Visit/RM/hari, Overdue / Kehadiran Tim, Closing */}
      <div
        ref={kpiTooltipRef}
        className={`grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3 ${
          mobileTab === 'ringkasan' ? 'grid' : 'hidden lg:grid'
        }`}
      >
        {/* Card 1: Call / RM / hari (Mobile: seluruh kartu bisa diketuk untuk info; Desktop: tombol Info) */}
        <div
          role={!isDesktopViewport ? 'button' : undefined}
          tabIndex={!isDesktopViewport ? 0 : undefined}
          aria-expanded={!isDesktopViewport ? openKpiTooltip === 'call' : undefined}
          aria-label={!isDesktopViewport ? 'Rincian Call per RM per hari' : undefined}
          onClick={() => {
            if (!isDesktopViewport) {
              setOpenKpiTooltip((prev) => (prev === 'call' ? null : 'call'));
            }
          }}
          onKeyDown={(e) => {
            if (!isDesktopViewport && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              setOpenKpiTooltip((prev) => (prev === 'call' ? null : 'call'));
            }
          }}
          className={`relative bg-white border rounded-xl px-3 lg:px-3.5 py-2.5 min-h-[78px] flex flex-col justify-between min-w-0 cursor-pointer lg:cursor-default transition-colors ${
            !isDesktopViewport && openKpiTooltip === 'call'
              ? 'border-[#5B2C91]/50 bg-[#FAF8FD]/40'
              : 'border-[#E5E7EB] active:bg-[#F9FAFB] lg:active:bg-white'
          }`}
        >
          <div className="flex flex-wrap lg:flex-nowrap items-start lg:items-center justify-between gap-x-2 gap-y-0.5">
            <span className="text-[11.5px] font-medium text-[#6B7280] leading-snug lg:truncate">
              {isSpv ? 'Call / RM / hari' : 'Call / hari'}
            </span>
            <span className="text-[11px] text-[#9CA3AF] tabular-nums shrink-0 whitespace-nowrap">
              Target {activityKpis.callTarget}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 mt-1.5">
            <span
              className={`text-[20px] lg:text-[22px] font-bold leading-none tabular-nums lg:truncate ${
                loading || rangeLoading
                  ? 'text-[#111827]'
                  : activityKpis.avgCallPerDay < activityKpis.callTarget
                  ? 'text-[#DC2626]'
                  : 'text-[#059669]'
              }`}
            >
              {loading || rangeLoading ? '...' : formatDecimalID(activityKpis.avgCallPerDay)}
            </span>
            <div className="hidden lg:block relative shrink-0">
              <button
                type="button"
                aria-label="Rincian Call"
                aria-expanded={openKpiTooltip === 'call'}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenKpiTooltip((prev) => (prev === 'call' ? null : 'call'));
                }}
                className="h-[24px] px-1.5 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-[10.5px] font-medium text-[#6B7280] inline-flex items-center gap-1 transition-colors"
              >
                <Info className="w-3 h-3 shrink-0" />
                <span>Info</span>
              </button>
            </div>
          </div>
          {openKpiTooltip === 'call' && (
            <div
              role="tooltip"
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 lg:left-auto lg:right-3.5 top-full mt-1.5 z-30 w-[196px] max-w-[calc(100vw-24px)] rounded-lg bg-white border border-[#E5E7EB] shadow-lg p-2.5 text-[11.5px] text-[#374151] tabular-nums"
            >
              <div className="font-semibold text-[#111827]">
                {activityKpis.totalCalls} Call · {activityKpis.activeDays} hr
              </div>
              <div className="text-[10.5px] text-[#6B7280] mt-0.5">
                {compactRangeLabel}
                {isSpv ? ` · Rata-rata per RM (${activityKpis.activeRmCount} RM aktif)` : ''}
              </div>
            </div>
          )}
        </div>

        {/* Card 2: Visit / RM / hari (Mobile: seluruh kartu bisa diketuk untuk info; Desktop: tombol Info) */}
        <div
          role={!isDesktopViewport ? 'button' : undefined}
          tabIndex={!isDesktopViewport ? 0 : undefined}
          aria-expanded={!isDesktopViewport ? openKpiTooltip === 'visit' : undefined}
          aria-label={!isDesktopViewport ? 'Rincian Visit per RM per hari' : undefined}
          onClick={() => {
            if (!isDesktopViewport) {
              setOpenKpiTooltip((prev) => (prev === 'visit' ? null : 'visit'));
            }
          }}
          onKeyDown={(e) => {
            if (!isDesktopViewport && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              setOpenKpiTooltip((prev) => (prev === 'visit' ? null : 'visit'));
            }
          }}
          className={`relative bg-white border rounded-xl px-3 lg:px-3.5 py-2.5 min-h-[78px] flex flex-col justify-between min-w-0 cursor-pointer lg:cursor-default transition-colors ${
            !isDesktopViewport && openKpiTooltip === 'visit'
              ? 'border-[#5B2C91]/50 bg-[#FAF8FD]/40'
              : 'border-[#E5E7EB] active:bg-[#F9FAFB] lg:active:bg-white'
          }`}
        >
          <div className="flex flex-wrap lg:flex-nowrap items-start lg:items-center justify-between gap-x-2 gap-y-0.5">
            <span className="text-[11.5px] font-medium text-[#6B7280] leading-snug lg:truncate">
              {isSpv ? 'Visit / RM / hari' : 'Visit / hari'}
            </span>
            <span className="text-[11px] text-[#9CA3AF] tabular-nums shrink-0 whitespace-nowrap">
              Target {activityKpis.visitTarget}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 mt-1.5">
            <span
              className={`text-[20px] lg:text-[22px] font-bold leading-none tabular-nums lg:truncate ${
                loading || rangeLoading
                  ? 'text-[#111827]'
                  : activityKpis.avgVisitPerDay < activityKpis.visitTarget
                  ? 'text-[#DC2626]'
                  : 'text-[#059669]'
              }`}
            >
              {loading || rangeLoading ? '...' : formatDecimalID(activityKpis.avgVisitPerDay)}
            </span>
            <div className="hidden lg:block relative shrink-0">
              <button
                type="button"
                aria-label="Rincian Visit"
                aria-expanded={openKpiTooltip === 'visit'}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenKpiTooltip((prev) => (prev === 'visit' ? null : 'visit'));
                }}
                className="h-[24px] px-1.5 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-[10.5px] font-medium text-[#6B7280] inline-flex items-center gap-1 transition-colors"
              >
                <Info className="w-3 h-3 shrink-0" />
                <span>Info</span>
              </button>
            </div>
          </div>
          {openKpiTooltip === 'visit' && (
            <div
              role="tooltip"
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 lg:right-3.5 top-full mt-1.5 z-30 w-[196px] max-w-[calc(100vw-24px)] rounded-lg bg-white border border-[#E5E7EB] shadow-lg p-2.5 text-[11.5px] text-[#374151] tabular-nums"
            >
              <div className="font-semibold text-[#111827]">
                {activityKpis.totalVisits} Visit · {activityKpis.activeDays} hr
              </div>
              <div className="text-[10.5px] text-[#6B7280] mt-0.5">
                {compactRangeLabel}
                {isSpv ? ` · Rata-rata per RM (${activityKpis.activeRmCount} RM aktif)` : ''}
              </div>
            </div>
          )}
        </div>

        {/* Card 3: Overdue (RM) OR Kehadiran Tim (Pimpinan) */}
        {isSpv ? (
          <div className="bg-white border border-[#E5E7EB] rounded-xl px-3 lg:px-3.5 py-2.5 min-h-[78px] flex flex-col justify-between min-w-0">
            <div className="flex flex-wrap lg:flex-nowrap items-start lg:items-center justify-between gap-x-2 gap-y-0.5">
              <span className="text-[11.5px] font-medium text-[#6B7280] leading-snug lg:truncate">Kehadiran Tim</span>
              <span className="text-[11px] text-[#9CA3AF] tabular-nums shrink-0 whitespace-nowrap">Hari ini</span>
            </div>
            <div className="mt-1 space-y-0.5">
              <div className="flex flex-wrap lg:flex-nowrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
                <span className="text-[20px] lg:text-[22px] font-bold text-[#111827] leading-none tabular-nums shrink-0">
                  {loading ? '...' : `${teamStats.present}/${teamStats.totalMembers}`}
                </span>
                {!loading && (
                  <span
                    className={`text-[10.5px] font-semibold tabular-nums leading-snug lg:truncate ${
                      teamStats.notCheckedIn > 0 ? 'text-[#DC2626]' : 'text-[#6B7280]'
                    }`}
                  >
                    {teamStats.notCheckedIn} Belum Check-In
                  </span>
                )}
              </div>
              <div className="text-[10.5px] text-[#6B7280] tabular-nums leading-snug lg:truncate">
                {teamStats.wfo} WFO · {teamStats.wfh} WFH · {teamStats.leave} Cuti
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('my-leads', { quickFilter: 'overdue' })}
            className={`rounded-xl px-3 lg:px-3.5 py-2.5 min-h-[78px] lg:max-h-[80px] flex flex-col justify-between text-left min-w-0 border transition-colors ${
              leadStats.overdueCount > 0
                ? 'bg-[#FEF2F2] border-[#FECACA] hover:border-[#FCA5A5]'
                : 'bg-white border-[#E5E7EB] hover:border-[#D1D5DB]'
            }`}
          >
            <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-2 gap-y-0.5 w-full">
              <span
                className={`text-[11.5px] font-semibold leading-snug lg:truncate ${
                  leadStats.overdueCount > 0 ? 'text-[#B91C1C]' : 'text-[#6B7280]'
                }`}
              >
                Overdue
              </span>
              <span
                className={`text-[10.5px] leading-snug lg:truncate ${
                  leadStats.overdueCount > 0 ? 'text-[#DC2626]' : 'text-[#9CA3AF]'
                }`}
              >
                Aktif
              </span>
            </div>
            <div className="flex flex-wrap lg:flex-nowrap items-baseline justify-between gap-x-2 gap-y-0.5 mt-1 w-full">
              <span
                className={`text-[20px] lg:text-[22px] font-bold leading-none tabular-nums lg:truncate ${
                  leadStats.overdueCount > 0 ? 'text-[#DC2626]' : 'text-[#111827]'
                }`}
              >
                {loading
                  ? '...'
                  : `${leadStats.overdueCount} ${leadStats.overdueCount === 1 ? 'Lead' : 'Leads'}`}
              </span>
              <span
                className={`text-[11px] leading-snug lg:truncate ${
                  leadStats.overdueCount > 0 ? 'text-[#B91C1C]' : 'text-[#6B7280]'
                }`}
              >
                Lewat tenggat
              </span>
            </div>
          </button>
        )}

        {/* Card 4: Closing */}
        <div className="bg-white border border-[#E5E7EB] rounded-xl px-3 lg:px-3.5 py-2.5 min-h-[78px] lg:max-h-[80px] flex flex-col justify-between min-w-0">
          <div className="flex flex-wrap lg:flex-nowrap items-start lg:items-center justify-between gap-x-2 gap-y-0.5">
            <span className="text-[11.5px] font-medium text-[#6B7280] leading-snug lg:truncate">
              {isSpv ? 'Closing Cabang' : 'Closing'}
            </span>
            <span className="text-[11px] text-[#9CA3AF] tabular-nums shrink-0 whitespace-nowrap">
              {rangeDays} hr
            </span>
          </div>
          <div className="flex flex-wrap lg:flex-nowrap items-baseline justify-between gap-x-2 gap-y-0.5 mt-1">
            <span
              className={`text-[19px] sm:text-[20px] lg:text-[22px] font-bold leading-tight lg:leading-none tabular-nums whitespace-nowrap lg:truncate ${
                leadStats.rangeClosedWonAmount > 0 ? 'text-[#059669]' : 'text-[#111827]'
              }`}
            >
              {loading ? '...' : formatCompactIDR(leadStats.rangeClosedWonAmount)}
            </span>
            <span className="text-[11px] text-[#6B7280] tabular-nums shrink-0 whitespace-nowrap">
              {leadStats.rangeClosedWonCount} Won
            </span>
          </div>
        </div>
      </div>

      {/* 3. BARIS TENGAH: Grafik Tren Call & Visit (Kiri 8 col, lebih lebar) + Status Pipeline Donut (Kanan 4 col) */}
      <div
        className={`grid-cols-1 lg:grid-cols-12 gap-3 items-stretch ${
          mobileTab === 'grafik' ? 'grid' : 'hidden lg:grid'
        }`}
      >
        {/* Chart 1: Tren Call & Visit (Grouped Bar per Hari, ~180px height) */}
        <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl p-3.5 flex flex-col min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-[#111827] leading-snug">
                {isSpv ? 'Tren Call & Visit Tim' : 'Tren Call & Visit'}
              </h2>
              <p className="text-[11.5px] text-[#6B7280] tabular-nums leading-snug lg:truncate">
                <span className="lg:hidden">{mobileRangeLabel}</span>
                <span className="hidden lg:inline">
                  {shortRangeLabel} ({rangeDays} hari)
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Series Filter: Semua | Call | Visit */}
              <div
                className="inline-flex items-center rounded-lg bg-[#F3F4F6] p-0.5"
                role="group"
                aria-label="Filter seri grafik"
              >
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
                      className={`h-[28px] px-2.5 rounded-md text-[11.5px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#5B2C91] text-white'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Sort Date Toggle (neutral secondary button) */}
              <button
                type="button"
                onClick={() => setDateSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                className="h-[30px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors"
                title="Ubah urutan tanggal"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                <span>{dateSortOrder === 'asc' ? 'Terlama' : 'Terbaru'}</span>
              </button>
            </div>
          </div>

          {/* Legend & Interactive Tooltip Strip (bars only; target labels sit directly on the dashed lines) */}
          <div className="min-h-[22px] mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#4B5563]">
              {(seriesFilter === 'all' || seriesFilter === 'call') && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#5B2C91]" />
                  <span>Call</span>
                </span>
              )}
              {(seriesFilter === 'all' || seriesFilter === 'visit') && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#C59B48]" />
                  <span>Visit</span>
                </span>
              )}
            </div>

            {activeDayStat && hasTrendActivity && (
              <div className="inline-flex items-center gap-2.5 px-2.5 py-0.5 rounded-md bg-[#111827] text-white tabular-nums text-[11px]">
                <span className="font-semibold">{activeDayStat.fullDate}</span>
                {(seriesFilter === 'all' || seriesFilter === 'call') && (
                  <span>Call: {activeDayStat.call}</span>
                )}
                {(seriesFilter === 'all' || seriesFilter === 'visit') && (
                  <span>Visit: {activeDayStat.visit}</span>
                )}
              </div>
            )}
          </div>

          {/* Chart Body (Fixed height; Mobile 1:1 proportional SVG >= 11px text, Desktop 680x180 unchanged) */}
          <div ref={trendChartBoxRef} className="w-full h-[196px] lg:h-[180px] flex items-center justify-center">
            {loading || rangeLoading ? (
              <span className="text-[12.5px] text-[#6B7280]">Memuat grafik tren...</span>
            ) : !hasTrendActivity ? (
              <div className="w-full h-full rounded-lg border border-dashed border-[#E5E7EB] bg-[#FAFAFA] flex flex-col items-center justify-center text-center px-4">
                <p className="text-[13px] font-medium text-[#4B5563]">
                  Belum ada aktivitas pada rentang ini
                </p>
                <p className="text-[11.5px] text-[#9CA3AF] mt-0.5 tabular-nums">
                  {isDesktopViewport ? shortRangeLabel : mobileRangeLabel} · Ubah rentang tanggal untuk melihat riwayat sebelumnya
                </p>
              </div>
            ) : (
              (() => {
                const n = displayedTrend.length;
                const svgW = isDesktopViewport ? 680 : Math.max(280, Math.round(trendChartWidth || 308));
                const svgH = isDesktopViewport ? 180 : 196;
                const padLeft = isDesktopViewport ? 32 : 26;
                const padRight = isDesktopViewport ? 68 : 66;
                const padTop = isDesktopViewport ? 18 : 20;
                const padBottom = isDesktopViewport ? 26 : 28;
                const plotW = svgW - padLeft - padRight;
                const plotH = svgH - padTop - padBottom;
                const colW = plotW / Math.max(1, n);
                const yPos = (val: number) => padTop + plotH - (val / chartMaxVal) * plotH;

                const showCall = seriesFilter === 'all' || seriesFilter === 'call';
                const showVisit = seriesFilter === 'all' || seriesFilter === 'visit';
                const isGrouped = showCall && showVisit;

                const innerPad = Math.max(2, Math.min(8, colW * 0.14));
                const barGap = isGrouped ? (n > 20 ? 1 : isDesktopViewport ? 3 : 2) : 0;
                const singleBarW = isGrouped
                  ? Math.max(3, Math.min(isDesktopViewport ? 20 : 14, (colW - innerPad * 2 - barGap) / 2))
                  : Math.max(5, Math.min(isDesktopViewport ? 28 : 20, colW - innerPad * 2));

                const labelStep = isDesktopViewport
                  ? n <= 10
                    ? 1
                    : n <= 16
                    ? 2
                    : 5
                  : n <= 4
                  ? 1
                  : n <= 9
                  ? 2
                  : n <= 16
                  ? 4
                  : 6;
                const axisFontSize = isDesktopViewport ? '10.5' : '11';
                const targetFontSize = isDesktopViewport ? '9.5' : '11';
                const valueFontSize = isDesktopViewport ? '10' : '11';
                const callTargetY = yPos(Math.min(chartCallTarget, chartMaxVal));
                const visitTargetY = yPos(Math.min(chartVisitTarget, chartMaxVal));

                return (
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className={
                      isDesktopViewport
                        ? 'w-full h-[180px] overflow-visible'
                        : 'w-full h-[196px] block'
                    }
                    preserveAspectRatio={isDesktopViewport ? 'none' : 'xMidYMid meet'}
                    role="img"
                    aria-label="Grafik Tren Call dan Visit per Hari"
                  >
                    {/* Horizontal gridlines + Y labels */}
                    {yTicks.map((t) => {
                      const y = yPos(t);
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
                            x={padLeft - 6}
                            y={y + 4}
                            textAnchor="end"
                            fontSize={axisFontSize}
                            fontWeight="500"
                            fill="#6B7280"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {t}
                          </text>
                        </g>
                      );
                    })}

                    {/* Dashed Target Call (multiplied by activeRmCount for team view) + direct end-of-line label */}
                    {showCall && (
                      <g pointerEvents="none">
                        <line
                          x1={padLeft}
                          x2={svgW - padRight}
                          y1={callTargetY}
                          y2={callTargetY}
                          stroke="#5B2C91"
                          strokeWidth="1.25"
                          strokeDasharray="4 3"
                          strokeOpacity="0.7"
                        />
                        <text
                          x={svgW - padRight + 5}
                          y={callTargetY + 4}
                          textAnchor="start"
                          fontSize={targetFontSize}
                          fontWeight="600"
                          fill="#5B2C91"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          Target {chartCallTarget}
                        </text>
                      </g>
                    )}

                    {/* Dashed Target Visit (multiplied by activeRmCount for team view) + direct end-of-line label */}
                    {showVisit && (
                      <g pointerEvents="none">
                        <line
                          x1={padLeft}
                          x2={svgW - padRight}
                          y1={visitTargetY}
                          y2={visitTargetY}
                          stroke="#C59B48"
                          strokeWidth="1.25"
                          strokeDasharray="4 3"
                          strokeOpacity="0.85"
                        />
                        <text
                          x={svgW - padRight + 5}
                          y={visitTargetY + 4}
                          textAnchor="start"
                          fontSize={targetFontSize}
                          fontWeight="600"
                          fill="#9A6B1E"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          Target {chartVisitTarget}
                        </text>
                      </g>
                    )}

                    {/* Grouped Bars per Day */}
                    {displayedTrend.map((d, idx) => {
                      const cx = padLeft + colW * idx + colW / 2;
                      const isHovered = hoveredDay === d.key;

                      const callVal = showCall ? d.call : 0;
                      const visitVal = showVisit ? d.visit : 0;
                      const callH = (callVal / chartMaxVal) * plotH;
                      const visitH = (visitVal / chartMaxVal) * plotH;
                      const callY = padTop + plotH - callH;
                      const visitY = padTop + plotH - visitH;

                      const groupTotalW = isGrouped ? singleBarW * 2 + barGap : singleBarW;
                      const startX = cx - groupTotalW / 2;
                      const callX = startX;
                      const visitX = isGrouped ? startX + singleBarW + barGap : startX;

                      const isLast = idx === n - 1;
                      const tooCloseToLast = !isDesktopViewport && !isLast && n - 1 - idx < labelStep && n > 4;
                      const showXLabel = isLast || (idx % labelStep === 0 && !tooCloseToLast);

                      return (
                        <g
                          key={d.key}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredDay(d.key)}
                          onMouseLeave={() => setHoveredDay(null)}
                          onClick={() => setHoveredDay((prev) => (prev === d.key ? null : d.key))}
                        >
                          <title>
                            {`${d.fullDate} — Call: ${d.call}, Visit: ${d.visit}`}
                          </title>

                          {/* Hover Column Highlight */}
                          <rect
                            x={padLeft + colW * idx + 1}
                            y={padTop}
                            width={Math.max(4, colW - 2)}
                            height={plotH}
                            rx="4"
                            fill={isHovered ? '#F3F4F6' : 'transparent'}
                          />

                          {/* Call Bar (#5B2C91) */}
                          {showCall && callVal > 0 && (
                            <>
                              <rect
                                x={callX}
                                y={callY}
                                width={singleBarW}
                                height={Math.max(3, callH)}
                                rx="2"
                                fill={isHovered ? '#4A1E7A' : '#5B2C91'}
                              />
                              {!hideBarDirectNumbers && (
                                <text
                                  x={callX + singleBarW / 2}
                                  y={Math.max(12, callY - 4)}
                                  textAnchor="middle"
                                  fontSize={valueFontSize}
                                  fontWeight="700"
                                  fill="#374151"
                                  style={{ fontVariantNumeric: 'tabular-nums' }}
                                >
                                  {callVal}
                                </text>
                              )}
                            </>
                          )}

                          {/* Visit Bar (#C59B48) */}
                          {showVisit && visitVal > 0 && (
                            <>
                              <rect
                                x={visitX}
                                y={visitY}
                                width={singleBarW}
                                height={Math.max(3, visitH)}
                                rx="2"
                                fill={isHovered ? '#B58932' : '#C59B48'}
                              />
                              {!hideBarDirectNumbers && (
                                <text
                                  x={visitX + singleBarW / 2}
                                  y={Math.max(12, visitY - 4)}
                                  textAnchor="middle"
                                  fontSize={valueFontSize}
                                  fontWeight="700"
                                  fill="#8A6118"
                                  style={{ fontVariantNumeric: 'tabular-nums' }}
                                >
                                  {visitVal}
                                </text>
                              )}
                            </>
                          )}

                          {/* Subtle baseline marker when both values are 0 */}
                          {callVal === 0 && visitVal === 0 && (
                            <rect
                              x={cx - Math.min(8, groupTotalW / 2)}
                              y={padTop + plotH - 2}
                              width={Math.min(16, groupTotalW)}
                              height={2}
                              rx="1"
                              fill="#E5E7EB"
                            />
                          )}

                          {/* X-axis label */}
                          {showXLabel && (
                            <text
                              x={cx}
                              y={svgH - 7}
                              textAnchor="middle"
                              fontSize={axisFontSize}
                              fontWeight={d.isToday || isHovered ? '700' : '500'}
                              fill={d.isToday || isHovered ? '#111827' : '#6B7280'}
                            >
                              {d.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                );
              })()
            )}
          </div>
        </div>

        {/* Chart 2: Status Pipeline (Donut — sembunyikan baris legend bernilai 0) */}
        <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <h2 className="text-[14px] font-bold text-[#111827] leading-snug">Status Pipeline</h2>
            <p className="text-[11.5px] text-[#6B7280] tabular-nums">
              Distribusi status leads · {shortRangeLabel}
            </p>
          </div>

          <div className="my-3 flex flex-row items-center gap-3.5">
            {/* Compact Donut SVG */}
            <div className="relative w-[104px] h-[104px] shrink-0">
              <svg
                viewBox="0 0 128 128"
                className="w-full h-full -rotate-90"
                role="img"
                aria-label="Donut Status Pipeline"
              >
                <circle cx="64" cy="64" r="46" fill="none" stroke="#F3F4F6" strokeWidth="17" />
                {leadStats.totalLeads > 0 &&
                  donutSegments.map((seg) => {
                    if (seg.count === 0) return null;
                    const isFocused = hoveredSlice === seg.key;
                    const isDimmed = hoveredSlice !== null && !isFocused;
                    return (
                      <circle
                        key={seg.key}
                        cx="64"
                        cy="64"
                        r={seg.r}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={isFocused ? 19 : 17}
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
                <span className="text-[20px] font-bold text-[#111827] leading-tight tabular-nums">
                  {activeDonutSeg ? activeDonutSeg.count : leadStats.totalLeads}
                </span>
                <span className="text-[10px] text-[#6B7280] font-medium leading-tight">
                  {activeDonutSeg ? activeDonutSeg.shortLabel : 'Total Leads'}
                </span>
              </div>
            </div>

            {/* Legend (ONLY non-zero status rows) */}
            <div className="flex-1 min-w-0 space-y-1.5">
              {visibleDonutLegend.length === 0 ? (
                <p className="text-[12px] text-[#6B7280]">Belum ada data leads.</p>
              ) : (
                visibleDonutLegend.map((seg) => {
                  const isFocused = hoveredSlice === seg.key;
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      onMouseEnter={() => setHoveredSlice(seg.key)}
                      onMouseLeave={() => setHoveredSlice(null)}
                      onClick={() => setHoveredSlice((prev) => (prev === seg.key ? null : seg.key))}
                      className={`w-full flex items-center justify-between gap-2 text-left rounded-md px-1.5 py-0.5 -mx-1.5 transition-colors ${
                        isFocused ? 'bg-[#F3F4F6]' : 'hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="text-[12px] text-[#374151] truncate">{seg.label}</span>
                      </span>
                      <span
                        className={`text-[12px] font-semibold shrink-0 whitespace-nowrap tabular-nums ${
                          seg.key === 'overdue' ? 'text-[#DC2626]' : 'text-[#111827]'
                        }`}
                      >
                        {seg.count} ({seg.pct}%)
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Footer: Total Nilai Pipeline + Success Rate */}
          <div className="pt-2 border-t border-[#F3F4F6] space-y-1.5 text-[11.5px] text-[#6B7280] tabular-nums">
            <div className="flex items-center justify-between gap-2">
              {activeDonutSeg ? (
                <>
                  <span className="font-semibold text-[#111827] truncate">{activeDonutSeg.label}</span>
                  <span className="font-semibold text-[#111827] shrink-0">
                    {formatCompactIDR(activeDonutSeg.amount)}
                  </span>
                </>
              ) : (
                <>
                  <span>Total Nilai Pipeline</span>
                  <span className="font-bold text-[#111827] shrink-0">
                    {formatCompactIDR(leadStats.totalPipelineAmount)}
                  </span>
                </>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="leading-snug lg:truncate">
                Success Rate{' '}
                <span className="text-[10.5px] text-[#9CA3AF]">
                  ({leadStats.closedWonCount} dari {leadStats.totalLeads} leads)
                </span>
              </span>
              <span
                className={`font-bold shrink-0 ${
                  successRatePct > 0 ? 'text-[#059669]' : 'text-[#6B7280]'
                }`}
              >
                {successRateLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. BARIS TERAKHIR: Prioritas Nasabah / Ringkasan Downline (Kiri 8 col) + Pipeline vs Closing per Produk (Kanan 4 col) */}
      <div
        className={`grid-cols-1 lg:grid-cols-12 gap-3 items-start ${
          mobileTab === 'ringkasan' || mobileTab === 'grafik' ? 'grid' : 'hidden lg:grid'
        }`}
      >
        {/* Right Card: Pipeline vs Closing per Produk (100% synced with Donut Total Nilai Pipeline) */}
        <div
          className={`order-1 lg:order-2 lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-3.5 min-w-0 ${
            mobileTab === 'grafik' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 mb-3">
            <h2 className="text-[14px] font-bold text-[#111827] leading-snug lg:truncate">
              Pipeline vs Closing per Produk
            </h2>
            {productStats.length > 0 && (
              <div className="flex items-center gap-2 text-[10.5px] font-medium text-[#6B7280] shrink-0">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-[2px] bg-[#DDD6FE]" />
                  Pipeline
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-[2px] bg-[#5B2C91]" />
                  Won
                </span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-4 text-center text-[12px] text-[#6B7280]">Memuat data produk...</div>
          ) : productStats.length === 0 ? (
            <div className="py-4 px-3 rounded-lg bg-[#FAFAFA] border border-dashed border-[#E5E7EB] text-center text-[12px] text-[#6B7280]">
              Belum ada pipeline aktif atau closing produk.
            </div>
          ) : (
            <div>
              <div className="space-y-2.5">
                {productStats.map((item) => {
                  const progress = getClosingProgress(item);
                  const isFocused = hoveredProduct === item.product;

                  return (
                    <div
                      key={item.product}
                      title={`${item.product}: Closing ${progress.pctLabel} (${item.wonLeadCount}/${item.leadCount} leads Won · ${formatIDR(item.closing)} / ${formatIDR(item.pipeline)})`}
                      onMouseEnter={() => setHoveredProduct(item.product)}
                      onMouseLeave={() => setHoveredProduct(null)}
                      onClick={() => setHoveredProduct((prev) => (prev === item.product ? null : item.product))}
                      className={`rounded-lg px-1.5 py-1 -mx-1.5 cursor-pointer transition-colors ${
                        isFocused ? 'bg-[#F3F4F6]' : 'hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-2 gap-y-0.5 mb-1.5">
                        <span className="text-[12px] font-semibold text-[#111827] leading-snug lg:truncate">{item.product}</span>
                        <span className="text-[11.5px] font-semibold text-[#111827] shrink-0 tabular-nums whitespace-nowrap">
                          Rp {formatJtNumber(item.closingJt)} Jt / {formatJtNumber(item.pipelineJt)} Jt{' '}
                          <span
                            className={
                              item.closing > 0 ? 'text-[#059669]' : 'text-[#6B7280] font-medium'
                            }
                          >
                            · {progress.pctLabel}
                          </span>
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`Proporsi Closing Won ${item.product}`}
                        aria-valuenow={progress.ariaValue}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-2 w-full rounded-full bg-[#DDD6FE] overflow-hidden"
                      >
                        <div
                          className="h-full rounded-full bg-[#5B2C91] transition-all duration-300 ease-out"
                          style={{ width: `${progress.barWidthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {(() => {
                const activeProgress = activeProductStat ? getClosingProgress(activeProductStat) : null;
                return (
                  <div
                    className={`mt-2.5 pt-2 h-[30px] border-t flex items-center justify-between gap-2 text-[11px] leading-[18px] text-[#6B7280] tabular-nums overflow-hidden ${
                      activeProductStat ? 'border-[#F3F4F6]' : 'border-transparent'
                    }`}
                  >
                    {activeProductStat && activeProgress ? (
                      <>
                        <span className="font-semibold text-[#111827] truncate min-w-0">
                          {activeProductStat.product} ({activeProductStat.wonLeadCount}/{activeProductStat.leadCount} leads Won)
                        </span>
                        <span
                          className={`font-semibold shrink-0 whitespace-nowrap ${
                            activeProductStat.closing > 0 ? 'text-[#059669]' : 'text-[#6B7280]'
                          }`}
                        >
                          {activeProgress.pctLabel} · {formatCompactIDR(activeProductStat.closing)}
                        </span>
                      </>
                    ) : (
                      <span aria-hidden="true">&nbsp;</span>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Left Card: Prioritas Nasabah Hari Ini (RM) OR Ringkasan Downline (Pimpinan) */}
        <div
          className={`order-2 lg:order-1 lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden min-w-0 ${
            mobileTab === 'ringkasan' ? 'block' : 'hidden lg:block'
          }`}
        >
          {isSpv ? (
            <>
              <div className="px-3.5 py-2.5 border-b border-[#F3F4F6] flex items-start lg:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-bold text-[#111827] leading-snug lg:truncate">
                      Ringkasan Downline
                    </h2>
                    {rangeLoading && members.length > 0 && (
                      <span className="text-[11px] text-[#6B7280]">Sinkron...</span>
                    )}
                  </div>
                  <p className="text-[11.5px] text-[#6B7280] leading-snug lg:truncate">
                    <span className="lg:hidden">
                      {isHqBranchView
                        ? `Kepala Cabang / BM & sebaran status RM · ${mobileRangeLabel}`
                        : `Target ${activityKpis.callTarget} Call & ${activityKpis.visitTarget} Visit/hr · ${mobileRangeLabel}`}
                    </span>
                    <span className="hidden lg:inline">
                      {isHqBranchView
                        ? `Kepala Cabang / BM & sebaran status RM · ${shortRangeLabel}`
                        : `Target ${activityKpis.callTarget} Call & ${activityKpis.visitTarget} Visit/hr · ${shortRangeLabel}`}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('monitoring-team')}
                  className="h-[32px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12px] font-semibold text-white inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <span>Tabel Lengkap</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {loading && members.length === 0 ? (
                <div className="py-5 px-4 text-center text-[12.5px] text-[#6B7280]">
                  Memuat ringkasan tim...
                </div>
              ) : isHqBranchView ? (
                <div className="divide-y divide-[#F3F4F6]">
                  {hqBranchHeads.map((b) => (
                    <div key={b.head.userId} className="px-3.5 py-2.5 hover:bg-[#FAFAFC] transition-colors">
                      {/* Desktop Row */}
                      <div className="hidden lg:flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-bold text-[#111827] truncate">
                              {b.head.name}
                            </span>
                            <span className="text-[11px] text-[#6B7280] whitespace-nowrap">
                              {b.attendanceDisplay}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#6B7280] truncate">
                            {b.unitName} · {b.rmCount} RM
                          </div>
                        </div>

                        {/* Sebaran Status RM */}
                        <div className="inline-flex flex-nowrap items-center gap-1.5 text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#DC2626]">
                            M {b.redCount}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309]">
                            K {b.yellowCount}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D]">
                            H {b.greenCount}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563]">
                            C {b.cutiCount}
                          </span>
                        </div>

                        <div className="text-right whitespace-nowrap tabular-nums shrink-0 min-w-[60px]">
                          <div
                            className={`text-[12.5px] font-bold ${
                              b.totalClosedWon > 0 ? 'text-[#059669]' : 'text-[#374151]'
                            }`}
                          >
                            {b.totalClosedWon} Won
                          </div>
                          <div className="text-[10.5px] text-[#6B7280]">{b.totalActiveLeads} aktif</div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onNavigate('monitoring-team', { branchHeadId: b.head.userId })}
                          className="inline-flex items-center gap-1 h-[30px] px-2.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[11.5px] font-semibold text-white shrink-0 whitespace-nowrap transition-colors"
                        >
                          <span>Tim Sales</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Mobile Card */}
                      <div className="lg:hidden space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[14px] font-bold text-[#111827] truncate">{b.head.name}</div>
                            <div className="text-[12px] text-[#6B7280] truncate">
                              {b.unitName} · {b.rmCount} RM · {b.attendanceDisplay}
                            </div>
                          </div>
                          <span className="text-[12px] font-semibold text-[#111827] tabular-nums shrink-0">
                            {b.totalClosedWon} Won
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 text-[11px] font-semibold tabular-nums">
                          <div className="text-center py-1 rounded bg-[#FEE2E2] text-[#DC2626]">M {b.redCount}</div>
                          <div className="text-center py-1 rounded bg-[#FEF3C7] text-[#B45309]">K {b.yellowCount}</div>
                          <div className="text-center py-1 rounded bg-[#DCFCE7] text-[#15803D]">H {b.greenCount}</div>
                          <div className="text-center py-1 rounded bg-[#F3F4F6] text-[#4B5563]">C {b.cutiCount}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate('monitoring-team', { branchHeadId: b.head.userId })}
                          className="w-full min-h-[38px] rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12.5px] font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <span>Lihat Tim Sales</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : evaluatedDownline.length === 0 ? (
                <div className="py-5 px-4 text-center text-[12.5px] text-[#6B7280]">
                  Belum ada data direct downline.
                </div>
              ) : (
                <div className="divide-y divide-[#F3F4F6]">
                  {evaluatedDownline.map((item) => {
                    const m = item.member;
                    const stStyle = TRAFFIC_LIGHT_STYLES[item.status];
                    const callColors = getMetricColorClasses(item.status, item.callMet);
                    const visitColors = getMetricColorClasses(item.status, item.visitMet);

                    return (
                      <div key={m.userId} className="px-3.5 py-2.5 hover:bg-[#FAFAFC] transition-colors">
                        {/* Desktop Row */}
                        <div className="hidden lg:flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-bold text-[#111827] truncate">{m.name}</div>
                            <div className="text-[11.5px] text-[#6B7280] truncate">
                              {item.onLeave ? 'Cuti' : item.attendanceDisplay}
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${stStyle.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${stStyle.dotClass}`} />
                              <span>{item.statusLabel}</span>
                            </span>

                            <div className="text-[12px] font-semibold whitespace-nowrap tabular-nums min-w-[155px] text-right">
                              {item.onLeave ? (
                                <span className="text-[#4B5563] font-medium">Cuti Resmi</span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5">
                                  <span className={callColors.textClass}>
                                    Call {formatAvgID(item.avgCall)}/{item.callTarget}
                                  </span>
                                  <span className="text-[#9CA3AF]">·</span>
                                  <span className={visitColors.textClass}>
                                    Visit {formatAvgID(item.avgVisit)}/{item.visitTarget}
                                  </span>
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => onSelectDownline(m.userId, m.name)}
                              className="inline-flex items-center gap-1 h-[30px] px-2.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[11.5px] font-semibold text-white transition-colors"
                            >
                              <span>Leads</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Mobile Row */}
                        <div className="lg:hidden space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                            <div className="min-w-0 flex-1">
                              <div className="text-[14px] font-bold text-[#111827] leading-snug break-words">{m.name}</div>
                              <div className="text-[12px] text-[#6B7280] leading-snug break-words">
                                {item.onLeave ? 'Cuti' : item.attendanceDisplay}
                              </div>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 whitespace-nowrap ${stStyle.badgeClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${stStyle.dotClass}`} />
                              <span>{item.status === 'RED' ? 'Di bawah target' : item.statusLabel}</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[12.5px] font-semibold tabular-nums min-w-0">
                              {item.onLeave ? (
                                <span className="text-[#4B5563]">Cuti Resmi</span>
                              ) : (
                                <span className="inline-flex flex-wrap items-center gap-1.5">
                                  <span className={callColors.textClass}>
                                    Call {formatAvgID(item.avgCall)}/{item.callTarget}
                                  </span>
                                  <span className="text-[#9CA3AF]">·</span>
                                  <span className={visitColors.textClass}>
                                    Visit {formatAvgID(item.avgVisit)}/{item.visitTarget}
                                  </span>
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectDownline(m.userId, m.name)}
                              className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12px] font-semibold text-white shrink-0 transition-colors"
                            >
                              <span>Lihat Leads</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              {/* RM Priority Section */}
              <div className="px-3.5 py-2.5 border-b border-[#F3F4F6] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h2 className="text-[14px] font-bold text-[#111827] leading-snug">
                    Prioritas Nasabah Hari Ini
                  </h2>

                  {customerGroups.length > 0 && (
                    <div className="inline-flex items-center rounded-lg bg-[#F3F4F6] p-0.5">
                      {(
                        [
                          { key: 'all', label: 'Semua', count: priorityFilterCounts.all, icon: null },
                          {
                            key: 'priority',
                            label: 'Prioritas',
                            count: priorityFilterCounts.priority,
                            icon: <Crown className="w-3 h-3 shrink-0" />,
                          },
                          {
                            key: 'due',
                            label: 'Overdue',
                            count: priorityFilterCounts.due,
                            icon: <AlertCircle className="w-3 h-3 shrink-0" />,
                          },
                        ] as const
                      ).map((opt) => {
                        const active = priorityFilter === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setPriorityFilter(opt.key)}
                            className={`h-[26px] px-2 rounded-md text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors tabular-nums ${
                              active
                                ? 'bg-[#5B2C91] text-white'
                                : 'text-[#4B5563] hover:text-[#111827]'
                            }`}
                          >
                            {opt.icon}
                            <span>{opt.label}</span>
                            <span className={active ? 'text-white/80' : 'text-[#6B7280]'}>
                              ({opt.count})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('my-leads')}
                  className="h-[30px] px-2.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12px] font-semibold text-white inline-flex items-center justify-center gap-1 shrink-0 transition-colors"
                >
                  <span>Semua Leads</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {loading ? (
                <div className="py-4 px-4 text-center text-[12.5px] text-[#6B7280]">
                  Memuat prioritas nasabah...
                </div>
              ) : filteredCustomerGroups.length === 0 ? (
                <div className="p-3.5">
                  <div className="py-4 px-3 rounded-lg bg-[#FAFAFA] border border-dashed border-[#E5E7EB] text-center text-[12px] text-[#6B7280]">
                    Tidak ada nasabah aktif yang perlu ditindaklanjuti hari ini.
                  </div>
                </div>
              ) : (
                <>
                  {/* Desktop Compact Table */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[10.5px] font-semibold text-[#6B7280] uppercase tracking-wider">
                          <th className="py-2 pl-3.5 pr-3">Nasabah &amp; Produk</th>
                          <th className="py-2 px-3">Status &amp; Tenggat</th>
                          <th className="py-2 px-3 text-right">Nominal</th>
                          <th className="py-2 pl-3 pr-3.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6]">
                        {filteredCustomerGroups.slice(0, 6).map((g) => {
                          const isOverdue = g.priorityRank === 0;
                          const isPending = g.priorityRank === 1;
                          const isActioned = g.priorityRank === 2;
                          const statusLabel = isOverdue
                            ? g.overdueDays > 0
                              ? `Overdue ${g.overdueDays} hr`
                              : 'Overdue'
                            : isPending
                            ? 'Pending Today'
                            : 'Actioned';

                          return (
                            <tr key={g.groupKey} className="hover:bg-[#FAFAFC]">
                              <td className="py-2.5 pl-3.5 pr-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[13px] font-bold text-[#111827]">{g.clientName}</span>
                                  {g.isMuamalatPrioritas && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FEF9EC] border border-[#E5C97B] text-[10px] font-semibold text-[#8A5A12]">
                                      <Crown className="w-2.5 h-2.5 text-[#C59B48] shrink-0" />
                                      <span>Prioritas</span>
                                    </span>
                                  )}
                                  {g.products.map((prod) => (
                                    <span
                                      key={prod}
                                      className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[10px] font-medium text-[#374151]"
                                    >
                                      {prod}
                                    </span>
                                  ))}
                                </div>
                                <div className="text-[11px] text-[#6B7280] mt-0.5 truncate max-w-[340px]">
                                  {g.visitLocation || `Ref: ${g.referenceNo} · ${g.segment || g.customerCategory}`}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    isOverdue
                                      ? 'bg-[#FEF2F2] text-[#DC2626]'
                                      : isPending
                                      ? 'bg-[#FEF3C7] text-[#B45309]'
                                      : 'bg-[#ECFDF5] text-[#047857]'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isOverdue ? 'bg-[#DC2626]' : isPending ? 'bg-[#D97706]' : 'bg-[#10B981]'
                                    }`}
                                  />
                                  {statusLabel}
                                </span>
                                <div className={`text-[11px] mt-0.5 ${isOverdue ? 'text-[#DC2626]' : 'text-[#6B7280]'}`}>
                                  {isActioned ? 'Selesai hari ini' : `Due: ${formatDateID(g.dueDate)}`}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                                <span className="text-[12.5px] font-bold text-[#111827]">
                                  {formatIDR(g.totalAmount)}
                                </span>
                              </td>
                              <td className="py-2.5 pl-3 pr-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => onOpenLead(g.primaryLeadId)}
                                  className="inline-flex items-center gap-1 h-[30px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[11.5px] font-semibold transition-colors"
                                >
                                  <span>{isOverdue || isActioned ? 'Detail' : 'Follow Up'}</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Cards (412px) */}
                  <div className="lg:hidden divide-y divide-[#F3F4F6]">
                    {filteredCustomerGroups.slice(0, 6).map((g) => {
                      const isOverdue = g.priorityRank === 0;
                      const isPending = g.priorityRank === 1;
                      const isActioned = g.priorityRank === 2;
                      const statusLabel = isOverdue
                        ? g.overdueDays > 0
                          ? `Overdue ${g.overdueDays} hr`
                          : 'Overdue'
                        : isPending
                        ? 'Pending Today'
                        : 'Actioned';

                      return (
                        <div key={g.groupKey} className="p-3.5 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[14px] font-bold text-[#111827] truncate">{g.clientName}</div>
                              <div className="text-[12px] text-[#6B7280] truncate mt-0.5">
                                {g.visitLocation || `Ref ${g.referenceNo} · ${g.segment || g.customerCategory}`}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                                isOverdue
                                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                                  : isPending
                                  ? 'bg-[#FEF3C7] text-[#B45309]'
                                  : 'bg-[#ECFDF5] text-[#047857]'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {g.isMuamalatPrioritas && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF9EC] border border-[#E5C97B] text-[11px] font-semibold text-[#8A5A12]">
                                <Crown className="w-3 h-3 text-[#C59B48]" />
                                <span>Prioritas</span>
                              </span>
                            )}
                            {g.products.map((prod) => (
                              <span
                                key={prod}
                                className="px-2 py-0.5 rounded bg-[#F3F4F6] text-[11px] font-medium text-[#374151]"
                              >
                                {prod}
                              </span>
                            ))}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[13.5px] font-bold text-[#111827] tabular-nums">
                              {formatIDR(g.totalAmount)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenLead(g.primaryLeadId)}
                              className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12.5px] font-semibold shrink-0 transition-colors"
                            >
                              <span>{isOverdue || isActioned ? 'Detail' : 'Follow Up'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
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

      {/* 5. PETA SEBARAN KUNJUNGAN RM (LEAFLET) — KHUSUS PIMPINAN (SPV / BM / HQ), di bawah 4 baris utama */}
      {isSpv && (
        <div className={mobileTab === 'peta' ? 'block' : 'hidden lg:block'}>
          <VisitMapCard
            visits={visitMapPoints}
            onPhotoExpired={() => {
              api.teamVisits({ startDate, endDate }).then(setApiVisits).catch(reportApiError);
            }}
            rmOptions={visitMapRmOptions}
            branchOptions={visitMapBranchOptions}
            isMultiBranch={isMultiBranchSupervisor}
            startDate={startDate}
            endDate={endDate}
            rangeLabel={mobileRangeLabel}
            loading={loading || rangeLoading}
            onOpenLead={onOpenLead}
          />
        </div>
      )}
    </div>
  );
}
