import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  MapPin,
  Shield,
  ArrowRightLeft,
  ArrowUpDown,
  Calendar,
  AlertCircle,
  Image as ImageIcon,
  MessageSquare,
  SlidersHorizontal,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Ban,
  X,
  Crown,
  Layers,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { api, AssignableRm, Lead, MasterData, User, reportApiError, formatDateID, formatIDR } from '../api';
import { BulkReassignModal } from '../components/BulkReassignModal';
import {
  getLeadPriorityScore,
  getMasterPriorityTokens,
  isLeadOverdue,
  isPriorityCustomer,
  MyLeadsQuickFilter,
} from '../utils/leadPriority';
import { classifyClosedOutcome, isClosedBySystemLead } from '../utils/leadOutcome';
import { getDateKeyInTimeZone, resolveWorkSchedule } from '../utils/checkInStorage';
import { shiftDateKey } from '../utils/salesPerformance';

type StageKey = 'Open' | 'Pending' | 'Closed';
type ColumnOrderMode = 'open-first' | 'pending-first';
type GroupByKey = 'none' | 'leadsType' | 'segment' | 'product';
type DateFilterPreset = 'all' | 'today' | '7d' | '30d' | 'mtd' | 'custom';
type LeadSortBy = 'priority' | 'date-desc' | 'date-asc' | 'due-asc';

interface LeadEnrichment {
  photoCount: number;
  commentCount: number;
  closedAt: string | null;
  closedResult: string | null;
  visitLocation: string | null;
  hasCoords: boolean;
}

interface MyLeadsPageProps {
  mode: 'my' | 'downline';
  user?: User;
  downlineNik?: string;
  initialQuickFilter?: MyLeadsQuickFilter;
  onQuickFilterChange?: (qf: MyLeadsQuickFilter) => void;
  onSummaryChange?: (total: number, totalAmount: number) => void;
  onNewLead: () => void;
  onOpenLead: (leadId: string) => void;
  onBackToTeam?: () => void;
  onStaffLoaded?: (staff: User) => void;
}

const RAW_COORD_REGEX = /\(?\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\s*\)?/g;

function parseDateKey(raw?: string | null, timeZone: string = 'Asia/Jakarta'): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return getDateKeyInTimeZone(d, timeZone);
}

function getOverdueDays(dueDate?: string | null, timeZone: string = 'Asia/Jakarta'): number {
  const key = parseDateKey(dueDate, timeZone);
  if (!key) return 0;
  const due = new Date(`${key}T00:00:00`);
  const today = new Date(`${getDateKeyInTimeZone(new Date(), timeZone)}T00:00:00`);
  const diff = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

const GENERIC_LOCATION_LABELS = new Set([
  'lokasi visit terverifikasi',
  'lokasi visit terverifikasi (gps)',
]);

function isGenericLocation(loc?: string | null): boolean {
  if (!loc) return true;
  return GENERIC_LOCATION_LABELS.has(loc.trim().toLowerCase());
}

function sanitizeVisitLocation(loc?: string | null): string | null {
  if (!loc) return null;
  const cleaned = loc.replace(RAW_COORD_REGEX, '').replace(/\s{2,}/g, ' ').replace(/^[,\s-]+|[,\s-]+$/g, '').trim();
  if (!cleaned) return 'Lokasi Visit Terverifikasi';
  return cleaned;
}

function resolveBestVisitLocation(lead: Lead, meta?: LeadEnrichment): string | null {
  const extended = lead as Lead & {
    locationName?: string | null;
    visitAddress?: string | null;
    address?: string | null;
    visitLocation?: string | null;
  };
  const candidates = [
    extended.lastVisitLocation,
    meta?.visitLocation,
    extended.locationName,
    extended.visitAddress,
    extended.visitLocation,
    extended.address,
  ]
    .map((c) => sanitizeVisitLocation(c))
    .filter((c): c is string => Boolean(c));

  const specific = candidates.find((c) => !isGenericLocation(c));
  if (specific) return specific;
  if (candidates.length > 0) return candidates[0];

  const hasLeadCoords =
    lead.lastVisitLat !== null &&
    lead.lastVisitLat !== undefined &&
    lead.lastVisitLng !== null &&
    lead.lastVisitLng !== undefined;
  if (hasLeadCoords || meta?.hasCoords) return 'Lokasi Visit Terverifikasi';
  return null;
}

function normalizeStage(status?: string | null): StageKey {
  const s = (status || '').trim().toLowerCase();
  if (s === 'closed') return 'Closed';
  if (s === 'pending') return 'Pending';
  return 'Open';
}

function formatClosedGroupLabel(dateKey: string, todayKey: string, yesterdayKey: string): string {
  if (dateKey === todayKey) return 'Hari Ini';
  if (dateKey === yesterdayKey) return 'Kemarin';
  if (dateKey === '0000-00-00') return 'Tanggal Sebelumnya';
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

const STAGE_META: Record<
  StageKey,
  {
    label: string;
    subtitle: string;
    dotClass: string;
    columnClass: string;
    headerClass: string;
    titleClass: string;
    counterClass: string;
    amountClass: string;
    cardClass: string;
    groupHeaderClass: string;
    groupBadgeClass: string;
    activeTabClass: string;
    inactiveTabClass: string;
    emptyText: string;
  }
> = {
  Open: {
    label: 'Open',
    subtitle: 'Prospek baru & belum follow up',
    dotClass: 'bg-[#5B2C91]',
    columnClass: 'bg-[#FAF8FD] border-[#DDD6FE]',
    headerClass: 'bg-[#F4EFFB] border-b border-[#DDD6FE]',
    titleClass: 'text-[#3B1A66]',
    counterClass: 'bg-white border border-[#DDD6FE] text-[#5B2C91]',
    amountClass: 'text-[#5B2C91]',
    cardClass: 'border-[#DDD6FE] border-l-[3px] border-l-[#5B2C91] hover:border-[#5B2C91]/70',
    groupHeaderClass: 'bg-[#F3ECFC] border-[#DDD6FE] text-[#4C1D95]',
    groupBadgeClass: 'bg-white border border-[#DDD6FE] text-[#5B2C91]',
    activeTabClass: 'bg-[#5B2C91] border-[#5B2C91] text-white',
    inactiveTabClass: 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]',
    emptyText: 'Belum ada lead pada tahap Open.',
  },
  Pending: {
    label: 'Pending',
    subtitle: 'Dalam proses tindak lanjut',
    dotClass: 'bg-[#C59B48]',
    columnClass: 'bg-[#FFFDF5] border-[#F3D58D]',
    headerClass: 'bg-[#FEF7E0] border-b border-[#F3D58D]',
    titleClass: 'text-[#7C5310]',
    counterClass: 'bg-white border border-[#F3D58D] text-[#9A6B1E]',
    amountClass: 'text-[#9A6B1E]',
    cardClass: 'border-[#F3D58D] border-l-[3px] border-l-[#C59B48] hover:border-[#C59B48]',
    groupHeaderClass: 'bg-[#FDF4D7] border-[#F3D58D] text-[#7C5310]',
    groupBadgeClass: 'bg-white border border-[#F3D58D] text-[#9A6B1E]',
    activeTabClass: 'bg-[#C59B48] border-[#C59B48] text-white',
    inactiveTabClass: 'bg-[#FFFDF5] border-[#F3D58D] text-[#9A6B1E] hover:bg-[#FEF3C7]',
    emptyText: 'Belum ada lead pada tahap Pending.',
  },
  Closed: {
    label: 'Closed',
    subtitle: 'Dikelompokkan berdasarkan tanggal',
    dotClass: 'bg-[#059669]',
    columnClass: 'bg-[#F0FDF4] border-[#BBF7D0]',
    headerClass: 'bg-[#E3FAEC] border-b border-[#BBF7D0]',
    titleClass: 'text-[#065F46]',
    counterClass: 'bg-white border border-[#BBF7D0] text-[#059669]',
    amountClass: 'text-[#059669]',
    cardClass: 'border-[#BBF7D0] border-l-[3px] border-l-[#059669] hover:border-[#059669]/70',
    groupHeaderClass: 'bg-[#DCFCE7] border-[#BBF7D0] text-[#065F46]',
    groupBadgeClass: 'bg-white border border-[#BBF7D0] text-[#059669]',
    activeTabClass: 'bg-[#059669] border-[#059669] text-white',
    inactiveTabClass: 'bg-[#F0FDF4] border-[#BBF7D0] text-[#059669] hover:bg-[#DCFCE7]',
    emptyText: 'Belum ada lead yang ditutup.',
  },
};

export function MyLeadsPage({
  mode,
  user,
  downlineNik,
  initialQuickFilter = 'all',
  onQuickFilterChange,
  onSummaryChange,
  onNewLead,
  onOpenLead,
  onBackToTeam: _onBackToTeam,
  onStaffLoaded,
}: MyLeadsPageProps) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [master, setMaster] = useState<MasterData | null>(null);
  const [staff, setStaff] = useState<User | null>(null);
  const [rmOptions, setRmOptions] = useState<AssignableRm[]>([]);
  const [loadingRms, setLoadingRms] = useState(false);
  const [reassignTargetLead, setReassignTargetLead] = useState<Lead | null>(null);
  const [reassignRmId, setReassignRmId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [reassignSubmitting, setReassignSubmitting] = useState(false);
  const [reassignError, setReassignError] = useState('');
  const [reassignNotice, setReassignNotice] = useState('');
  const [bulkReassignOpen, setBulkReassignOpen] = useState(false);
  const [quickFilter, setQuickFilter] = useState<MyLeadsQuickFilter>(initialQuickFilter);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [groupBy, setGroupBy] = useState<GroupByKey>('none');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [sortBy, setSortBy] = useState<LeadSortBy>('priority');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [columnOrder, setColumnOrder] = useState<ColumnOrderMode>('open-first');
  const [filterPanelOpen, setFilterPanelOpen] = useState<boolean>(false);
  const [mobileStage, setMobileStage] = useState<StageKey>('Open');
  const [loading, setLoading] = useState<boolean>(true);
  const [metaByLeadId, setMetaByLeadId] = useState<Record<string, LeadEnrichment>>({});
  const [knownSources, setKnownSources] = useState<string[]>([]);

  const filterMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filterPanelOpen) return;
    function handleOutside(e: MouseEvent) {
      if (window.innerWidth < 1024) return;
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterPanelOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setFilterPanelOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [filterPanelOpen]);

  const branchTimeZone = useMemo(
    () => resolveWorkSchedule(user, master).timezone,
    [user, master]
  );
  const todayKey = useMemo(() => getDateKeyInTimeZone(new Date(), branchTimeZone), [branchTimeZone]);
  const yesterdayKey = useMemo(() => shiftDateKey(todayKey, -1), [todayKey]);

  const orderedStages: StageKey[] = useMemo(
    () => (columnOrder === 'open-first' ? ['Open', 'Pending', 'Closed'] : ['Pending', 'Open', 'Closed']),
    [columnOrder]
  );

  async function load(overrideStatus?: string) {
    setLoading(true);
    try {
      const params = {
        status: overrideStatus ?? statusFilter,
      };
      let fetched: Lead[] = [];
      if (mode === 'downline' && downlineNik) {
        const res = await api.downlineLeads(downlineNik, params);
        setStaff(res.staff);
        onStaffLoaded?.(res.staff);
        fetched = res.leads;
      } else {
        fetched = await api.myLeads(params);
      }
      setLeads(fetched);
      setKnownSources((prev) => {
        const next = new Set(prev);
        for (const l of fetched) {
          if (l.source && l.source.trim()) next.add(l.source.trim());
        }
        return Array.from(next).sort((a, b) => a.localeCompare(b));
      });
    } catch (error) {
      reportApiError(error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setQuickFilter(initialQuickFilter);
  }, [initialQuickFilter]);

  useEffect(() => {
    api.master().then(setMaster).catch(reportApiError);
  }, []);

  useEffect(() => {
    setStatusFilter('ALL');
    setSourceFilter('ALL');
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setSortBy('priority');
    setSearchQuery('');
    setMetaByLeadId({});
    setReassignNotice('');
    setReassignTargetLead(null);
    if (mode === 'downline') {
      setQuickFilter('all');
    }
    load('ALL');
  }, [mode, downlineNik]);

  const canQuickReassign = Boolean(
    mode === 'downline' &&
      staff &&
      staff.role === 'RM' &&
      (!user || user.canMonitorTeam || user.role === 'SPV' || user.role === 'HQ')
  );

  const isStaffOnLeave = useMemo(() => {
    if (!staff) return false;
    const att = (staff.attendanceToday || '').trim().toLowerCase();
    return att === 'cuti' || att === 'leave';
  }, [staff]);

  const activeOpenPendingCount = useMemo(
    () =>
      leads.filter((l) => {
        const s = normalizeStage(l.status);
        return s === 'Open' || s === 'Pending';
      }).length,
    [leads]
  );

  useEffect(() => {
    if (!canQuickReassign) {
      setRmOptions([]);
      return;
    }
    let active = true;
    setLoadingRms(true);
    api
      .assignableRms()
      .then((list) => {
        if (active) setRmOptions(list);
      })
      .catch((error) => {
        if (active) { setRmOptions([]); reportApiError(error); }
      })
      .finally(() => {
        if (active) setLoadingRms(false);
      });
    return () => {
      active = false;
    };
  }, [canQuickReassign]);

  async function openReassignModal(lead: Lead) {
    try {
      const detail = await api.leadDetail(lead.leadId);
      if (!detail.canReassign) { window.alert('Anda tidak memiliki akses memindahkan lead ini.'); return; }
      setReassignTargetLead(detail.lead);
      setReassignRmId('');
      setReassignReason('');
      setReassignError('');
    } catch (error) { reportApiError(error); }
  }

  function closeReassignModal() {
    if (reassignSubmitting) return;
    setReassignTargetLead(null);
    setReassignRmId('');
    setReassignReason('');
    setReassignError('');
  }

  async function handleQuickReassign(e: React.FormEvent) {
    e.preventDefault();
    if (!reassignTargetLead) return;
    if (!reassignRmId) {
      setReassignError('Silakan pilih akun RM tujuan terlebih dahulu.');
      return;
    }
    setReassignSubmitting(true);
    setReassignError('');
    try {
      const res = await api.reassignLead(reassignTargetLead.leadId, {
        targetUserId: reassignRmId,
        reason: reassignReason.trim() || undefined,
      });
      setReassignNotice(
        `${reassignTargetLead.clientName}: ${res.message} Riwayat pemindahan otomatis tercatat pada Pipeline History.`
      );
      setReassignTargetLead(null);
      setReassignRmId('');
      setReassignReason('');
      await load();
    } catch (err: any) {
      setReassignError(err.message || 'Gagal memindahkan lead ke RM tujuan.');
    } finally {
      setReassignSubmitting(false);
    }
  }

  // Populate enrichment directly from the 36-table lead payload (zero N+1 detail calls)
  useEffect(() => {
    const nextMap: Record<string, LeadEnrichment> = {};
    for (const l of leads) {
      nextMap[l.leadId] = {
        photoCount: Number(l.photoCount || 0),
        commentCount: Number(l.commentCount || 0),
        closedAt: l.closedAt || null,
        closedResult: l.closedResult || null,
        visitLocation: sanitizeVisitLocation(l.lastVisitLocation),
        hasCoords:
          l.lastVisitLat !== null &&
          l.lastVisitLat !== undefined &&
          l.lastVisitLng !== null &&
          l.lastVisitLng !== undefined,
      };
    }
    setMetaByLeadId(nextMap);
  }, [leads]);

  const masterPriorityTokens = useMemo(() => getMasterPriorityTokens(master), [master]);

  function handleSelectDatePreset(preset: DateFilterPreset) {
    setDatePreset(preset);
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    if (preset === 'custom') {
      if (!startDate) setStartDate(shiftDateKey(todayKey, -6));
      if (!endDate) setEndDate(todayKey);
      return;
    }
    setEndDate(todayKey);
    if (preset === 'today') {
      setStartDate(todayKey);
    } else if (preset === '7d') {
      setStartDate(shiftDateKey(todayKey, -6));
    } else if (preset === '30d') {
      setStartDate(shiftDateKey(todayKey, -29));
    } else {
      setStartDate(`${todayKey.slice(0, 7)}-01`);
    }
  }

  function handleChangeStartDate(nextStart: string) {
    if (!nextStart) {
      if (!endDate) {
        setDatePreset('all');
        setStartDate('');
      } else {
        setDatePreset('custom');
        setStartDate('');
      }
      return;
    }
    setDatePreset('custom');
    if (endDate && nextStart > endDate) {
      setStartDate(endDate);
      setEndDate(nextStart);
    } else {
      setStartDate(nextStart);
    }
  }

  function handleChangeEndDate(nextEnd: string) {
    if (!nextEnd) {
      if (!startDate) {
        setDatePreset('all');
        setEndDate('');
      } else {
        setDatePreset('custom');
        setEndDate('');
      }
      return;
    }
    setDatePreset('custom');
    if (startDate && nextEnd < startDate) {
      setEndDate(startDate);
      setStartDate(nextEnd);
    } else {
      setEndDate(nextEnd);
    }
  }

  const isPastArchiveDateFilter =
    datePreset === '7d' || datePreset === '30d' || datePreset === 'mtd' || datePreset === 'custom';

  // Date-range filtered leads across ALL Kanban stages (Open, Pending, Closed) & Monitoring mode.
  // Default view (Semua tanggal / Hari ini): Closed leads (including Closed By System) ONLY appear
  // on the day they were closed (WIB) so the board stays clean every morning; past Closed leads remain
  // accessible when the user explicitly selects a past date range (7 Hari, 30 Hari, Bulan Ini, Custom).
  const dateFilteredLeads = useMemo(() => {
    const inRange = (dateKey: string | null) => {
      if (!dateKey) return false;
      if (startDate && dateKey < startDate) return false;
      if (endDate && dateKey > endDate) return false;
      return true;
    };
    return leads.filter((l) => {
      const meta = metaByLeadId[l.leadId];
      const isClosedStatus = normalizeStage(l.status) === 'Closed';
      const createdKey = parseDateKey(l.createdAt, branchTimeZone);
      const dueKey = parseDateKey(l.dueDate, branchTimeZone);
      const closedKey =
        parseDateKey(meta?.closedAt || l.closedAt, branchTimeZone) ||
        (l.actionedToday ? todayKey : null) ||
        dueKey ||
        createdKey;

      if (isClosedStatus) {
        if (!isPastArchiveDateFilter) {
          return closedKey === todayKey;
        }
        return inRange(closedKey);
      }

      if (!startDate && !endDate) return true;
      return inRange(createdKey) || inRange(dueKey);
    });
  }, [leads, isPastArchiveDateFilter, startDate, endDate, metaByLeadId, todayKey, branchTimeZone]);

  // Quick filter counts (computed after Date Filter so counts always match visible period)
  // Overdue & Closed By System leads are excluded from active "Perlu Follow Up" queue.
  const quickFilterCounts = useMemo(() => {
    let followUp = 0;
    let overdue = 0;
    let priority = 0;
    for (const l of dateFilteredLeads) {
      const closed = normalizeStage(l.status) === 'Closed';
      const overdueLead = isLeadOverdue(l, todayKey);
      if (!closed && !overdueLead && !l.actionedToday) followUp += 1;
      if (overdueLead) overdue += 1;
      if (isPriorityCustomer(l, masterPriorityTokens)) priority += 1;
    }
    return { all: dateFilteredLeads.length, followUp, overdue, priority };
  }, [dateFilteredLeads, todayKey, masterPriorityTokens]);

  // Client-side filtering (Date Range + Quick Filter + Search + Source)
  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dateFilteredLeads.filter((l) => {
      const closed = normalizeStage(l.status) === 'Closed';
      const overdueLead = isLeadOverdue(l, todayKey);
      if (quickFilter === 'follow-up' && (closed || overdueLead || l.actionedToday)) {
        return false;
      }
      if (quickFilter === 'overdue' && !overdueLead) {
        return false;
      }
      if (quickFilter === 'priority' && !isPriorityCustomer(l, masterPriorityTokens)) {
        return false;
      }
      if (sourceFilter !== 'ALL' && (l.source || '').trim().toLowerCase() !== sourceFilter.toLowerCase()) {
        return false;
      }
      if (q) {
        const haystack = [
          l.clientName,
          l.referenceNo,
          l.product,
          l.segment,
          l.leadsType,
          l.source,
          l.customerCategory,
          resolveBestVisitLocation(l, metaByLeadId[l.leadId]) || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [dateFilteredLeads, quickFilter, sourceFilter, searchQuery, metaByLeadId, todayKey, masterPriorityTokens]);

  // Partition into Kanban columns & apply real-time Sort By
  const columns = useMemo<Record<StageKey, Lead[]>>(() => {
    const buckets: Record<StageKey, Lead[]> = {
      Open: [],
      Pending: [],
      Closed: [],
    };
    for (const l of filteredLeads) {
      const stage: StageKey = isLeadOverdue(l, todayKey) ? 'Closed' : normalizeStage(l.status);
      buckets[stage].push(l);
    }

    const getTimestamp = (lead: Lead, isClosedStage: boolean) => {
      const meta = metaByLeadId[lead.leadId];
      const raw = isClosedStage
        ? meta?.closedAt || lead.closedAt || lead.createdAt || lead.dueDate
        : lead.createdAt || lead.dueDate;
      if (!raw) return 0;
      const ms = new Date(raw).getTime();
      return Number.isNaN(ms) ? 0 : ms;
    };

    const makeComparator = (isClosedStage: boolean) => (a: Lead, b: Lead) => {
      if (sortBy === 'date-desc') {
        const diff = getTimestamp(b, isClosedStage) - getTimestamp(a, isClosedStage);
        if (diff !== 0) return diff;
        return a.clientName.localeCompare(b.clientName, 'id');
      }
      if (sortBy === 'date-asc') {
        const diff = getTimestamp(a, isClosedStage) - getTimestamp(b, isClosedStage);
        if (diff !== 0) return diff;
        return a.clientName.localeCompare(b.clientName, 'id');
      }
      if (sortBy === 'due-asc') {
        const da = parseDateKey(a.dueDate, branchTimeZone) || '9999-12-31';
        const db = parseDateKey(b.dueDate, branchTimeZone) || '9999-12-31';
        if (da !== db) return da.localeCompare(db);
        const aScore = getLeadPriorityScore(a, todayKey, masterPriorityTokens);
        const bScore = getLeadPriorityScore(b, todayKey, masterPriorityTokens);
        if (aScore !== bScore) return aScore - bScore;
        return Number(b.amount || 0) - Number(a.amount || 0);
      }
      // Default: 'priority' (Muamalat Prioritas & Tenggat)
      if (isClosedStage) {
        const diff = getTimestamp(b, true) - getTimestamp(a, true);
        if (diff !== 0) return diff;
      }
      const aScore = getLeadPriorityScore(a, todayKey, masterPriorityTokens);
      const bScore = getLeadPriorityScore(b, todayKey, masterPriorityTokens);
      if (aScore !== bScore) return aScore - bScore;
      const da = a.dueDate || '9999-12-31';
      const db = b.dueDate || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      return Number(b.amount || 0) - Number(a.amount || 0);
    };

    buckets.Open.sort(makeComparator(false));
    buckets.Pending.sort(makeComparator(false));
    buckets.Closed.sort(makeComparator(true));
    return buckets;
  }, [filteredLeads, todayKey, masterPriorityTokens, sortBy, metaByLeadId]);

  // Group Closed column by date (respecting Sort By direction for date groups)
  const closedDateGroups = useMemo(() => {
    const map = new Map<string, Lead[]>();
    for (const l of columns.Closed) {
      const meta = metaByLeadId[l.leadId];
      const dateKey =
        parseDateKey(meta?.closedAt || l.closedAt, branchTimeZone) ||
        (l.actionedToday ? todayKey : null) ||
        parseDateKey(l.dueDate, branchTimeZone) ||
        parseDateKey(l.createdAt, branchTimeZone) ||
        '0000-00-00';
      const list = map.get(dateKey) || [];
      list.push(l);
      map.set(dateKey, list);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => (sortBy === 'date-asc' ? a.localeCompare(b) : b.localeCompare(a)))
      .map(([dateKey, items]) => ({
        dateKey,
        label: formatClosedGroupLabel(dateKey, todayKey, yesterdayKey),
        items,
      }));
  }, [columns.Closed, metaByLeadId, todayKey, yesterdayKey, sortBy]);

  // Summary counts for toolbar & mobile dynamic header subtitle
  const summaryStats = useMemo(() => {
    let overdueCount = 0;
    let totalAmount = 0;
    for (const l of filteredLeads) {
      totalAmount += Number(l.amount || 0);
      if (isLeadOverdue(l, todayKey)) overdueCount += 1;
    }
    return { total: filteredLeads.length, overdueCount, totalAmount };
  }, [filteredLeads, todayKey]);

  useEffect(() => {
    onSummaryChange?.(summaryStats.total, summaryStats.totalAmount);
  }, [summaryStats.total, summaryStats.totalAmount, onSummaryChange]);

  // On Mobile, when Overdue quick filter is active and current tab is empty, auto-switch to the stage that has Overdue leads (including Closed By System)
  useEffect(() => {
    if (quickFilter !== 'overdue') return;
    if (columns[mobileStage].length > 0) return;
    const firstWithItems = orderedStages.find((st) => columns[st].length > 0);
    if (firstWithItems) {
      setMobileStage(firstWithItems);
    }
  }, [quickFilter, columns, mobileStage, orderedStages]);

  const advancedFilterCount = useMemo(() => {
    let n = 0;
    if (sortBy !== 'priority') n += 1;
    if (statusFilter !== 'ALL') n += 1;
    if (sourceFilter !== 'ALL') n += 1;
    if (groupBy !== 'none') n += 1;
    if (columnOrder !== 'open-first') n += 1;
    return n;
  }, [sortBy, statusFilter, sourceFilter, groupBy, columnOrder]);

  const hasActiveFilters =
    quickFilter !== 'all' ||
    advancedFilterCount > 0 ||
    datePreset !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    searchQuery.trim().length > 0;

  function handleSelectQuickFilter(next: MyLeadsQuickFilter) {
    setQuickFilter(next);
    onQuickFilterChange?.(next);
    if (next === 'follow-up' && mobileStage === 'Closed') {
      setMobileStage('Open');
    }
  }

  useEffect(() => {
    setCollapsedGroups({});
  }, [groupBy, mode, downlineNik]);

  function toggleGroupCollapse(groupKey: string) {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  }

  function handleResetFilters() {
    setQuickFilter('all');
    onQuickFilterChange?.('all');
    setStatusFilter('ALL');
    setSourceFilter('ALL');
    setGroupBy('none');
    setCollapsedGroups({});
    setColumnOrder('open-first');
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setSortBy('priority');
    setSearchQuery('');
    setFilterPanelOpen(false);
    load('ALL');
  }

  function renderLeadCard(lead: Lead, stage: StageKey) {
    const isClosed = stage === 'Closed';
    const meta = metaByLeadId[lead.leadId];
    const isSystemClosed = isClosed && isClosedBySystemLead(lead, meta?.closedResult);
    const isOverdue = isLeadOverdue(lead, todayKey);
    const isPriority = isPriorityCustomer(lead, masterPriorityTokens);
    const overdueDays = !isClosed && isOverdue ? getOverdueDays(lead.dueDate, branchTimeZone) : 0;
    const cleanLocation = resolveBestVisitLocation(lead, meta);
    const photoCount = meta?.photoCount ?? 0;
    const commentCount = meta?.commentCount ?? 0;
    const closedOutcome = isClosed ? classifyClosedOutcome(lead, meta?.closedResult) : null;
    const displayDate = isClosed
      ? meta?.closedAt || lead.closedAt || lead.dueDate || lead.createdAt
      : lead.dueDate || lead.createdAt;

    let statusBadgeEl: React.ReactNode;
    if (isSystemClosed) {
      statusBadgeEl = (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[10.5px] font-semibold text-[#DC2626] shrink-0 whitespace-nowrap">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>Closed By System</span>
        </span>
      );
    } else if (isOverdue) {
      statusBadgeEl = (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[10.5px] font-semibold text-[#DC2626] shrink-0 whitespace-nowrap tabular-nums">
          <span>{overdueDays > 0 ? `Overdue ${overdueDays} hr` : 'Overdue'}</span>
        </span>
      );
    } else if (isClosed && closedOutcome) {
      if (closedOutcome.type === 'won') {
        statusBadgeEl = (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[10.5px] font-semibold text-[#047857] shrink-0 whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>{closedOutcome.label}</span>
          </span>
        );
      } else if (closedOutcome.type === 'lost') {
        statusBadgeEl = (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[10.5px] font-semibold text-[#B91C1C] shrink-0 whitespace-nowrap">
            <XCircle className="w-3 h-3 shrink-0" />
            <span>{closedOutcome.label}</span>
          </span>
        );
      } else {
        statusBadgeEl = (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3F4F6] border border-[#E5E7EB] text-[10.5px] font-semibold text-[#4B5563] shrink-0 whitespace-nowrap">
            <Ban className="w-3 h-3 shrink-0" />
            <span>{closedOutcome.label}</span>
          </span>
        );
      }
    } else if (lead.actionedToday) {
      statusBadgeEl = (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[10.5px] font-semibold text-[#047857] shrink-0 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
          <span>Actioned</span>
        </span>
      );
    } else {
      statusBadgeEl = (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF9F0] border border-[#EAD7A7] text-[10.5px] font-semibold text-[#9A6B1E] shrink-0 whitespace-nowrap">
          <span>Belum Action</span>
        </span>
      );
    }

    return (
      <div
        key={lead.leadId}
        className={`group w-full text-left bg-white border rounded-[10px] p-3.5 transition-all shadow-[0_1px_2px_rgba(17,24,39,0.03)] ${
          isOverdue || isSystemClosed
            ? 'border-[#FECACA] border-l-[3px] border-l-[#DC2626] hover:border-[#DC2626]/70'
            : `${STAGE_META[stage].cardClass} hover:shadow-[0_2px_6px_rgba(17,24,39,0.06)]`
        }`}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpenLead(lead.leadId)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenLead(lead.leadId);
            }
          }}
          className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2C91]/25 rounded-md"
        >
        {/* Row 1: Client Name bold + Status badge on right */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold text-[#111827] group-hover:text-[#5B2C91] transition-colors leading-snug break-words">
              {lead.clientName}
            </div>
            {isPriority && (
              <div className="mt-1">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FEF9EC] border border-[#E5C97B] text-[10px] font-semibold text-[#8A5A12]">
                  <Crown className="w-2.5 h-2.5 text-[#C59B48] shrink-0" />
                  <span>Muamalat Prioritas</span>
                </span>
              </div>
            )}
          </div>
          {statusBadgeEl}
        </div>

        {/* Row 2: Segment · Product + clean visit location if available */}
        <div className="mt-2 space-y-1.5 min-w-0">
          <div className="text-[12px] text-[#4B5563] truncate">
            {lead.segment ? (
              <>
                <span className="text-[#6B7280]">{lead.segment}</span>
                <span className="mx-1.5 text-[#D1D5DB]">·</span>
              </>
            ) : null}
            <span className="font-medium text-[#5B2C91]">{lead.product}</span>
          </div>

          {cleanLocation && (
            <div
              title={cleanLocation}
              className="flex items-start gap-1.5 text-[11.5px] leading-snug text-[#4B5563] min-w-0"
            >
              <MapPin className="w-3.5 h-3.5 text-[#5B2C91] shrink-0 mt-0.5" />
              <span className="line-clamp-2 break-words">{cleanLocation}</span>
            </div>
          )}
        </div>

        {/* Row 3: Date + Reference No / Meta icons | Nominal */}
        <div className="mt-3 pt-2.5 border-t border-[#F3F4F6] flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
          <div className="flex items-center gap-2 text-[#6B7280] min-w-0 truncate">
            {displayDate && (
              <span
                className={`inline-flex items-center gap-1 shrink-0 ${
                  isOverdue ? 'text-[#DC2626] font-semibold' : ''
                }`}
              >
                <Calendar className="w-3 h-3 shrink-0" />
                <span>{formatDateID(displayDate)}</span>
              </span>
            )}
            <span className="text-[#D1D5DB]">·</span>
            <span className="truncate">{lead.referenceNo}</span>
            {photoCount > 0 && (
              <span title={`${photoCount} foto`} className="inline-flex items-center gap-0.5 text-[#5B2C91] shrink-0">
                <ImageIcon className="w-3 h-3" />
                <span>{photoCount}</span>
              </span>
            )}
            {commentCount > 0 && (
              <span title={`${commentCount} komentar`} className="inline-flex items-center gap-0.5 text-[#9A6B1E] shrink-0">
                <MessageSquare className="w-3 h-3" />
                <span>{commentCount}</span>
              </span>
            )}
          </div>

          <span className="text-[13px] font-bold text-[#111827] whitespace-nowrap shrink-0">
            {formatIDR(lead.amount)}
          </span>
        </div>
        </div>

        {/* Supervisor Quick Action: Oper Lead (RM NEVER sees this) */}
        {canQuickReassign && (
          <div className="mt-2.5 pt-2.5 border-t border-[#F3F4F6] flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openReassignModal(lead);
              }}
              className="w-full sm:w-auto min-h-[44px] lg:min-h-0 lg:h-[32px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12.5px] lg:text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Pindahkan Lead</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  function renderColumnBody(stage: StageKey, isMobileView = false) {
    const items = columns[stage];
    const meta = STAGE_META[stage];

    if (items.length === 0) {
      if (isMobileView) {
        return (
          <div className="bg-white border border-[#E5E7EB] rounded-xl py-10 px-5 text-center text-[13px] text-[#6B7280]">
            {mode === 'downline'
              ? `${staff?.name || 'RM ini'} belum punya lead.`
              : 'Belum ada lead. Tambahkan lead pertamamu.'}
          </div>
        );
      }
      return (
        <div className="py-12 px-4 text-center space-y-2">
          <div className="text-[13px] text-[#6B7280]">
            {stage === 'Closed'
              ? isPastArchiveDateFilter
                ? 'Belum ada lead Closed pada rentang ini'
                : 'Belum ada lead Closed hari ini'
              : 'Belum ada lead'}
          </div>
          {stage === 'Open' && mode === 'my' && (
            <button
              type="button"
              onClick={onNewLead}
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#5B2C91] hover:text-[#4A1E7A] hover:underline transition-colors"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Tambah lead</span>
            </button>
          )}
        </div>
      );
    }

    // Sub-grouping across ALL columns (Open, Pending, Closed) when user selects Group By (e.g. Jenis Leads / Leads Type)
    if (groupBy !== 'none') {
      const subMap = new Map<string, Lead[]>();
      for (const l of items) {
        const key = (l[groupBy] || 'Lainnya').trim();
        const list = subMap.get(key) || [];
        list.push(l);
        subMap.set(key, list);
      }
      const sortedGroups = Array.from(subMap.entries()).sort((a, b) => {
        if (b[1].length !== a[1].length) return b[1].length - a[1].length;
        return a[0].localeCompare(b[0], 'id');
      });
      return (
        <div className="space-y-3">
          {sortedGroups.map(([subLabel, subItems]) => {
            const groupKey = `${groupBy}::${stage}::${subLabel}`;
            const isExpanded = !collapsedGroups[groupKey];
            return (
              <div key={groupKey}>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleGroupCollapse(groupKey)}
                  className={`w-full min-h-[40px] lg:min-h-0 flex items-center justify-between gap-2 px-3 py-2 lg:px-2.5 lg:py-1.5 rounded-lg border text-left transition-all cursor-pointer hover:brightness-[0.97] focus:outline-none focus:ring-2 focus:ring-[#5B2C91]/25 ${meta.groupHeaderClass}`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-[11.5px] lg:text-[11px] font-bold uppercase tracking-wide truncate">
                      {subLabel}
                    </span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums shrink-0 ${meta.groupBadgeClass}`}
                  >
                    {subItems.length} {subItems.length === 1 ? 'lead' : 'leads'}
                  </span>
                </button>
                {isExpanded && (
                  <div className="mt-2.5 space-y-2.5">
                    {subItems.map((lead) => renderLeadCard(lead, stage))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    // Closed column is grouped by date (Hari Ini, Kemarin, earlier dates) when Group By = Tahap Kanban
    if (stage === 'Closed') {
      return (
        <div className="space-y-4">
          {closedDateGroups.map((group) => (
            <div key={group.dateKey} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#065F46]/80">
                  <Calendar className="w-3 h-3 text-[#059669]" />
                  <span>{group.label}</span>
                </span>
                <span className="text-[11px] font-semibold text-[#065F46]/80 tabular-nums">{group.items.length}</span>
              </div>
              <div className="space-y-2.5">{group.items.map((lead) => renderLeadCard(lead, 'Closed'))}</div>
            </div>
          ))}
        </div>
      );
    }

    return <div className="space-y-2.5">{items.map((lead) => renderLeadCard(lead, stage))}</div>;
  }

  function renderColumnHeader(stage: StageKey, compact?: boolean) {
    const meta = STAGE_META[stage];
    const items = columns[stage];
    const headerLabel =
      stage === 'Closed' ? (isPastArchiveDateFilter ? 'Closed' : 'Closed hari ini') : meta.label;
    const stageAmount =
      stage === 'Closed'
        ? items.reduce((sum, l) => {
            const outcome = classifyClosedOutcome(l, metaByLeadId[l.leadId]?.closedResult);
            return outcome.isWon ? sum + Number(l.amount || 0) : sum;
          }, 0)
        : items.reduce((sum, l) => sum + Number(l.amount || 0), 0);

    return (
      <div
        className={`${meta.headerClass} ${
          compact ? 'px-3.5 py-2.5' : 'px-4 py-3'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
            <h2 className={`text-[13px] font-bold tracking-tight ${meta.titleClass}`}>{headerLabel}</h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${meta.counterClass}`}
            >
              {items.length}
            </span>
          </div>

          {items.length > 0 && (
            <span className={`text-[11.5px] font-semibold tabular-nums truncate ${meta.amountClass}`}>
              {formatIDR(stageAmount)}
            </span>
          )}
        </div>
        {stage === 'Closed' && isPastArchiveDateFilter && (
          <p className="text-[11px] text-[#065F46]/80 mt-1 leading-snug">
            Menampilkan arsip Closed sesuai rentang tanggal
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3.5 lg:space-y-4 min-w-0">
      {/* 1. RINGKASAN MODE PANTAU: Desktop (tanpa judul/tombol kembali duplikat — sudah di header top bar) */}
      {mode === 'downline' && (
        <div className="hidden lg:flex lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0 text-[13px] text-[#6B7280] tabular-nums">
            {staff && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[11px] font-semibold text-[#5B2C91]">
                <Shield className="w-3 h-3 shrink-0" />
                <span>{staff.salesAccount}</span>
              </span>
            )}
            {staff && isStaffOnLeave && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3F4F6] border border-[#D1D5DB] text-[11px] font-semibold text-[#4B5563]">
                <span>Cuti</span>
              </span>
            )}
            <span>
              {summaryStats.total} leads · {formatIDR(summaryStats.totalAmount)}
              {canQuickReassign && summaryStats.total > 0 ? ' · Klik Pindahkan Lead untuk oper ke RM lain' : ''}
            </span>
          </div>

          {canQuickReassign && isStaffOnLeave && staff && (
            <button
              type="button"
              disabled={activeOpenPendingCount === 0}
              title={
                activeOpenPendingCount === 0
                  ? 'Tidak ada lead aktif (Open/Pending) untuk dipindahkan'
                  : `Oper semua ${activeOpenPendingCount} lead aktif ke RM lain`
              }
              onClick={() => setBulkReassignOpen(true)}
              className="h-[38px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:bg-[#E5E7EB] disabled:text-[#6B7280] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <ArrowRightLeft className="w-4 h-4 shrink-0" />
              <span>Oper Semua Lead Aktif ({activeOpenPendingCount})</span>
            </button>
          )}
        </div>
      )}

      {/* Mobile downline bulk-reassign action ONLY when RM is on leave (no duplicate code badge or Kembali button) */}
      {mode === 'downline' && canQuickReassign && isStaffOnLeave && staff && (
        <div className="lg:hidden flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3F4F6] border border-[#D1D5DB] text-[11px] font-semibold text-[#4B5563]">
              <span>Cuti</span>
            </span>
          </div>
          <button
            type="button"
            disabled={activeOpenPendingCount === 0}
            onClick={() => setBulkReassignOpen(true)}
            className="w-full min-h-[42px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] disabled:bg-[#E5E7EB] disabled:text-[#6B7280] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <ArrowRightLeft className="w-4 h-4 shrink-0" />
            <span>Oper Semua Lead Aktif ({activeOpenPendingCount})</span>
          </button>
        </div>
      )}

      {reassignNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-[10px] px-4 py-3 flex items-start justify-between gap-3 text-[12px] text-emerald-800 font-medium">
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span className="break-words">{reassignNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setReassignNotice('')}
            aria-label="Tutup notifikasi"
            className="text-emerald-700 hover:text-emerald-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. KONTROL PENCARIAN & FILTER */}
      <div className="space-y-2.5">
        {/* MOBILE (< lg): Row 1 = Search + Filter Icon Button; Row 2 = 2 non-truncating chips (Group by & Tanggal) */}
        <div className="lg:hidden space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, CIF, no. HP"
                aria-label="Cari nama, CIF, atau nomor HP"
                className="w-full h-[44px] pl-9 pr-8 rounded-xl border border-[#E5E7EB] bg-white text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#5B2C91] focus:outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#374151]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              aria-label="Filter leads"
              aria-expanded={filterPanelOpen}
              aria-controls="myleads-filter-bottom-sheet"
              onClick={() => setFilterPanelOpen(true)}
              className={`relative w-[44px] h-[44px] rounded-xl border inline-flex items-center justify-center shrink-0 transition-colors ${
                filterPanelOpen || advancedFilterCount > 0
                  ? 'bg-[#FAF8FD] border-[#5B2C91] text-[#5B2C91]'
                  : 'bg-white border-[#E5E7EB] text-[#374151]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              {advancedFilterCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#5B2C91] text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {advancedFilterCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`relative inline-flex items-center gap-1.5 h-[36px] px-2.5 sm:px-3 rounded-full border text-[12px] sm:text-[12.5px] whitespace-nowrap cursor-pointer transition-colors ${
                groupBy !== 'none'
                  ? 'bg-[#FAF8FD] border-[#5B2C91] text-[#5B2C91] font-semibold'
                  : 'bg-white border-[#E5E7EB] text-[#374151] font-medium'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-[#5B2C91] shrink-0" />
              <span>
                {groupBy === 'none'
                  ? 'Tahap Kanban'
                  : groupBy === 'leadsType'
                  ? 'Jenis Leads'
                  : groupBy === 'segment'
                  ? 'Segment'
                  : 'Produk'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              <select
                aria-label="Group By Leads"
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as GroupByKey)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                <option value="none">Group: Tahap Kanban</option>
                <option value="leadsType">Group: Jenis Leads</option>
                <option value="segment">Group: Segment</option>
                <option value="product">Group: Produk</option>
              </select>
            </label>

            <label
              className={`relative inline-flex items-center gap-1.5 h-[36px] px-2.5 sm:px-3 rounded-full border text-[12px] sm:text-[12.5px] whitespace-nowrap cursor-pointer transition-colors ${
                datePreset !== 'all'
                  ? 'bg-[#FAF8FD] border-[#5B2C91] text-[#5B2C91] font-semibold'
                  : 'bg-white border-[#E5E7EB] text-[#374151] font-medium'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
              <span>
                {datePreset === 'all'
                  ? 'Semua tanggal'
                  : datePreset === 'today'
                  ? 'Hari ini'
                  : datePreset === '7d'
                  ? '7 hari'
                  : datePreset === '30d'
                  ? '30 hari'
                  : datePreset === 'mtd'
                  ? 'Bulan ini'
                  : 'Custom'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              <select
                aria-label="Filter rentang tanggal"
                value={datePreset}
                onChange={(e) => handleSelectDatePreset(e.target.value as DateFilterPreset)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                <option value="all">Semua tanggal</option>
                <option value="today">Hari ini</option>
                <option value="7d">7 hari</option>
                <option value="30d">30 hari</option>
                <option value="mtd">Bulan ini</option>
                <option value="custom">Custom</option>
              </select>
            </label>
          </div>
        </div>

        {/* DESKTOP (lg+): Unchanged single-row Search + Group By + Date + Filter Popover */}
        <div className="hidden lg:flex items-center gap-2">
          {/* Search Input flex-1 */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, CIF, no. HP"
              aria-label="Cari nama, CIF, atau nomor HP"
              className="w-full h-[38px] pl-9 pr-9 rounded-lg border border-[#E5E7EB] bg-white text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#5B2C91] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#374151]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Right compact controls: Group By dropdown + Date dropdown + Filter popover trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative min-w-0">
              <Layers className="w-3.5 h-3.5 text-[#5B2C91] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="myleads-groupby-bar"
                aria-label="Group By Leads"
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as GroupByKey)}
                className={`min-w-[192px] h-[38px] pl-8 pr-7 rounded-lg border text-[13px] font-medium focus:border-[#5B2C91] focus:outline-none transition-colors ${
                  groupBy !== 'none'
                    ? 'bg-[#FAF8FD] border-[#5B2C91] text-[#5B2C91]'
                    : 'bg-white border-[#E5E7EB] hover:border-[#D1D5DB] text-[#111827]'
                }`}
              >
                <option value="none">Group: Tahap Kanban</option>
                <option value="leadsType">Group: Jenis Leads</option>
                <option value="segment">Group: Segment</option>
                <option value="product">Group: Produk</option>
              </select>
            </div>

            <div className="relative min-w-0">
              <Calendar className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="myleads-date-preset"
                aria-label="Filter rentang tanggal"
                value={datePreset}
                onChange={(e) => handleSelectDatePreset(e.target.value as DateFilterPreset)}
                className="min-w-[162px] h-[38px] pl-8 pr-7 rounded-lg border border-[#E5E7EB] bg-white hover:border-[#D1D5DB] text-[13px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none transition-colors"
              >
                <option value="all">Semua tanggal</option>
                <option value="today">Hari ini</option>
                <option value="7d">7 hari</option>
                <option value="30d">30 hari</option>
                <option value="mtd">Bulan ini</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            <div className="relative" ref={filterMenuRef}>
              <button
                type="button"
                aria-expanded={filterPanelOpen}
                aria-controls="myleads-filter-popover"
                onClick={() => setFilterPanelOpen((prev) => !prev)}
                className={`h-[38px] px-3.5 rounded-lg border text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                  filterPanelOpen || advancedFilterCount > 0
                    ? 'bg-[#FAF8FD] border-[#5B2C91] text-[#5B2C91]'
                    : 'bg-white border-[#E5E7EB] text-[#374151] hover:border-[#D1D5DB]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Filter</span>
                {advancedFilterCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#5B2C91] text-white text-[10.5px] font-bold inline-flex items-center justify-center tabular-nums">
                    {advancedFilterCount}
                  </span>
                )}
              </button>

              {/* Desktop Filter & Sort Popover Panel */}
              {filterPanelOpen && (
                <div
                  id="myleads-filter-popover"
                  className="absolute top-full right-0 mt-2 w-[340px] z-40 bg-white border border-[#E5E7EB] rounded-xl shadow-[0_12px_32px_rgba(17,24,39,0.12)] p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F3F4F6]">
                    <span className="text-[13px] font-bold text-[#111827]">Filter &amp; Urutkan</span>
                    <button
                      type="button"
                      onClick={() => setFilterPanelOpen(false)}
                      aria-label="Tutup panel filter"
                      className="p-1 rounded-md text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="myleads-sort-by"
                      className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#4B5563] mb-1"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#5B2C91]" />
                      <span>Urutkan</span>
                    </label>
                    <select
                      id="myleads-sort-by"
                      aria-label="Urutkan kartu leads"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as LeadSortBy)}
                      className="w-full h-[36px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[13px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                    >
                      <option value="priority">Prioritas (Muamalat Prioritas &amp; Tenggat)</option>
                      <option value="date-desc">Tanggal Terbaru → Terlama</option>
                      <option value="date-asc">Tanggal Terlama → Terbaru</option>
                      <option value="due-asc">Tenggat Terdekat (Due Date)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="myleads-status-filter" className="block text-[11.5px] font-semibold text-[#4B5563] mb-1">
                        Status
                      </label>
                      <select
                        id="myleads-status-filter"
                        value={statusFilter}
                        onChange={(e) => {
                          const next = e.target.value;
                          setStatusFilter(next);
                          if (next === 'Open' || next === 'Pending' || next === 'Closed') {
                            setMobileStage(next);
                          }
                          load(next);
                        }}
                        className="w-full h-[36px] px-2 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                      >
                        <option value="ALL">Semua Status</option>
                        <option value="ACTIVE">Active (Open &amp; Pending)</option>
                        <option value="Open">Open</option>
                        <option value="Pending">Pending</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="myleads-source-filter" className="block text-[11.5px] font-semibold text-[#4B5563] mb-1">
                        Source
                      </label>
                      <select
                        id="myleads-source-filter"
                        value={sourceFilter}
                        onChange={(e) => setSourceFilter(e.target.value)}
                        className="w-full h-[36px] px-2 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                      >
                        <option value="ALL">Semua Source</option>
                        {knownSources.map((src) => (
                          <option key={src} value={src}>
                            {src}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="myleads-groupby-filter" className="block text-[11.5px] font-semibold text-[#4B5563] mb-1">
                        Group By
                      </label>
                      <select
                        id="myleads-groupby-filter"
                        value={groupBy}
                        onChange={(e) => setGroupBy(e.target.value as GroupByKey)}
                        className="w-full h-[36px] px-2 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                      >
                        <option value="none">Tahap Kanban</option>
                        <option value="leadsType">Jenis Leads (Leads Type)</option>
                        <option value="segment">Segment</option>
                        <option value="product">Produk</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="myleads-col-order" className="block text-[11.5px] font-semibold text-[#4B5563] mb-1">
                        Urutan Kolom
                      </label>
                      <select
                        id="myleads-col-order"
                        value={columnOrder}
                        onChange={(e) => {
                          const next = e.target.value as ColumnOrderMode;
                          setColumnOrder(next);
                          if (mobileStage !== 'Closed') {
                            setMobileStage(next === 'open-first' ? 'Open' : 'Pending');
                          }
                        }}
                        className="w-full h-[36px] px-2 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                      >
                        <option value="open-first">Open · Pending · Closed</option>
                        <option value="pending-first">Pending · Open · Closed</option>
                      </select>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#F3F4F6] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!hasActiveFilters}
                      onClick={handleResetFilters}
                      className="h-[34px] px-3 rounded-lg text-[12.5px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterPanelOpen(false)}
                      className="h-[34px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12.5px] font-semibold transition-colors"
                    >
                      Terapkan
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Custom Date Range Strip (HANYA muncul saat Custom dipilih) */}
        {datePreset === 'custom' && (
          <div className="bg-white border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                <label htmlFor="myleads-date-from" className="text-[11.5px] font-semibold text-[#6B7280] shrink-0">
                  Dari
                </label>
                <input
                  id="myleads-date-from"
                  type="date"
                  aria-label="Filter tanggal mulai"
                  value={startDate}
                  onChange={(e) => handleChangeStartDate(e.target.value)}
                  className="w-full sm:w-[146px] min-h-[40px] lg:min-h-0 lg:h-[34px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                <label htmlFor="myleads-date-to" className="text-[11.5px] font-semibold text-[#6B7280] shrink-0">
                  Sampai
                </label>
                <input
                  id="myleads-date-to"
                  type="date"
                  aria-label="Filter tanggal selesai"
                  value={endDate}
                  onChange={(e) => handleChangeEndDate(e.target.value)}
                  className="w-full sm:w-[146px] min-h-[40px] lg:min-h-0 lg:h-[34px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSelectDatePreset('all')}
              className="self-start sm:self-auto text-[12px] font-semibold text-[#5B2C91] hover:underline"
            >
              Reset tanggal
            </button>
          </div>
        )}
      </div>

      {/* 3. 1 BARIS TAB UNDERLINE TENANG: Semua | Perlu follow up | Overdue (merah) | Prioritas (Mobile: 1 horizontal scrollable line) */}
      <div className="border-b border-[#E5E7EB] flex items-center justify-between gap-3 min-w-0">
        <div
          role="tablist"
          aria-label="Filter cepat leads"
          className="flex flex-nowrap lg:flex-wrap items-center gap-x-3 sm:gap-x-5 lg:gap-x-6 overflow-x-auto lg:overflow-visible whitespace-nowrap -mb-px [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 flex-1"
        >
          {(
            [
              { key: 'all', label: 'Semua', count: quickFilterCounts.all, isDanger: false },
              { key: 'follow-up', label: 'Perlu follow up', count: quickFilterCounts.followUp, isDanger: false },
              { key: 'overdue', label: 'Overdue', count: quickFilterCounts.overdue, isDanger: true },
              { key: 'priority', label: 'Prioritas', count: quickFilterCounts.priority, isDanger: false },
            ] as const
          ).map((tab) => {
            const active = quickFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectQuickFilter(tab.key)}
                className={`min-h-[42px] lg:min-h-0 lg:py-2.5 px-0.5 border-b-2 text-[12.5px] sm:text-[13px] inline-flex items-center gap-1 sm:gap-1.5 shrink-0 transition-colors tabular-nums whitespace-nowrap ${
                  active
                    ? tab.isDanger
                      ? 'border-[#DC2626] text-[#DC2626] font-semibold'
                      : 'border-[#5B2C91] text-[#111827] font-semibold'
                    : tab.isDanger
                    ? 'border-transparent text-[#DC2626] hover:border-[#FECACA] font-medium'
                    : 'border-transparent text-[#6B7280] hover:text-[#111827] font-medium'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[12px] font-semibold ${
                    tab.isDanger
                      ? 'text-[#DC2626]'
                      : active
                      ? 'text-[#5B2C91]'
                      : 'text-[#9CA3AF]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="hidden lg:inline-flex items-center gap-1 text-[12px] font-medium text-[#6B7280] hover:text-[#DC2626] pb-1.5 shrink-0 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* 4. PAPAN KANBAN 3 KOLOM BERSIH (Open | Pending | Closed) */}
      {loading ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-[13px] text-[#6B7280]">
          Memuat papan Kanban leads...
        </div>
      ) : (
        <>
          {/* DESKTOP (lg+): 3-Column Tinted Horizontal Kanban Board */}
          <div className="hidden lg:grid lg:grid-cols-3 gap-3.5 items-stretch">
            {orderedStages.map((stage) => {
              const meta = STAGE_META[stage];
              return (
                <section
                  key={stage}
                  className={`min-w-0 flex flex-col border rounded-xl overflow-hidden ${meta.columnClass}`}
                >
                  {renderColumnHeader(stage)}
                  <div className="p-3.5 flex-1">{renderColumnBody(stage)}</div>
                </section>
              );
            })}
          </div>

          {/* MOBILE (< lg, 360px/412px): Segmented Control + Clean Card List (no repeated stage header) */}
          <div className="lg:hidden space-y-3 pb-20">
            <div
              role="tablist"
              aria-label="Tahap leads"
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]"
            >
              {orderedStages.map((stage) => {
                const isActive = mobileStage === stage;
                const meta = STAGE_META[stage];
                const count = columns[stage].length;
                return (
                  <button
                    key={stage}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setMobileStage(stage)}
                    className={`min-h-[40px] px-1.5 rounded-lg flex items-center justify-center gap-1 text-[12.5px] transition-all ${
                      isActive
                        ? 'bg-white text-[#111827] font-bold shadow-sm'
                        : 'text-[#6B7280] font-medium hover:text-[#111827]'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
                    <span className="truncate">{meta.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums shrink-0 ${
                        isActive ? meta.counterClass : 'bg-black/[0.06] text-[#4B5563]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div>{renderColumnBody(mobileStage, true)}</div>
          </div>
        </>
      )}

      {/* Mobile Floating Action Button (FAB) Lead baru */}
      {mode === 'my' && (
        <button
          type="button"
          onClick={onNewLead}
          className="lg:hidden fixed right-4 bottom-[76px] z-20 h-[48px] px-4 rounded-full bg-[#5B2C91] hover:bg-[#4A1E7A] active:scale-[0.98] text-white text-[13.5px] font-semibold shadow-[0_6px_20px_rgba(91,44,145,0.35)] inline-flex items-center gap-1.5 transition-all"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Lead baru</span>
        </button>
      )}

      {/* Mobile Filter Bottom Sheet (< lg) */}
      {filterPanelOpen && (
        <div
          id="myleads-filter-bottom-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Filter dan Urutkan Leads"
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
        >
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setFilterPanelOpen(false)}
          />
          <div className="relative z-10 bg-white rounded-t-2xl shadow-2xl max-h-[85dvh] flex flex-col overflow-hidden">
            <div className="flex justify-center pt-2.5 pb-1 shrink-0">
              <span className="w-10 h-1 rounded-full bg-[#D1D5DB]" />
            </div>
            <div className="px-4 py-2.5 border-b border-[#F3F4F6] flex items-center justify-between gap-2 shrink-0">
              <span className="text-[14px] font-bold text-[#111827]">Filter &amp; Urutkan</span>
              <button
                type="button"
                onClick={() => setFilterPanelOpen(false)}
                aria-label="Tutup filter"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 overflow-y-auto">
              <div>
                <label
                  htmlFor="myleads-sort-by-mobile"
                  className="flex items-center gap-1.5 text-[12px] font-semibold text-[#4B5563] mb-1.5"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#5B2C91]" />
                  <span>Urutkan</span>
                </label>
                <select
                  id="myleads-sort-by-mobile"
                  aria-label="Urutkan kartu leads"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as LeadSortBy)}
                  className="w-full h-[42px] px-3 rounded-lg border border-[#D1D5DB] bg-white text-[13px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                >
                  <option value="priority">Prioritas (Muamalat Prioritas &amp; Tenggat)</option>
                  <option value="date-desc">Tanggal Terbaru → Terlama</option>
                  <option value="date-asc">Tanggal Terlama → Terbaru</option>
                  <option value="due-asc">Tenggat Terdekat (Due Date)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="myleads-status-filter-mobile" className="block text-[12px] font-semibold text-[#4B5563] mb-1.5">
                    Status
                  </label>
                  <select
                    id="myleads-status-filter-mobile"
                    value={statusFilter}
                    onChange={(e) => {
                      const next = e.target.value;
                      setStatusFilter(next);
                      if (next === 'Open' || next === 'Pending' || next === 'Closed') {
                        setMobileStage(next);
                      }
                      load(next);
                    }}
                    className="w-full h-[42px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                  >
                    <option value="ALL">Semua Status</option>
                    <option value="ACTIVE">Active (Open &amp; Pending)</option>
                    <option value="Open">Open</option>
                    <option value="Pending">Pending</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="myleads-source-filter-mobile" className="block text-[12px] font-semibold text-[#4B5563] mb-1.5">
                    Source
                  </label>
                  <select
                    id="myleads-source-filter-mobile"
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className="w-full h-[42px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                  >
                    <option value="ALL">Semua Source</option>
                    {knownSources.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="myleads-groupby-filter-mobile" className="block text-[12px] font-semibold text-[#4B5563] mb-1.5">
                    Group By
                  </label>
                  <select
                    id="myleads-groupby-filter-mobile"
                    value={groupBy}
                    onChange={(e) => setGroupBy(e.target.value as GroupByKey)}
                    className="w-full h-[42px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                  >
                    <option value="none">Tahap Kanban</option>
                    <option value="leadsType">Jenis Leads (Leads Type)</option>
                    <option value="segment">Segment</option>
                    <option value="product">Produk</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="myleads-col-order-mobile" className="block text-[12px] font-semibold text-[#4B5563] mb-1.5">
                    Urutan Kolom
                  </label>
                  <select
                    id="myleads-col-order-mobile"
                    value={columnOrder}
                    onChange={(e) => {
                      const next = e.target.value as ColumnOrderMode;
                      setColumnOrder(next);
                      if (mobileStage !== 'Closed') {
                        setMobileStage(next === 'open-first' ? 'Open' : 'Pending');
                      }
                    }}
                    className="w-full h-[42px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[12.5px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                  >
                    <option value="open-first">Open · Pending · Closed</option>
                    <option value="pending-first">Pending · Open · Closed</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-[#F3F4F6] bg-[#FAFAFC] grid grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                disabled={!hasActiveFilters}
                onClick={handleResetFilters}
                className="min-h-[44px] px-3 rounded-lg border border-[#FECACA] bg-white text-[13px] font-semibold text-[#DC2626] disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterPanelOpen(false)}
                className="min-h-[44px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold"
              >
                Terapkan
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Quick Reassign Lead Modal (Supervisor/BM only) */}
      {canQuickReassign && reassignTargetLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={closeReassignModal}
        >
          <form
            onSubmit={handleQuickReassign}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-xl"
          >
            <div className="h-[52px] px-5 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ArrowRightLeft className="w-4 h-4 text-[#5B2C91] shrink-0" />
                <span className="text-[13px] font-bold text-[#111827] truncate">Pindahkan Lead ke RM Lain</span>
              </div>
              <button
                type="button"
                onClick={closeReassignModal}
                aria-label="Tutup modal"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-1 text-[12px]">
                <div className="font-bold text-[#111827] text-[13.5px] break-words">
                  {reassignTargetLead.clientName}
                </div>
                <div className="text-[#6B7280]">
                  Ref {reassignTargetLead.referenceNo} · {reassignTargetLead.product} ·{' '}
                  <span className="font-semibold text-[#111827]">{formatIDR(reassignTargetLead.amount)}</span>
                </div>
                <div className="pt-1 text-[#374151]">
                  Pemilik Saat Ini:{' '}
                  <strong className="text-[#5B2C91]">
                    {reassignTargetLead.ownerName || staff?.name} ({reassignTargetLead.ownerNik || staff?.salesAccount})
                  </strong>
                </div>
              </div>

              {reassignError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[12px] font-medium text-red-700">
                  {reassignError}
                </div>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1">RM Tujuan *</label>
                {(() => {
                  const modalRms = rmOptions.filter((rm) => rm.userId !== reassignTargetLead.ownerUserId);
                  return (
                    <select
                      value={reassignRmId}
                      onChange={(e) => setReassignRmId(e.target.value)}
                      disabled={loadingRms || reassignSubmitting || modalRms.length === 0}
                      required
                      className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white disabled:bg-[#F9FAFB] disabled:text-[#6B7280] text-[13px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                    >
                      <option value="">
                        {loadingRms
                          ? 'Memuat daftar RM...'
                          : modalRms.length === 0
                          ? 'Tidak ada akun RM tujuan lainnya'
                          : '-- Pilih akun RM tujuan --'}
                      </option>
                      {modalRms.map((rm) => (
                        <option key={rm.userId} value={rm.userId}>
                          {rm.name} ({rm.salesAccount}){rm.unitName ? ` — ${rm.unitName}` : ''}
                        </option>
                      ))}
                    </select>
                  );
                })()}
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1">
                  Alasan Pemindahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  disabled={reassignSubmitting}
                  maxLength={500}
                  placeholder="Contoh: Penyesuaian beban kerja atau mutasi portofolio cabang..."
                  className="w-full p-2.5 rounded-lg border border-[#D1D5DB] disabled:bg-[#F9FAFB] text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#5B2C91] focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#FAFAFC] border-t border-[#F3F4F6] flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={closeReassignModal}
                disabled={reassignSubmitting}
                className="min-h-[42px] sm:min-h-0 sm:h-[38px] px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-[13px] font-semibold text-white transition-colors disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={reassignSubmitting || !reassignRmId}
                className="min-h-[42px] sm:min-h-0 sm:h-[38px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
              >
                <ArrowRightLeft className="w-4 h-4 shrink-0" />
                <span>{reassignSubmitting ? 'Memindahkan...' : 'Pindahkan Lead'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Bulk Reassign Modal (Supervisor/BM/HQ when RM is on leave) */}
      {canQuickReassign && isStaffOnLeave && staff && bulkReassignOpen && (
        <BulkReassignModal
          sourceRm={{
            userId: staff.userId,
            name: staff.name,
            salesAccount: staff.salesAccount,
            unitId: staff.unitId,
            unitName: staff.unitName,
            activeCount: activeOpenPendingCount,
          }}
          onClose={() => setBulkReassignOpen(false)}
          onSuccess={async (message) => {
            setBulkReassignOpen(false);
            setReassignNotice(message);
            await load();
          }}
        />
      )}
    </div>
  );
}
