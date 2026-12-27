import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  MapPin,
  Shield,
  ArrowLeft,
  ArrowRightLeft,
  Calendar,
  Clock,
  AlertCircle,
  Image as ImageIcon,
  MessageSquare,
  ArrowLeftRight,
  Columns3,
  LayoutList,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Ban,
  X,
  Crown,
} from 'lucide-react';
import { api, AssignableRm, Lead, MasterData, User, reportApiError, formatDateID, formatIDR } from '../api';
import {
  getLeadPriorityScore,
  getMasterPriorityTokens,
  isLeadOverdue,
  isPriorityCustomer,
  MyLeadsQuickFilter,
} from '../utils/leadPriority';
import { classifyClosedOutcome, isClosedBySystemLead } from '../utils/leadOutcome';

type StageKey = 'Open' | 'Pending' | 'Closed';
type ColumnOrderMode = 'open-first' | 'pending-first';
type GroupByKey = 'none' | 'leadsType' | 'segment' | 'product';
type MobileViewMode = 'tabs' | 'swipe';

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
  onNewLead: () => void;
  onOpenLead: (leadId: string) => void;
  onBackToTeam?: () => void;
  onStaffLoaded?: (staff: User) => void;
}

const RAW_COORD_REGEX = /\(?\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\s*\)?/g;
const NAME_PREFIXES = new Set([
  'DR',
  'DR.',
  'H',
  'H.',
  'HJ',
  'HJ.',
  'PT',
  'PT.',
  'CV',
  'CV.',
  'BPK',
  'BPK.',
  'IBU',
  'UST',
  'UST.',
]);

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateKey(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return toLocalDateKey(d);
}

function getOverdueDays(dueDate?: string | null): number {
  const key = parseDateKey(dueDate);
  if (!key) return 0;
  const due = new Date(`${key}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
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

function getInitials(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return 'LD';
  const parts = trimmed.split(/\s+/).filter(Boolean);
  const meaningful = parts.filter((p) => !NAME_PREFIXES.has(p.toUpperCase()));
  const source = meaningful.length > 0 ? meaningful : parts;
  if (source.length === 1) {
    return source[0].replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'LD';
  }
  const first = source[0].replace(/[^A-Za-z0-9]/g, '')[0] || '';
  const second = source[1].replace(/[^A-Za-z0-9]/g, '')[0] || '';
  return (first + second).toUpperCase() || 'LD';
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
    counterClass: string;
    initialBadgeClass: string;
    activeTabClass: string;
    inactiveTabClass: string;
    emptyText: string;
  }
> = {
  Open: {
    label: 'Open',
    subtitle: 'Prospek baru & belum follow up',
    dotClass: 'bg-[#5B2C91]',
    counterClass: 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91]',
    initialBadgeClass: 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91]',
    activeTabClass: 'bg-[#5B2C91] border-[#5B2C91] text-white',
    inactiveTabClass: 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]',
    emptyText: 'Belum ada lead pada tahap Open.',
  },
  Pending: {
    label: 'Pending',
    subtitle: 'Dalam proses tindak lanjut',
    dotClass: 'bg-[#C59B48]',
    counterClass: 'bg-[#FDF9F0] border-[#EAD7A7] text-[#9A6B1E]',
    initialBadgeClass: 'bg-[#FDF9F0] border-[#EAD7A7] text-[#9A6B1E]',
    activeTabClass: 'bg-[#5B2C91] border-[#5B2C91] text-white',
    inactiveTabClass: 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]',
    emptyText: 'Belum ada lead pada tahap Pending.',
  },
  Closed: {
    label: 'Closed',
    subtitle: 'Dikelompokkan berdasarkan tanggal',
    dotClass: 'bg-emerald-600',
    counterClass: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]',
    initialBadgeClass: 'bg-[#F3F4F6] border-[#E5E7EB] text-[#4B5563]',
    activeTabClass: 'bg-[#5B2C91] border-[#5B2C91] text-white',
    inactiveTabClass: 'bg-[#FAF8FD] border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]',
    emptyText: 'Belum ada lead yang ditutup.',
  },
};

export function MyLeadsPage({
  mode,
  user,
  downlineNik,
  initialQuickFilter = 'all',
  onQuickFilterChange,
  onNewLead,
  onOpenLead,
  onBackToTeam,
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
  const [quickFilter, setQuickFilter] = useState<MyLeadsQuickFilter>(initialQuickFilter);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [groupBy, setGroupBy] = useState<GroupByKey>('none');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [columnOrder, setColumnOrder] = useState<ColumnOrderMode>('open-first');
  const [mobileStage, setMobileStage] = useState<StageKey>('Open');
  const [mobileView, setMobileView] = useState<MobileViewMode>('tabs');
  const [loading, setLoading] = useState<boolean>(true);
  const [metaByLeadId, setMetaByLeadId] = useState<Record<string, LeadEnrichment>>({});
  const [knownSources, setKnownSources] = useState<string[]>([]);

  const swipeContainerRef = useRef<HTMLDivElement | null>(null);

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const yesterdayKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toLocalDateKey(d);
  }, []);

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

  // Quick filter counts (computed before quickFilter so RM always sees full queue counts)
  const quickFilterCounts = useMemo(() => {
    let followUp = 0;
    let overdue = 0;
    let priority = 0;
    for (const l of leads) {
      const closed = normalizeStage(l.status) === 'Closed';
      if (!closed && !l.actionedToday) followUp += 1;
      if (isLeadOverdue(l, todayKey)) overdue += 1;
      if (isPriorityCustomer(l, masterPriorityTokens)) priority += 1;
    }
    return { all: leads.length, followUp, overdue, priority };
  }, [leads, todayKey, masterPriorityTokens]);

  // Client-side filtering (Quick Filter + Search + Source)
  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      const closed = normalizeStage(l.status) === 'Closed';
      if (quickFilter === 'follow-up' && (closed || l.actionedToday)) {
        return false;
      }
      if (quickFilter === 'overdue' && !isLeadOverdue(l, todayKey)) {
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
  }, [leads, quickFilter, sourceFilter, searchQuery, metaByLeadId, todayKey, masterPriorityTokens]);

  // Partition into Kanban columns
  const columns = useMemo<Record<StageKey, Lead[]>>(() => {
    const buckets: Record<StageKey, Lead[]> = {
      Open: [],
      Pending: [],
      Closed: [],
    };
    for (const l of filteredLeads) {
      buckets[normalizeStage(l.status)].push(l);
    }

    // Sort Open & Pending: Muamalat Prioritas + Overdue at top, then Overdue, then Prioritas + Pending Today, etc.
    const sortActive = (a: Lead, b: Lead) => {
      const aScore = getLeadPriorityScore(a, todayKey, masterPriorityTokens);
      const bScore = getLeadPriorityScore(b, todayKey, masterPriorityTokens);
      if (aScore !== bScore) return aScore - bScore;
      const da = a.dueDate || '9999-12-31';
      const db = b.dueDate || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      return Number(b.amount || 0) - Number(a.amount || 0);
    };

    buckets.Open.sort(sortActive);
    buckets.Pending.sort(sortActive);
    return buckets;
  }, [filteredLeads, todayKey, masterPriorityTokens]);

  // Group Closed column by date (Hari Ini, Kemarin, earlier dates newest-first)
  const closedDateGroups = useMemo(() => {
    const map = new Map<string, Lead[]>();
    for (const l of columns.Closed) {
      const meta = metaByLeadId[l.leadId];
      const dateKey =
        parseDateKey(meta?.closedAt) ||
        (l.actionedToday ? todayKey : null) ||
        parseDateKey(l.dueDate) ||
        parseDateKey(l.createdAt) ||
        '0000-00-00';
      const list = map.get(dateKey) || [];
      list.push(l);
      map.set(dateKey, list);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateKey, items]) => ({
        dateKey,
        label: formatClosedGroupLabel(dateKey, todayKey, yesterdayKey),
        items,
      }));
  }, [columns.Closed, metaByLeadId, todayKey, yesterdayKey]);

  // Summary counts for toolbar
  const summaryStats = useMemo(() => {
    let overdueCount = 0;
    let totalAmount = 0;
    for (const l of filteredLeads) {
      totalAmount += Number(l.amount || 0);
      if (isLeadOverdue(l, todayKey)) overdueCount += 1;
    }
    return { total: filteredLeads.length, overdueCount, totalAmount };
  }, [filteredLeads, todayKey]);

  // On Mobile, when Overdue quick filter is active and current tab is empty, auto-switch to the stage that has Overdue leads (including Closed By System)
  useEffect(() => {
    if (quickFilter !== 'overdue') return;
    if (columns[mobileStage].length > 0) return;
    const firstWithItems = orderedStages.find((st) => columns[st].length > 0);
    if (firstWithItems) {
      setMobileStage(firstWithItems);
    }
  }, [quickFilter, columns, mobileStage, orderedStages]);

  const hasActiveFilters =
    quickFilter !== 'all' ||
    statusFilter !== 'ALL' ||
    sourceFilter !== 'ALL' ||
    groupBy !== 'none' ||
    searchQuery.trim().length > 0;

  function handleSelectQuickFilter(next: MyLeadsQuickFilter) {
    setQuickFilter(next);
    onQuickFilterChange?.(next);
    if (next === 'follow-up' && mobileStage === 'Closed') {
      setMobileStage('Open');
    }
  }

  function handleResetFilters() {
    setQuickFilter('all');
    onQuickFilterChange?.('all');
    setStatusFilter('ALL');
    setSourceFilter('ALL');
    setGroupBy('none');
    setSearchQuery('');
    load('ALL');
  }

  function handleToggleOrder() {
    const next: ColumnOrderMode = columnOrder === 'open-first' ? 'pending-first' : 'open-first';
    setColumnOrder(next);
    if (mobileStage !== 'Closed') {
      setMobileStage(next === 'open-first' ? 'Open' : 'Pending');
    }
  }

  function scrollToSwipeStage(stage: StageKey) {
    setMobileStage(stage);
    const el = swipeContainerRef.current;
    if (!el) return;
    const idx = orderedStages.indexOf(stage);
    const colEl = el.children[idx] as HTMLElement | undefined;
    if (colEl) {
      colEl.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    }
  }

  function handleSwipeScroll() {
    const el = swipeContainerRef.current;
    if (!el || el.children.length === 0) return;
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i] as HTMLElement;
      const dist = Math.abs(child.offsetLeft - el.scrollLeft);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }
    const nextStage = orderedStages[closestIdx];
    if (nextStage && nextStage !== mobileStage) {
      setMobileStage(nextStage);
    }
  }

  function renderLeadCard(lead: Lead, stage: StageKey) {
    const isClosed = stage === 'Closed';
    const meta = metaByLeadId[lead.leadId];
    const isSystemClosed = isClosed && isClosedBySystemLead(lead, meta?.closedResult);
    const isOverdue = isLeadOverdue(lead, todayKey);
    const isPriority = isPriorityCustomer(lead, masterPriorityTokens);
    const overdueDays = !isClosed && isOverdue ? getOverdueDays(lead.dueDate) : 0;
    const cleanLocation = resolveBestVisitLocation(lead, meta);
    const initials = getInitials(lead.clientName);
    const photoCount = meta?.photoCount ?? 0;
    const commentCount = meta?.commentCount ?? 0;
    const stageMeta = STAGE_META[stage];
    const closedOutcome = isClosed ? classifyClosedOutcome(lead, meta?.closedResult) : null;

    return (
      <div
        key={lead.leadId}
        role="button"
        tabIndex={0}
        onClick={() => onOpenLead(lead.leadId)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenLead(lead.leadId);
          }
        }}
        className={`group w-full text-left bg-white border rounded-[10px] p-3.5 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#5B2C91]/25 ${
          isOverdue || isSystemClosed
            ? 'border-[#FECACA] hover:border-[#5B2C91]/50 hover:shadow-sm'
            : 'border-[#E5E7EB] hover:border-[#5B2C91]/50 hover:shadow-sm'
        }`}
      >
        {/* Row 1: Client Name + Initial Badge */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-bold text-[#111827] group-hover:text-[#5B2C91] transition-colors leading-snug break-words">
              {lead.clientName}
            </div>
            <div className="text-[11px] text-[#6B7280] mt-0.5 truncate tabular-nums">
              Ref {lead.referenceNo} · {lead.source}
            </div>
          </div>
          <div
            aria-hidden="true"
            className={`w-7 h-7 rounded-lg border flex items-center justify-center text-[11px] font-bold shrink-0 ${stageMeta.initialBadgeClass}`}
          >
            {initials}
          </div>
        </div>

        {/* Row 2: Muamalat Prioritas Gold Badge + Type, Schedule & Overdue/Status Soft Corporate Tint */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {isPriority && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF9EC] border border-[#C59B48] text-[10.5px] font-semibold text-[#8A5A12]">
              <Crown className="w-3 h-3 text-[#C59B48] shrink-0" />
              <span>Muamalat Prioritas</span>
            </span>
          )}
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] text-[10.5px] font-medium text-[#374151]">
            {lead.leadsType}
          </span>

          {isSystemClosed ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[10.5px] font-semibold text-[#B91C1C]">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>Overdue · Closed By System</span>
            </span>
          ) : isOverdue ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[10.5px] font-semibold text-[#B91C1C] tabular-nums">
              <AlertCircle className="w-3 h-3 shrink-0" />
              <span>{overdueDays > 0 ? `Overdue ${overdueDays} hr` : 'Overdue'}</span>
            </span>
          ) : isClosed && closedOutcome ? (
            closedOutcome.type === 'won' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[10.5px] font-semibold text-[#047857]">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>{closedOutcome.label}</span>
              </span>
            ) : closedOutcome.type === 'lost' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[10.5px] font-semibold text-[#B91C1C]">
                <XCircle className="w-3 h-3 shrink-0" />
                <span>{closedOutcome.label}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F3F4F6] border border-[#D1D5DB] text-[10.5px] font-semibold text-[#4B5563]">
                <Ban className="w-3 h-3 shrink-0" />
                <span>{closedOutcome.label}</span>
              </span>
            )
          ) : lead.actionedToday ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[10.5px] font-semibold text-[#047857]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Actioned</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FDF9F0] border border-[#EAD7A7] text-[10.5px] font-semibold text-[#9A6B1E]">
              <Clock className="w-3 h-3 shrink-0" />
              <span>Belum Action</span>
            </span>
          )}

          {lead.dueDate && (
            <span
              className={`inline-flex items-center gap-1 text-[10.5px] tabular-nums ${
                isOverdue ? 'text-[#B91C1C] font-semibold' : 'text-[#6B7280] font-medium'
              }`}
            >
              <Calendar className="w-3 h-3 shrink-0" />
              <span>{formatDateID(lead.dueDate)}</span>
            </span>
          )}
        </div>

        {/* Row 3: Product Pill (#FAF8FD border #DDD6FE text #5B2C91) + Segment */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[10.5px] font-semibold text-[#5B2C91]">
            {lead.product}
          </span>
          {lead.segment && (
            <span className="text-[10.5px] text-[#6B7280] truncate max-w-full">{lead.segment}</span>
          )}
        </div>

        {/* Row 3b: Concise Closing Result Detail on Closed Cards */}
        {isClosed && closedOutcome && closedOutcome.resultDetail && (
          <div className="mt-1.5 text-[11px] text-[#6B7280] truncate" title={closedOutcome.resultDetail}>
            Hasil: <span className="font-medium text-[#374151]">{closedOutcome.resultDetail}</span>
          </div>
        )}

        {/* Row 4: Clean Visit Location (only if available, zero raw coordinates, multi-line readable) */}
        {cleanLocation && (
          <div
            title={cleanLocation}
            className="mt-2.5 flex items-start gap-1.5 text-[11.5px] leading-snug text-[#374151] bg-[#FAF8FD] border border-[#EDE9FE] rounded-lg px-2.5 py-1.5 min-w-0"
          >
            <MapPin className="w-3.5 h-3.5 text-[#5B2C91] shrink-0 mt-0.5" />
            <span className="line-clamp-2 break-words font-medium">{cleanLocation}</span>
          </div>
        )}

        {/* Row 5: Footer — Photo / Comment Icons (when present) + Nominal */}
        <div className="mt-3 pt-2.5 border-t border-[#F3F4F6] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {photoCount > 0 && (
              <span
                title={`${photoCount} foto bukti visit`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4B5563] tabular-nums"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#5B2C91] shrink-0" />
                <span>{photoCount}</span>
              </span>
            )}
            {commentCount > 0 && (
              <span
                title={`${commentCount} komentar`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4B5563] tabular-nums"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#C59B48] shrink-0" />
                <span>{commentCount}</span>
              </span>
            )}
            {photoCount === 0 && commentCount === 0 && (
              <span className="text-[11px] text-[#9CA3AF] truncate">{lead.customerCategory}</span>
            )}
          </div>

          <span className="text-[13px] font-bold text-[#111827] whitespace-nowrap tabular-nums shrink-0">
            {formatIDR(lead.amount)}
          </span>
        </div>

        {/* Supervisor Quick Action: Pindahkan Lead ke RM Lain (RM NEVER sees this) */}
        {canQuickReassign && (
          <div className="mt-2.5 pt-2.5 border-t border-[#F3F4F6] flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openReassignModal(lead);
              }}
              className="w-full sm:w-auto min-h-[38px] lg:min-h-0 lg:h-[32px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Pindahkan Lead</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  function renderColumnBody(stage: StageKey) {
    const items = columns[stage];

    if (items.length === 0) {
      return (
        <div className="rounded-[10px] border border-dashed border-[#E5E7EB] bg-white/60 px-4 py-8 text-center">
          <div className="text-[12px] font-medium text-[#6B7280]">{STAGE_META[stage].emptyText}</div>
          {stage === 'Open' && mode === 'my' && !hasActiveFilters && (
            <button
              type="button"
              onClick={onNewLead}
              className="mt-3 h-[34px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12px] font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Own Lead</span>
            </button>
          )}
        </div>
      );
    }

    // Closed column is ALWAYS grouped by date (Hari Ini, Kemarin, earlier dates)
    if (stage === 'Closed') {
      return (
        <div className="space-y-4">
          {closedDateGroups.map((group) => (
            <div key={group.dateKey} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                  <Calendar className="w-3 h-3 text-[#9CA3AF]" />
                  <span>{group.label}</span>
                </span>
                <span className="text-[11px] font-semibold text-[#6B7280] tabular-nums">{group.items.length}</span>
              </div>
              <div className="space-y-2.5">{group.items.map((lead) => renderLeadCard(lead, 'Closed'))}</div>
            </div>
          ))}
        </div>
      );
    }

    // Optional sub-grouping inside Open / Pending columns when user picks Group By
    if (groupBy !== 'none') {
      const subMap = new Map<string, Lead[]>();
      for (const l of items) {
        const key = (l[groupBy] || 'Lainnya').trim();
        const list = subMap.get(key) || [];
        list.push(l);
        subMap.set(key, list);
      }
      return (
        <div className="space-y-4">
          {Array.from(subMap.entries()).map(([subLabel, subItems]) => (
            <div key={subLabel} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280] truncate">
                  {subLabel}
                </span>
                <span className="text-[11px] font-semibold text-[#6B7280] tabular-nums shrink-0">
                  {subItems.length}
                </span>
              </div>
              <div className="space-y-2.5">{subItems.map((lead) => renderLeadCard(lead, stage))}</div>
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
    const stageAmount =
      stage === 'Closed'
        ? items.reduce((sum, l) => {
            const outcome = classifyClosedOutcome(l, metaByLeadId[l.leadId]?.closedResult);
            return outcome.isWon ? sum + Number(l.amount || 0) : sum;
          }, 0)
        : items.reduce((sum, l) => sum + Number(l.amount || 0), 0);
    const closedWonCnt =
      stage === 'Closed'
        ? items.filter((l) => classifyClosedOutcome(l, metaByLeadId[l.leadId]?.closedResult).isWon).length
        : 0;

    return (
      <div
        className={`flex items-center justify-between gap-2 border-b border-[#E5E7EB] bg-white ${
          compact ? 'px-3.5 py-2.5' : 'px-4 py-3'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
            <h2 className="text-[13.5px] font-bold text-[#111827] tracking-tight">{meta.label}</h2>
            <span
              className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums ${meta.counterClass}`}
            >
              {items.length}
            </span>
          </div>
          <div className="text-[11px] text-[#6B7280] mt-0.5 truncate tabular-nums">
            {items.length > 0
              ? stage === 'Closed'
                ? `Closing (${closedWonCnt}): ${formatIDR(stageAmount)}`
                : formatIDR(stageAmount)
              : meta.subtitle}
          </div>
        </div>

        {stage === 'Open' && mode === 'my' && (
          <button
            type="button"
            onClick={onNewLead}
            title="Tambah Own Lead Baru"
            aria-label="Tambah Own Lead Baru"
            className="w-7 h-7 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white inline-flex items-center justify-center transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Supervisor Read-Only Banner */}
      {mode === 'downline' && staff && (
        <div className="bg-white border border-[#E5E7EB] rounded-[10px] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-[13px] text-[#374151] font-medium">
            <Shield className="w-4 h-4 text-[#5B2C91] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Memantau leads milik <strong>{staff.name}</strong> ({staff.salesAccount}).
              {canQuickReassign
                ? ' Klik Pindahkan Lead untuk mengalihkan lead ke RM lain atau buka detail untuk coaching.'
                : ' Perubahan data hanya dilakukan oleh RM pemilik lead.'}
            </span>
          </div>
          {onBackToTeam && (
            <button
              type="button"
              onClick={onBackToTeam}
              className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-4 lg:px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[13.5px] lg:text-[12px] font-semibold text-white inline-flex items-center justify-center gap-1.5 self-stretch sm:self-auto shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
              Kembali ke Monitoring Team
            </button>
          )}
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

      {/* Filter & Board Controls Bar */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 lg:p-4 space-y-3">
        {/* Quick Queue & Priority Filter Pills (replaces separate Follow Up menu) */}
        <div className="flex flex-wrap items-center gap-2 pb-2.5 border-b border-[#F3F4F6]">
          {(
            [
              { key: 'all', label: 'Semua', count: quickFilterCounts.all, icon: null },
              { key: 'follow-up', label: 'Perlu Follow Up', count: quickFilterCounts.followUp, icon: null },
              {
                key: 'overdue',
                label: 'Overdue',
                count: quickFilterCounts.overdue,
                icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
              },
              {
                key: 'priority',
                label: 'Muamalat Prioritas',
                count: quickFilterCounts.priority,
                icon: <Crown className="w-3.5 h-3.5 shrink-0" />,
              },
            ] as const
          ).map((opt) => {
            const active = quickFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleSelectQuickFilter(opt.key)}
                className={`min-h-[44px] lg:min-h-0 lg:h-[34px] px-3 rounded-lg text-[13px] lg:text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors tabular-nums ${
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

        <div className="flex flex-wrap items-end gap-2.5">
          {mode === 'my' && (
            <button
              type="button"
              onClick={onNewLead}
              className="w-full sm:w-auto min-h-[46px] lg:min-h-0 lg:h-[38px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[14px] lg:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Own Lead</span>
            </button>
          )}

          {/* Unified Search */}
          <div className="w-full sm:flex-1 sm:min-w-[210px]">
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Cari Nasabah / Reference No</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama nasabah, CIF, No HP, produk..."
                className="w-full h-[38px] pl-8 pr-8 rounded-lg border border-[#D1D5DB] bg-white text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#5B2C91] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#374151]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Status Filter */}
          <div className="flex-1 min-w-[140px] sm:flex-none sm:w-[185px]">
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value;
                setStatusFilter(next);
                if (next === 'Open' || next === 'Pending' || next === 'Closed') {
                  setMobileStage(next);
                }
                load(next);
              }}
              className="w-full h-[38px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[13px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none"
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Active (Open &amp; Pending)</option>
              <option value="Open">Open</option>
              <option value="Pending">Pending</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          {/* Source Filter */}
          <div className="flex-1 min-w-[130px] sm:flex-none sm:w-[155px]">
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Source</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="w-full h-[38px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[13px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none"
            >
              <option value="ALL">Semua Source</option>
              {knownSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>

          {/* Sub-Group Filter */}
          <div className="flex-1 min-w-[135px] sm:flex-none sm:w-[155px]">
            <label className="block text-[11px] font-medium text-[#6B7280] mb-1">Group By</label>
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as GroupByKey)}
              className="w-full h-[38px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[13px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none"
            >
              <option value="none">Tahap Kanban</option>
              <option value="leadsType">Leads Type</option>
              <option value="segment">Segment</option>
              <option value="product">Product</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="min-h-[44px] lg:min-h-0 lg:h-[38px] px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-[13.5px] lg:text-[12px] font-semibold text-white inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <RotateCcw className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Board Controls Strip */}
        <div className="border-t border-[#F3F4F6] pt-3 flex flex-wrap items-center justify-between gap-2.5">
          {/* Summary Stats */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#6B7280] tabular-nums">
            <span>
              Total <strong className="text-[#111827] font-semibold">{summaryStats.total}</strong> leads
            </span>
            <span className="hidden sm:inline text-[#D1D5DB]">|</span>
            <span className="hidden sm:inline">
              Nominal <strong className="text-[#111827] font-semibold">{formatIDR(summaryStats.totalAmount)}</strong>
            </span>
            {summaryStats.overdueCount > 0 && (
              <>
                <span className="text-[#D1D5DB]">|</span>
                <span className="inline-flex items-center gap-1 text-[#B91C1C] font-semibold">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{summaryStats.overdueCount} Overdue</span>
                </span>
              </>
            )}
          </div>

          {/* Right Controls: Column Order Toggle + Mobile View Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleOrder}
              title="Ubah urutan kolom Kanban"
              className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[13px] lg:text-[11.5px] font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeftRight className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-white" />
              <span>
                {columnOrder === 'open-first' ? 'Open · Pending · Closed' : 'Pending · Open · Closed'}
              </span>
            </button>

            {/* Mobile-only Tab vs Swipe Mode Toggle */}
            <div className="lg:hidden inline-flex items-center rounded-lg border border-[#DDD6FE] bg-[#FAF8FD] p-1">
              <button
                type="button"
                onClick={() => setMobileView('tabs')}
                className={`min-h-[36px] px-3 rounded-md text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  mobileView === 'tabs'
                    ? 'bg-[#5B2C91] text-white shadow-sm'
                    : 'text-[#5B2C91] hover:bg-[#EDE9FE]'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Tab</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileView('swipe')}
                className={`min-h-[36px] px-3 rounded-md text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  mobileView === 'swipe'
                    ? 'bg-[#5B2C91] text-white shadow-sm'
                    : 'text-[#5B2C91] hover:bg-[#EDE9FE]'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>Geser</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Kanban Content */}
      {loading ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center text-[13px] text-[#6B7280]">
          Memuat papan Kanban leads...
        </div>
      ) : (
        <>
          {/* DESKTOP (lg+): 3-Column Horizontal Kanban Board with Thin Vertical Dividers */}
          <div className="hidden lg:grid lg:grid-cols-3 lg:divide-x lg:divide-[#E5E7EB] bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            {orderedStages.map((stage) => (
              <section key={stage} className="min-w-0 flex flex-col bg-[#FAFAFC]/70">
                {renderColumnHeader(stage)}
                <div className="p-3.5 flex-1">{renderColumnBody(stage)}</div>
              </section>
            ))}
          </div>

          {/* MOBILE (< lg, 412px): Stage Tabs Default OR Optional Horizontal Swipe Mode */}
          <div className="lg:hidden space-y-3">
            {/* Stage Tab Bar with Counters */}
            <div className="grid grid-cols-3 gap-2">
              {orderedStages.map((stage) => {
                const isActive = mobileStage === stage;
                const meta = STAGE_META[stage];
                const count = columns[stage].length;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => (mobileView === 'swipe' ? scrollToSwipeStage(stage) : setMobileStage(stage))}
                    className={`min-h-[46px] px-2 rounded-[10px] border flex items-center justify-center gap-1.5 text-[13.5px] font-semibold transition-colors ${
                      isActive ? `${meta.activeTabClass} shadow-sm` : meta.inactiveTabClass
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isActive ? 'bg-white' : meta.dotClass}`} />
                    <span className="truncate">{meta.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums shrink-0 ${
                        isActive ? 'bg-white/20 text-white' : 'bg-white/80 text-current'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {mobileView === 'tabs' ? (
              /* Full-width single-thumb stage panel (Zero horizontal overflow) */
              <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                {renderColumnHeader(mobileStage, true)}
                <div className="p-3 bg-[#FAFAFC]/70">{renderColumnBody(mobileStage)}</div>
              </div>
            ) : (
              /* Optional Horizontal Swipe Kanban Mode */
              <div
                ref={swipeContainerRef}
                onScroll={handleSwipeScroll}
                className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-2"
              >
                {orderedStages.map((stage) => (
                  <section
                    key={stage}
                    className="w-[86%] max-w-[340px] shrink-0 snap-start bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col"
                  >
                    {renderColumnHeader(stage, true)}
                    <div className="p-3 bg-[#FAFAFC]/70 flex-1">{renderColumnBody(stage)}</div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </>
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
                className="min-h-[42px] sm:min-h-0 sm:h-[38px] px-4 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[13px] font-semibold text-[#374151] transition-colors"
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
    </div>
  );
}
