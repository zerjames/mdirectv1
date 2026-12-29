import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  ExternalLink,
  ArrowRight,
  Calendar,
  User as UserIcon,
  Image as ImageIcon,
  LocateFixed,
  Building2,
  ArrowLeft,
  X,
} from 'lucide-react';
import { formatDateTimeID, formatIDR } from '../api';
import { classifyClosedOutcome } from '../utils/leadOutcome';

export interface VisitMapPoint {
  id: string;
  leadId: string;
  clientName: string;
  rmNik: string;
  rmName: string;
  branchId?: string | null;
  branchCode?: string | null;
  branchName?: string | null;
  branchRegion?: string | null;
  bmName?: string | null;
  product: string;
  status: string;
  statusCode?: string | null;
  statusName?: string | null;
  closedResult?: string | null;
  amount: number;
  activityType: string;
  activityResult: string;
  visitLocation: string;
  lat: number;
  lng: number;
  visitedAt: string;
  photoPath?: string | null;
  photoName?: string | null;
}

export interface VisitMapRmOption {
  nik: string;
  name: string;
  branchId?: string | null;
  branchName?: string | null;
}

export interface VisitMapBranchOption {
  branchId: string;
  branchName: string;
  bmName?: string | null;
  region?: string | null;
}

interface VisitMapCardProps {
  visits: VisitMapPoint[];
  rmOptions: VisitMapRmOption[];
  branchOptions?: VisitMapBranchOption[];
  isMultiBranch?: boolean;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  loading?: boolean;
  onOpenLead: (leadId: string) => void;
  onPhotoExpired?: () => void;
}

type VisitOutcomeKey = 'pending' | 'closed_won' | 'closed_lost';
type StatusFilter = 'ALL' | 'PENDING' | 'CLOSED_WON' | 'CLOSED_LOST';

interface VisitCluster {
  key: string;
  lat: number;
  lng: number;
  visits: VisitMapPoint[];
}

interface BranchSummaryGroup {
  branchId: string;
  branchName: string;
  bmName: string | null;
  region: string | null;
  pendingCount: number;
  closedWonCount: number;
  closedLostCount: number;
  totalCount: number;
  totalAmount: number;
  centerLat: number;
  centerLng: number;
  visits: VisitMapPoint[];
}

const RAW_COORD_REGEX = /\(?\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\s*\)?/g;
const ADMIN_PART_REGEX =
  /^(daerah\s+khusus|dki\s+jakarta|jakarta\s+(selatan|pusat|timur|barat|utara)|jawa\s+(barat|tengah|timur)|banten|sumatera|kalimantan|sulawesi|papua|bali|nusa\s+tenggara|maluku|indonesia|provinsi\b|kota\b|kabupaten\b|kab\.\b|kecamatan\b|kec\.\b|kelurahan\b|kel\.\b|rw\b|rt\b|\d{5}$)/i;
const STREET_PART_REGEX = /^(jalan|jl\.?|gang|gg\.?|komplek|kompleks|kav\.?|boulevard|blvd\.?)\b/i;
const DEFAULT_CENTER: [number, number] = [-6.22497, 106.83081]; // Jakarta Selatan (Muamalat Tower area)

function resolveVisitOutcome(
  v: Pick<VisitMapPoint, 'status' | 'statusCode' | 'statusName' | 'closedResult' | 'activityResult'>
): VisitOutcomeKey {
  const s = (v.status || '').trim().toLowerCase();
  const code = (v.statusCode || '').trim().toUpperCase();
  const isClosed = s === 'closed' || s.startsWith('closed') || code === 'CLOSED_BY_SYSTEM';
  if (!isClosed) return 'pending';
  const effectiveResult = (v.closedResult || v.statusName || v.activityResult || '').trim();
  const outcome = classifyClosedOutcome(
    {
      leadId: '',
      referenceNo: '',
      clientName: '',
      leadsType: '',
      customerCategory: '',
      segment: '',
      product: '',
      amount: 0,
      status: 'Closed',
      statusCode: v.statusCode || undefined,
      statusName: v.statusName || undefined,
      source: '',
      dueDate: '',
      createdAt: '',
      remarks: '',
      ownerNik: '',
      actionedToday: false,
      closedResult: effectiveResult,
      isClosedBySystem: code === 'CLOSED_BY_SYSTEM',
    },
    effectiveResult
  );
  return outcome.isWon ? 'closed_won' : 'closed_lost';
}

function getOutcomeDisplay(outcome: VisitOutcomeKey): {
  label: string;
  pinFill: string;
  pinHalo: string;
  badgeClass: string;
  popupStyle: string;
} {
  if (outcome === 'closed_won') {
    return {
      label: 'Closed Won',
      pinFill: '#059669',
      pinHalo: 'rgba(5,150,105,0.26)',
      badgeClass: 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669]',
      popupStyle: 'background:#ECFDF5;color:#059669;border:1px solid #A7F3D0;',
    };
  }
  if (outcome === 'closed_lost') {
    return {
      label: 'Closed Lost',
      pinFill: '#6B7280',
      pinHalo: 'rgba(107,114,128,0.26)',
      badgeClass: 'bg-[#F3F4F6] border border-[#D1D5DB] text-[#6B7280]',
      popupStyle: 'background:#F3F4F6;color:#6B7280;border:1px solid #D1D5DB;',
    };
  }
  return {
    label: 'Pending',
    pinFill: '#C59B48',
    pinHalo: 'rgba(197,155,72,0.28)',
    badgeClass: 'bg-[#FEF9EC] border border-[#E7C983] text-[#92610B]',
    popupStyle: 'background:#FEF9EC;color:#92610B;border:1px solid #E7C983;',
  };
}

function parseValidCoord(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  if (num < min || num > max) return null;
  return num;
}

function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return parseValidCoord(lat, -90, 90) !== null && parseValidCoord(lng, -180, 180) !== null;
}

function hasUsableMapSize(map: L.Map): boolean {
  const container = map.getContainer();
  if (!container || container.clientWidth <= 0 || container.clientHeight <= 0) return false;
  const size = map.getSize();
  return Number.isFinite(size.x) && Number.isFinite(size.y) && size.x > 0 && size.y > 0;
}

function sanitizeLocationDisplay(loc?: string | null): string {
  if (!loc) return 'Lokasi Visit Terverifikasi';
  const cleaned = loc
    .replace(RAW_COORD_REGEX, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,\s-]+|[,\s-]+$/g, '')
    .trim();
  return cleaned || 'Lokasi Visit Terverifikasi';
}

function formatShortStreetAddress(loc?: string | null): string {
  const clean = sanitizeLocationDisplay(loc);
  if (clean === 'Lokasi Visit Terverifikasi') return clean;
  const parts = clean
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p) => !ADMIN_PART_REGEX.test(p));
  if (parts.length === 0) return 'Lokasi Visit Terverifikasi';
  const shorten = (s: string) =>
    s.replace(/^Jalan\s+/i, 'Jl. ').replace(/\bProfesor\s+Doktor\b/gi, 'Prof. Dr.');
  const streetIdx = parts.findIndex((p) => STREET_PART_REGEX.test(p));
  if (streetIdx === 0) return shorten(parts[0]);
  if (streetIdx > 0) return `${parts[0]}, ${shorten(parts[streetIdx])}`;
  return shorten(parts[0]);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toWibDateKey(iso: string): string | null {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return y && m && d ? `${y}-${m}-${d}` : null;
}

function createPinIcon(outcome: VisitOutcomeKey, isSelected: boolean): L.DivIcon {
  const vis = getOutcomeDisplay(outcome);
  const fill = vis.pinFill;
  const halo = isSelected ? vis.pinHalo : 'transparent';
  const size = isSelected ? 38 : 32;
  const height = isSelected ? 44 : 38;

  const html = `
    <div style="position:relative;width:${size}px;height:${height}px;display:flex;align-items:center;justify-content:center;">
      ${
        isSelected
          ? `<span style="position:absolute;top:2px;width:${size}px;height:${size}px;border-radius:9999px;background:${halo};"></span>`
          : ''
      }
      <svg width="${size}" height="${height}" viewBox="0 0 32 38" fill="none" style="position:relative;filter:drop-shadow(0 3px 5px rgba(17,24,39,0.22));">
        <path d="M16 2C8.82 2 3 7.82 3 15c0 9.2 13 21 13 21s13-11.8 13-21C29 7.82 23.18 2 16 2Z" fill="${fill}" stroke="#FFFFFF" stroke-width="2.4"/>
        <circle cx="16" cy="14.5" r="4.5" fill="#FFFFFF"/>
      </svg>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'mdirect-visit-pin',
    iconSize: [size, height],
    iconAnchor: [size / 2, height - 2],
    popupAnchor: [0, -(height - 4)],
  });
}

function createClusterPinIcon(visits: VisitMapPoint[], hasSelected: boolean): L.DivIcon {
  const count = visits.length;
  let wonCount = 0;
  let lostCount = 0;
  let pendingCount = 0;
  for (const v of visits) {
    const oc = resolveVisitOutcome(v);
    if (oc === 'closed_won') wonCount += 1;
    else if (oc === 'closed_lost') lostCount += 1;
    else pendingCount += 1;
  }

  const activeTypes = [
    wonCount > 0 ? { count: wonCount, color: '#059669', halo: 'rgba(5,150,105,0.28)' } : null,
    lostCount > 0 ? { count: lostCount, color: '#6B7280', halo: 'rgba(107,114,128,0.28)' } : null,
    pendingCount > 0 ? { count: pendingCount, color: '#C59B48', halo: 'rgba(197,155,72,0.30)' } : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);

  const size = hasSelected ? 40 : 36;

  if (activeTypes.length === 1) {
    const only = activeTypes[0];
    const halo = hasSelected ? `0 0 0 5px ${only.halo},` : '';
    const html = `
      <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${only.color};color:#FFFFFF;border:2.5px solid #FFFFFF;box-shadow:${halo}0 4px 10px rgba(17,24,39,0.30);display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif;font-size:13px;font-weight:800;font-variant-numeric:tabular-nums;cursor:pointer;">
        ${count}
      </div>
    `;
    return L.divIcon({
      html,
      className: 'mdirect-visit-cluster',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -(size / 2 + 2)],
    });
  }

  let cursor = 0;
  const stops = activeTypes.map((seg) => {
    const startPct = (cursor / count) * 100;
    cursor += seg.count;
    const endPct = (cursor / count) * 100;
    return `${seg.color} ${startPct.toFixed(1)}% ${endPct.toFixed(1)}%`;
  });
  const ringBg = `conic-gradient(${stops.join(', ')})`;
  const innerSize = size - 10;
  const halo = hasSelected ? '0 0 0 5px rgba(91,44,145,0.22),' : '';
  const html = `
    <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${ringBg};padding:4px;box-shadow:${halo}0 4px 10px rgba(17,24,39,0.30);display:flex;align-items:center;justify-content:center;cursor:pointer;box-sizing:border-box;">
      <div style="width:${innerSize}px;height:${innerSize}px;border-radius:9999px;background:#5B2C91;color:#FFFFFF;border:1.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;font-family:Inter,system-ui,sans-serif;font-size:12px;font-weight:800;font-variant-numeric:tabular-nums;">
        ${count}
      </div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'mdirect-visit-cluster',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 2)],
  });
}

function createBranchSummaryPinIcon(group: BranchSummaryGroup): L.DivIcon {
  const shortName = escapeHtml(
    group.branchName.length > 22 ? `${group.branchName.slice(0, 21)}...` : group.branchName
  );
  const html = `
    <div style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px 5px 6px;border-radius:9999px;background:#5B2C91;color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 4px 12px rgba(45,18,77,0.32);font-family:Inter,system-ui,sans-serif;white-space:nowrap;cursor:pointer;">
      <span style="min-width:22px;height:22px;padding:0 5px;border-radius:9999px;background:#C59B48;color:#FFFFFF;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;">${group.totalCount}</span>
      <span style="font-size:11px;font-weight:700;letter-spacing:-0.01em;">${shortName}</span>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'mdirect-branch-pin',
    iconSize: [160, 34],
    iconAnchor: [80, 17],
  });
}

function formatVisitSubtext(v: Pick<VisitMapPoint, 'clientName' | 'product'>): string {
  const parts: string[] = [];
  if (v.clientName?.trim()) parts.push(`Nasabah: ${v.clientName.trim()}`);
  if (v.product?.trim()) parts.push(v.product.trim());
  return parts.join(' · ');
}

function buildDesktopPopupHtml(v: VisitMapPoint): string {
  const safeRmName = escapeHtml(v.rmName || v.rmNik || 'RM');
  const safeSubtext = escapeHtml(formatVisitSubtext(v));
  const safeBranch = v.branchName ? escapeHtml(v.branchName) : '';
  const safeLoc = escapeHtml(formatShortStreetAddress(v.visitLocation));
  const safeActivity = escapeHtml(`${v.activityType} — ${v.closedResult || v.statusName || v.activityResult}`);
  const safeTime = escapeHtml(formatDateTimeID(v.visitedAt));
  const safeAmount = escapeHtml(formatIDR(v.amount));
  const vis = getOutcomeDisplay(resolveVisitOutcome(v));
  const safeStatus = escapeHtml(vis.label);
  const mapsHref = `https://www.google.com/maps?q=${encodeURIComponent(`${v.lat},${v.lng}`)}`;

  const photoHtml = v.photoPath
    ? `
      <div style="margin-top:8px;border-radius:8px;overflow:hidden;border:1px solid #E5E7EB;background:#F9FAFB;">
        <img src="${escapeHtml(v.photoPath)}" alt="Foto visit ${safeRmName}" style="width:100%;height:96px;object-fit:cover;display:block;" onerror="this.parentElement.style.display='none';" />
      </div>
    `
    : '';

  return `
    <div style="font-family:Inter,system-ui,sans-serif;color:#111827;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:700;line-height:1.3;color:#111827;">${safeRmName}</div>
          <div style="font-size:11px;color:#6B7280;margin-top:2px;">${safeSubtext}${safeBranch ? ` · ${safeBranch}` : ''}</div>
        </div>
        <span style="font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px;white-space:nowrap;${vis.popupStyle}">${safeStatus}</span>
      </div>
      <div style="margin-top:7px;padding:6px 8px;border-radius:7px;background:#F9FAFB;border:1px solid #E5E7EB;font-size:11px;line-height:1.35;color:#374151;font-weight:500;">
        ${safeLoc}
      </div>
      <div style="margin-top:6px;font-size:10.5px;color:#6B7280;">
        <div style="font-weight:600;color:#374151;">${safeActivity}</div>
        <div style="margin-top:1px;">${safeTime} · <strong style="color:#111827;">${safeAmount}</strong></div>
      </div>
      ${photoHtml}
      <div style="margin-top:9px;padding-top:8px;border-top:1px solid #F3F4F6;display:flex;align-items:center;gap:6px;">
        <a href="${mapsHref}" target="_blank" rel="noreferrer" style="flex:1;height:30px;padding:0 8px;border-radius:7px;background:#FFFFFF;color:#374151;border:1px solid #D1D5DB;font-size:11px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;">Google Maps</a>
        <button type="button" data-open-lead-id="${v.leadId}" style="flex:1;height:30px;padding:0 8px;border-radius:7px;background:#5B2C91;color:#FFFFFF;border:none;font-size:11px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;">Detail Lead</button>
      </div>
    </div>
  `;
}

function buildClusterPopupHtml(cluster: VisitCluster): string {
  const safeLoc = escapeHtml(formatShortStreetAddress(cluster.visits[0]?.visitLocation));
  const rows = cluster.visits
    .slice(0, 8)
    .map((v) => {
      const vis = getOutcomeDisplay(resolveVisitOutcome(v));
      const safeRm = escapeHtml(v.rmName || v.rmNik || 'RM');
      const safeSub = escapeHtml(formatVisitSubtext(v));
      return `
        <button type="button" data-open-lead-id="${v.leadId}" style="width:100%;text-align:left;padding:7px 8px;border-radius:7px;border:1px solid #E5E7EB;background:#FFFFFF;cursor:pointer;display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-top:6px;">
          <span style="min-width:0;display:block;">
            <span style="display:block;font-size:12px;font-weight:700;color:#111827;line-height:1.3;">${safeRm}</span>
            <span style="display:block;font-size:10.5px;color:#6B7280;margin-top:1px;">${safeSub}</span>
          </span>
          <span style="font-size:9.5px;font-weight:700;padding:2px 6px;border-radius:9999px;white-space:nowrap;flex-shrink:0;${vis.popupStyle}">${escapeHtml(vis.label)}</span>
        </button>
      `;
    })
    .join('');

  return `
    <div style="font-family:Inter,system-ui,sans-serif;color:#111827;">
      <div style="font-size:12px;font-weight:700;color:#111827;">${cluster.visits.length} Kunjungan di Lokasi Ini</div>
      <div style="font-size:11px;color:#6B7280;margin-top:2px;">${safeLoc}</div>
      <div style="max-height:220px;overflow-y:auto;margin-top:4px;">${rows}</div>
    </div>
  `;
}

export function VisitMapCard({
  visits,
  rmOptions,
  branchOptions = [],
  isMultiBranch = false,
  startDate,
  endDate,
  rangeLabel,
  loading = false,
  onOpenLead,
  onPhotoExpired,
}: VisitMapCardProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const refreshedPhotos = useRef(new Map<string, number>());
  const [selectedBranch, setSelectedBranch] = useState<string>('ALL');
  const [selectedRm, setSelectedRm] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileSheetVisit, setMobileSheetVisit] = useState<VisitMapPoint | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  function refreshPhoto(url?: string | null) {
    if (!url || !onPhotoExpired) return false;
    const key = new URL(url, window.location.href).pathname;
    const previous = refreshedPhotos.current.get(key);
    if (previous !== undefined && Date.now() - previous < 60_000) return false;
    refreshedPhotos.current.set(key, Date.now());
    onPhotoExpired();
    return true;
  }

  const mapSectionRef = useRef<HTMLElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const pendingPopupVisitIdRef = useRef<string | null>(null);
  const onOpenLeadRef = useRef(onOpenLead);
  onOpenLeadRef.current = onOpenLead;

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Strictly keep ONLY Pending & Closed visits with valid finite lat/lng (exclude Open, null, empty, NaN)
  // & sync with active Dashboard date range
  const eligibleVisits = useMemo<VisitMapPoint[]>(() => {
    const valid: VisitMapPoint[] = [];
    for (const v of visits) {
      const s = (v.status || '').trim().toLowerCase();
      const isClosedStatus =
        s === 'closed' ||
        s.startsWith('closed') ||
        (v.statusCode || '').trim().toUpperCase() === 'CLOSED_BY_SYSTEM';
      if (s !== 'pending' && !isClosedStatus) continue;
      const lat = parseValidCoord(v.lat, -90, 90);
      const lng = parseValidCoord(v.lng, -180, 180);
      if (lat === null || lng === null) continue;
      const dateKey = toWibDateKey(v.visitedAt);
      if (dateKey) {
        if (startDate && dateKey < startDate) continue;
        if (endDate && dateKey > endDate) continue;
      }
      valid.push({ ...v, lat, lng });
    }
    return valid;
  }, [visits, startDate, endDate]);

  // Distinct branches combining props + any branches appearing in eligibleVisits
  const allBranchOptions = useMemo<VisitMapBranchOption[]>(() => {
    const map = new Map<string, VisitMapBranchOption>();
    for (const b of branchOptions) {
      if (b.branchId) map.set(b.branchId, b);
    }
    for (const v of eligibleVisits) {
      const bId = v.branchId || v.branchName || '';
      if (!bId) continue;
      if (!map.has(bId)) {
        map.set(bId, {
          branchId: bId,
          branchName: v.branchName || bId,
          bmName: v.bmName || null,
          region: v.branchRegion || null,
        });
      } else {
        const cur = map.get(bId)!;
        if (!cur.bmName && v.bmName) cur.bmName = v.bmName;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.branchName.localeCompare(b.branchName));
  }, [branchOptions, eligibleVisits]);

  const effectiveMultiBranch = isMultiBranch || allBranchOptions.length > 1;

  // Build unique RM options (scoped to selectedBranch when multi-branch)
  const allRmOptions = useMemo<VisitMapRmOption[]>(() => {
    const map = new Map<string, VisitMapRmOption>();
    for (const r of rmOptions) {
      if (!r.nik) continue;
      if (effectiveMultiBranch && selectedBranch !== 'ALL' && r.branchId && r.branchId !== selectedBranch) {
        continue;
      }
      map.set(r.nik, r);
    }
    for (const v of eligibleVisits) {
      const bId = v.branchId || v.branchName || '';
      if (effectiveMultiBranch && selectedBranch !== 'ALL' && bId !== selectedBranch) {
        continue;
      }
      if (v.rmNik && !map.has(v.rmNik)) {
        map.set(v.rmNik, {
          nik: v.rmNik,
          name: v.rmName,
          branchId: bId || null,
          branchName: v.branchName || null,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.nik.localeCompare(b.nik));
  }, [rmOptions, eligibleVisits, effectiveMultiBranch, selectedBranch]);

  // Reset selectedRm if it's no longer in the filtered branch
  useEffect(() => {
    if (selectedRm !== 'ALL' && !allRmOptions.some((r) => r.nik === selectedRm)) {
      setSelectedRm('ALL');
    }
  }, [allRmOptions, selectedRm]);

  // Branch & RM scoped visits (before status filter, for accurate status counts)
  const scopeVisits = useMemo(() => {
    return eligibleVisits.filter((v) => {
      const bId = v.branchId || v.branchName || '';
      if (effectiveMultiBranch && selectedBranch !== 'ALL' && bId !== selectedBranch) return false;
      if (selectedRm !== 'ALL' && v.rmNik !== selectedRm) return false;
      return true;
    });
  }, [eligibleVisits, effectiveMultiBranch, selectedBranch, selectedRm]);

  const statusCounts = useMemo(() => {
    let pending = 0;
    let closedWon = 0;
    let closedLost = 0;
    for (const v of scopeVisits) {
      const oc = resolveVisitOutcome(v);
      if (oc === 'pending') pending += 1;
      else if (oc === 'closed_won') closedWon += 1;
      else closedLost += 1;
    }
    return { all: scopeVisits.length, pending, closedWon, closedLost };
  }, [scopeVisits]);

  const filteredVisits = useMemo(() => {
    if (statusFilter === 'ALL') return scopeVisits;
    const target: VisitOutcomeKey =
      statusFilter === 'PENDING'
        ? 'pending'
        : statusFilter === 'CLOSED_WON'
        ? 'closed_won'
        : 'closed_lost';
    return scopeVisits.filter((v) => resolveVisitOutcome(v) === target);
  }, [scopeVisits, statusFilter]);

  // Whether we are in RH/HQ multi-branch summary pin mode
  const isBranchSummaryMode = effectiveMultiBranch && selectedBranch === 'ALL' && selectedRm === 'ALL';

  // Aggregate per-branch summary groups for RH/HQ overview mode
  const branchGroups = useMemo<BranchSummaryGroup[]>(() => {
    if (!isBranchSummaryMode) return [];
    const map = new Map<string, VisitMapPoint[]>();
    for (const v of filteredVisits) {
      if (!isValidLatLng(v.lat, v.lng)) continue;
      const key = v.branchId || v.branchName || 'CABANG-UTAMA';
      const list = map.get(key) || [];
      list.push(v);
      map.set(key, list);
    }
    const groups: BranchSummaryGroup[] = [];
    for (const [bId, list] of map.entries()) {
      if (list.length === 0) continue;
      const opt = allBranchOptions.find((b) => b.branchId === bId);
      const first = list[0];
      let pendingCount = 0;
      let closedWonCount = 0;
      let closedLostCount = 0;
      let totalAmount = 0;
      let sumLat = 0;
      let sumLng = 0;
      let validCoordCount = 0;
      for (const item of list) {
        const lat = parseValidCoord(item.lat, -90, 90);
        const lng = parseValidCoord(item.lng, -180, 180);
        if (lat === null || lng === null) continue;
        const oc = resolveVisitOutcome(item);
        if (oc === 'pending') pendingCount += 1;
        else if (oc === 'closed_won') closedWonCount += 1;
        else closedLostCount += 1;
        totalAmount += Number(item.amount || 0);
        sumLat += lat;
        sumLng += lng;
        validCoordCount += 1;
      }
      if (validCoordCount === 0) continue;
      const centerLat = sumLat / validCoordCount;
      const centerLng = sumLng / validCoordCount;
      if (!isValidLatLng(centerLat, centerLng)) continue;
      groups.push({
        branchId: bId,
        branchName: opt?.branchName || first.branchName || 'Cabang Bank Muamalat',
        bmName: opt?.bmName || first.bmName || null,
        region: opt?.region || first.branchRegion || null,
        pendingCount,
        closedWonCount,
        closedLostCount,
        totalCount: validCoordCount,
        totalAmount,
        centerLat,
        centerLng,
        visits: list,
      });
    }
    return groups.sort((a, b) => b.totalCount - a.totalCount || a.branchName.localeCompare(b.branchName));
  }, [isBranchSummaryMode, filteredVisits, allBranchOptions]);

  const positionedVisits = useMemo(() => {
    return filteredVisits
      .filter((v) => isValidLatLng(v.lat, v.lng))
      .map((v) => ({ ...v, displayLat: v.lat, displayLng: v.lng }));
  }, [filteredVisits]);

  // Group overlapping pins into numbered cluster markers (~55m radius)
  const visitClusters = useMemo<VisitCluster[]>(() => {
    const clusters: VisitCluster[] = [];
    const visitedIdx = new Set<number>();

    for (let i = 0; i < positionedVisits.length; i++) {
      if (visitedIdx.has(i)) continue;
      const memberIdx = [i];
      visitedIdx.add(i);
      for (let j = i + 1; j < positionedVisits.length; j++) {
        if (visitedIdx.has(j)) continue;
        const dLat = Math.abs(positionedVisits[i].lat - positionedVisits[j].lat);
        const dLng = Math.abs(positionedVisits[i].lng - positionedVisits[j].lng);
        if (dLat < 0.0005 && dLng < 0.0005) {
          memberIdx.push(j);
          visitedIdx.add(j);
        }
      }
      const groupVisits = memberIdx.map((idx) => positionedVisits[idx]);
      const avgLat = groupVisits.reduce((s, item) => s + item.lat, 0) / groupVisits.length;
      const avgLng = groupVisits.reduce((s, item) => s + item.lng, 0) / groupVisits.length;
      clusters.push({
        key: groupVisits.map((item) => item.id).join('|'),
        lat: avgLat,
        lng: avgLng,
        visits: groupVisits,
      });
    }

    return clusters;
  }, [positionedVisits]);

  const positionedVisitsRef = useRef(positionedVisits);
  positionedVisitsRef.current = positionedVisits;
  const branchGroupsRef = useRef(branchGroups);
  branchGroupsRef.current = branchGroups;
  const isBranchSummaryModeRef = useRef(isBranchSummaryMode);
  isBranchSummaryModeRef.current = isBranchSummaryMode;

  function fitMapToCurrentView(map: L.Map, animate = false) {
    // Guard: Leaflet flyTo/fitBounds throws Invalid LatLng (NaN, NaN) on hidden 0x0 containers
    if (!hasUsableMapSize(map)) {
      return;
    }

    if (isBranchSummaryModeRef.current) {
      const groups = branchGroupsRef.current.filter((g) => isValidLatLng(g.centerLat, g.centerLng));
      if (groups.length === 0) {
        map.setView(DEFAULT_CENTER, 5, { animate: false });
        return;
      }
      if (groups.length === 1) {
        const target: [number, number] = [groups[0].centerLat, groups[0].centerLng];
        if (animate) map.flyTo(target, 11, { duration: 0.5 });
        else map.setView(target, 11, { animate: false });
        return;
      }
      const bounds = L.latLngBounds(groups.map((g) => [g.centerLat, g.centerLng] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 11, animate });
      } else {
        map.setView(DEFAULT_CENTER, 5, { animate: false });
      }
      return;
    }

    const points = positionedVisitsRef.current.filter((v) => isValidLatLng(v.displayLat, v.displayLng));
    if (points.length === 0) {
      map.setView(DEFAULT_CENTER, 5, { animate: false });
      return;
    }
    if (points.length === 1) {
      const target: [number, number] = [points[0].displayLat, points[0].displayLng];
      if (animate) map.flyTo(target, 13, { duration: 0.5 });
      else map.setView(target, 13, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(points.map((v) => [v.displayLat, v.displayLng] as [number, number]));
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 13, animate });
    } else {
      map.setView(DEFAULT_CENTER, 5, { animate: false });
    }
  }

  // Reset selection to null whenever filters or date range change (never auto-select first card)
  useEffect(() => {
    setSelectedId(null);
    setMobileSheetVisit(null);
  }, [statusFilter, selectedBranch, selectedRm, startDate, endDate, isBranchSummaryMode]);

  // Clear selectedId if it no longer exists in positionedVisits
  useEffect(() => {
    if (!selectedId) return;
    if (isBranchSummaryMode || !positionedVisits.some((v) => v.id === selectedId)) {
      setSelectedId(null);
    }
  }, [isBranchSummaryMode, positionedVisits, selectedId]);

  const selectedVisit = useMemo(
    () =>
      isBranchSummaryMode || !selectedId
        ? null
        : positionedVisits.find((v) => v.id === selectedId) || null,
    [isBranchSummaryMode, positionedVisits, selectedId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapInstanceRef.current) return;

    const map = L.map(el, {
      center: DEFAULT_CENTER,
      zoom: 12,
      scrollWheelZoom: false,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = group;

    let wasZeroSize = el.clientWidth === 0 || el.clientHeight === 0;
    const resizeObserver = new ResizeObserver(() => {
      if (!mapInstanceRef.current) return;
      const hasSize = el.clientWidth > 0 && el.clientHeight > 0;
      if (hasSize) {
        mapInstanceRef.current.invalidateSize();
        if (wasZeroSize) {
          wasZeroSize = false;
          fitMapToCurrentView(mapInstanceRef.current, false);
        }
      } else {
        wasZeroSize = true;
      }
    });
    resizeObserver.observe(el);

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
      fitMapToCurrentView(map, false);
    }, 150);

    return () => {
      resizeObserver.disconnect();
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      markerByIdRef.current.clear();
    };
  }, []);

  // Re-invalidate Leaflet size when switching Desktop <-> Mobile breakpoint
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (!isDesktop) {
      map.closePopup();
    }
    const t = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(t);
  }, [isDesktop]);

  // Sync markers whenever filtered points, branch summary mode, selection, or viewport mode changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerByIdRef.current.clear();

    if (isBranchSummaryMode) {
      branchGroups.forEach((bg) => {
        if (!isValidLatLng(bg.centerLat, bg.centerLng)) return;
        const marker = L.marker([bg.centerLat, bg.centerLng], {
          icon: createBranchSummaryPinIcon(bg),
          zIndexOffset: 300,
        });
        marker.on('click', () => {
          setSelectedBranch(bg.branchId);
          setSelectedRm('ALL');
        });
        marker.addTo(layer);
      });
      return;
    }

    visitClusters.forEach((cluster) => {
      if (!isValidLatLng(cluster.lat, cluster.lng)) return;
      const isMulti = cluster.visits.length > 1;
      const hasSelected = cluster.visits.some((item) => item.id === selectedId);
      const single = cluster.visits[0];
      const marker = L.marker([cluster.lat, cluster.lng], {
        icon: isMulti
          ? createClusterPinIcon(cluster.visits, hasSelected)
          : createPinIcon(resolveVisitOutcome(single), hasSelected),
        zIndexOffset: hasSelected ? 500 : isMulti ? 300 : 0,
      });

      if (isDesktop) {
        marker.bindPopup(
          isMulti ? buildClusterPopupHtml(cluster) : buildDesktopPopupHtml(single),
          {
            maxWidth: 288,
            minWidth: 236,
            autoPanPadding: [24, 24],
          }
        );
        marker.on('popupopen', (evt) => {
          const popupEl = evt.popup.getElement();
          popupEl?.querySelectorAll<HTMLButtonElement>('[data-open-lead-id]').forEach((btn) => {
            const targetLeadId = btn.getAttribute('data-open-lead-id');
            if (targetLeadId) {
              btn.onclick = () => onOpenLeadRef.current(targetLeadId);
            }
          });
        });
      }

      marker.on('click', () => {
        if (isDesktop) {
          pendingPopupVisitIdRef.current = single.id;
        }
        setSelectedId(single.id);
        if (!isDesktop && hasUsableMapSize(map) && isValidLatLng(cluster.lat, cluster.lng)) {
          map.closePopup();
          map.flyTo([cluster.lat, cluster.lng], Math.max(map.getZoom(), 15), {
            animate: true,
            duration: 0.6,
          });
          setMobileSheetVisit(single);
        }
      });

      marker.addTo(layer);
      cluster.visits.forEach((item) => markerByIdRef.current.set(item.id, marker));
    });

    if (isDesktop && pendingPopupVisitIdRef.current) {
      const targetId = pendingPopupVisitIdRef.current;
      pendingPopupVisitIdRef.current = null;
      const targetMarker = markerByIdRef.current.get(targetId);
      if (targetMarker) {
        window.setTimeout(() => {
          if (mapInstanceRef.current && markersLayerRef.current?.hasLayer(targetMarker)) {
            targetMarker.openPopup();
          }
        }, 80);
      }
    }
  }, [isBranchSummaryMode, branchGroups, visitClusters, selectedId, isDesktop]);

  // Fit bounds automatically whenever filtered view changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    fitMapToCurrentView(map, true);
  }, [isBranchSummaryMode, branchGroups, positionedVisits]);

  // Close Mobile bottom sheet on Escape or when switching to Desktop
  useEffect(() => {
    if (!mobileSheetVisit) return;
    if (isDesktop) {
      setMobileSheetVisit(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetVisit(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetVisit, isDesktop]);

  function handleSelectBranch(branchId: string) {
    setSelectedBranch(branchId);
    setSelectedRm('ALL');
    setMobileSheetVisit(null);
  }

  function handleResetBounds() {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.closePopup();
    fitMapToCurrentView(map, true);
  }

  function handleVisitCardClick(v: VisitMapPoint) {
    const isSameSelection = selectedId === v.id;
    setSelectedId(v.id);
    const map = mapInstanceRef.current;
    if (map && hasUsableMapSize(map) && isValidLatLng(v.lat, v.lng)) {
      map.closePopup();
      map.flyTo([v.lat, v.lng], Math.max(map.getZoom(), 15), {
        animate: true,
        duration: 0.65,
      });
    }
    if (isDesktop) {
      if (isSameSelection) {
        const targetMarker = markerByIdRef.current.get(v.id);
        if (targetMarker) {
          window.setTimeout(() => {
            if (mapInstanceRef.current && markersLayerRef.current?.hasLayer(targetMarker)) {
              targetMarker.openPopup();
            }
          }, 80);
        }
      } else {
        pendingPopupVisitIdRef.current = v.id;
      }
    } else {
      setMobileSheetVisit(v);
    }
  }

  const activeBranchMeta = useMemo(
    () => allBranchOptions.find((b) => b.branchId === selectedBranch) || null,
    [allBranchOptions, selectedBranch]
  );

  return (
    <section ref={mapSectionRef} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
      {/* Header + Status Filter (Semua | Pending | Closed Won | Closed Lost) + Branch/RM Cascading Filter */}
      <div className="p-4 lg:px-5 lg:py-4 border-b border-[#F3F4F6] flex flex-col gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4 text-[#5B2C91]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
              <h2 className="text-[15px] font-bold text-[#111827] leading-snug">Peta Sebaran Kunjungan RM</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[12px] lg:text-[10.5px] font-semibold text-[#5B2C91] tabular-nums whitespace-nowrap">
                {filteredVisits.length} kunjungan
              </span>
            </div>
            {rangeLabel && (
              <p className="lg:hidden text-[11.5px] text-[#6B7280] leading-snug mt-0.5 tabular-nums">
                {rangeLabel}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center lg:justify-between xl:flex-nowrap gap-2 lg:gap-3 min-w-0">
          {/* Status Filter Buttons: Mobile 1 baris horizontal scrollable chips; Desktop inline-flex */}
          <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5 -mx-1 px-1 lg:mx-0 lg:px-0 lg:pb-0 lg:overflow-visible lg:inline-flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(
              [
                { key: 'ALL', label: 'Semua', count: statusCounts.all },
                { key: 'PENDING', label: 'Pending', count: statusCounts.pending },
                { key: 'CLOSED_WON', label: 'Closed Won', count: statusCounts.closedWon },
                { key: 'CLOSED_LOST', label: 'Closed Lost', count: statusCounts.closedLost },
              ] as const
            ).map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  className={`min-h-[38px] lg:min-h-0 lg:h-[34px] px-2.5 lg:px-3 rounded-lg text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors tabular-nums whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#5B2C91] hover:bg-[#4A1E7A] text-white shadow-sm'
                      : 'bg-white border border-[#D1D5DB] text-[#374151] hover:bg-[#F9FAFB]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10.5px] lg:text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-[#F3F4F6] text-[#4B5563]'
                    }`}
                  >
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 lg:ml-auto lg:shrink-0">
            {/* Multi-Branch (RH / HQ) Dropdown: Semua Cabang / BM */}
            {effectiveMultiBranch && (
              <select
                aria-label="Filter kunjungan per Cabang atau BM"
                value={selectedBranch}
                onChange={(e) => handleSelectBranch(e.target.value)}
                className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-3 lg:px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[13.5px] lg:text-[12px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none w-full sm:w-auto sm:max-w-[220px]"
              >
                <option value="ALL">Semua Cabang / BM ({allBranchOptions.length})</option>
                {allBranchOptions.map((b) => (
                  <option key={b.branchId} value={b.branchId}>
                    {b.branchName}
                    {b.bmName ? ` — ${b.bmName}` : ''}
                  </option>
                ))}
              </select>
            )}

            {/* RM Filter Dropdown */}
            <select
              aria-label="Filter kunjungan per RM"
              value={selectedRm}
              onChange={(e) => setSelectedRm(e.target.value)}
              className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-3 lg:px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[13.5px] lg:text-[12px] font-medium text-[#111827] focus:border-[#5B2C91] focus:outline-none w-full sm:w-auto sm:max-w-[205px]"
            >
              <option value="ALL">Semua RM ({allRmOptions.length})</option>
              {allRmOptions.map((rm) => (
                <option key={rm.nik} value={rm.nik}>
                  {rm.name} ({rm.nik})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleResetBounds}
              title="Pusatkan ulang tampilan peta ke semua titik kunjungan"
              className="min-h-[44px] lg:min-h-0 lg:h-[34px] px-3.5 lg:px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13.5px] lg:text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <LocateFixed className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0 text-white" />
              <span>Pusatkan</span>
            </button>
          </div>
        </div>
      </div>

      {/* Map + Synchronized Sidebar / Mobile Detail Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Leaflet Map Canvas (isolated z-0 so it stays beneath sticky header & mobile drawer) */}
        <div className="lg:col-span-8 relative z-0 isolate border-b lg:border-b-0 lg:border-r border-[#E5E7EB] bg-[#F3F4F6]">
          <div ref={mapContainerRef} className="mdirect-leaflet w-full h-[260px] sm:h-[320px] lg:h-[400px]" />

          {/* Compact Legend Overlay */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] bg-white/95 border border-[#E5E7EB] rounded-lg px-2.5 py-1.5 shadow-sm flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#374151]">
            {isBranchSummaryMode ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#5B2C91]" />
                Pin Ringkas Cabang / BM (Klik untuk Zoom Detail RM)
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" />
                  Closed Won
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#6B7280]" />
                  Closed Lost
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C59B48]" />
                  Pending
                </span>
              </>
            )}
          </div>

          {!loading && filteredVisits.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center p-4 bg-white/75 backdrop-blur-[1px]">
              <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3 text-center max-w-[320px] shadow-sm">
                <div className="text-[13px] font-bold text-[#111827]">
                  Belum Ada Titik Visit Pending / Closed
                </div>
                <div className="text-[11.5px] text-[#6B7280] mt-1">
                  Perluas rentang tanggal di bagian atas Dashboard atau ubah filter status/RM untuk melihat kunjungan geotag.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Synchronized Sidebar: Branch Summary (RH/HQ Semua Cabang) OR Detailed RM Visit List (Mobile: ikut gulir halaman; Desktop: scroll internal 400px) */}
        <div className="lg:col-span-4 flex flex-col bg-[#FAFAFC] lg:h-[400px]">
          <div className="px-4 py-2.5 bg-white border-b border-[#E5E7EB] flex items-center justify-between gap-2 shrink-0">
            {isBranchSummaryMode ? (
              <>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#374151]">
                  Ringkasan Cabang / BM
                </span>
                <span className="text-[11px] font-semibold text-[#5B2C91] tabular-nums">
                  {branchGroups.length} cabang
                </span>
              </>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                {effectiveMultiBranch && selectedBranch !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => handleSelectBranch('ALL')}
                    className="h-[26px] px-2 rounded-md bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Cabang</span>
                  </button>
                )}
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#374151] truncate">
                  {activeBranchMeta ? activeBranchMeta.branchName : 'Daftar Kunjungan'}
                </span>
              </div>
            )}
          </div>

          <div className="p-3 space-y-2.5 lg:overflow-y-auto lg:flex-1">
            {loading ? (
              <div className="py-8 text-center text-[12px] text-[#6B7280]">Memuat titik kunjungan RM...</div>
            ) : isBranchSummaryMode ? (
              branchGroups.length === 0 ? (
                <div className="py-8 px-3 text-center text-[12px] text-[#6B7280]">
                  Belum ada cabang dengan kunjungan pada rentang tanggal aktif.
                </div>
              ) : (
                branchGroups.map((bg) => (
                  <div
                    key={bg.branchId}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectBranch(bg.branchId)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectBranch(bg.branchId);
                      }
                    }}
                    className="w-full text-left rounded-[10px] border border-[#E5E7EB] hover:border-[#5B2C91] bg-white p-3.5 transition-all cursor-pointer space-y-2.5 shadow-[0_1px_2px_rgba(17,24,39,0.03)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] flex items-center justify-center shrink-0 mt-0.5">
                          <Building2 className="w-4 h-4 text-[#5B2C91]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-bold text-[#111827] leading-snug truncate">
                            {bg.branchName}
                          </div>
                          <div className="text-[11.5px] text-[#6B7280] truncate mt-0.5">
                            {bg.bmName ? `BM: ${bg.bmName}` : bg.region || 'Cabang Bank Muamalat'}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] text-[11px] font-bold tabular-nums shrink-0">
                        {bg.totalCount} lokasi
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF9EC] border border-[#E7C983] text-[#92610B]">
                        Pending: {bg.pendingCount}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669]">
                        Won: {bg.closedWonCount}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] border border-[#D1D5DB] text-[#6B7280]">
                        Lost: {bg.closedLostCount}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-[#F3F4F6] flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[#111827] tabular-nums">
                        {formatIDR(bg.totalAmount)}
                      </span>
                      <span className="text-[11.5px] font-semibold text-[#5B2C91] inline-flex items-center gap-1">
                        <span>Detail Pin RM</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                ))
              )
            ) : positionedVisits.length === 0 ? (
              <div className="py-8 px-3 text-center text-[12px] text-[#6B7280]">
                Belum ada kunjungan pada filter yang dipilih.
              </div>
            ) : (
              positionedVisits.map((v) => {
                const isSelected = v.id === selectedVisit?.id;
                const shortStreet = formatShortStreetAddress(v.visitLocation);
                const vis = getOutcomeDisplay(resolveVisitOutcome(v));
                return (
                  <div
                    key={v.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleVisitCardClick(v)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleVisitCardClick(v);
                      }
                    }}
                    className={`w-full text-left rounded-[10px] border p-3 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#5B2C91]/25 ${
                      isSelected
                        ? 'bg-[#FAF8FD] border-[#5B2C91] shadow-sm'
                        : 'bg-white border-[#E5E7EB] hover:border-[#C4B5FD]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {v.photoPath && (
                        <img
                          src={v.photoPath}
                          onLoad={(e) => { e.currentTarget.style.display = ''; }}
                          alt={v.rmName}
                          className="w-11 h-11 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                          onError={(e) => {
                            if (!refreshPhoto(v.photoPath)) e.currentTarget.style.display = 'none';
                          }}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="text-[14px] lg:text-[12.5px] font-bold text-[#111827] leading-snug truncate">
                            {v.rmName || v.rmNik}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] lg:text-[9.5px] font-semibold shrink-0 whitespace-nowrap ${vis.badgeClass}`}
                          >
                            {vis.label}
                          </span>
                        </div>
                        <div className="text-[12.5px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-0.5 truncate">
                          {formatVisitSubtext(v)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5 text-[12.5px] lg:text-[11px] text-[#374151]">
                      <MapPin className="w-3.5 h-3.5 text-[#5B2C91] shrink-0" />
                      <span className="truncate font-medium">{shortStreet}</span>
                    </div>

                    <div className="mt-2 pt-2 border-t border-[#F3F4F6] flex items-center justify-between gap-2 text-[12px] lg:text-[10.5px]">
                      <div className="flex items-center gap-2 text-[#6B7280] min-w-0">
                        <span className="truncate tabular-nums">{formatDateTimeID(v.visitedAt)}</span>
                        {v.photoPath && (
                          <span className="inline-flex items-center gap-0.5 text-[#5B2C91] font-semibold shrink-0">
                            <ImageIcon className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                            <span>Foto</span>
                          </span>
                        )}
                      </div>
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <a
                          href={`https://www.google.com/maps?q=${v.lat},${v.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label={`Buka lokasi ${v.rmName} di Google Maps`}
                          title="Buka di Google Maps"
                          className="w-8 h-8 lg:w-7 lg:h-7 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white inline-flex items-center justify-center shrink-0 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenLead(v.leadId);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          className="h-8 lg:h-7 px-2.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] lg:text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <span>Detail</span>
                          <ArrowRight className="w-3 h-3 shrink-0" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Mobile Bottom Sheet Detail Kunjungan (z-50 di atas bottom nav z-30, aman dari safe-area) */}
      {!isBranchSummaryMode && mobileSheetVisit && (() => {
        const sheetVis = getOutcomeDisplay(resolveVisitOutcome(mobileSheetVisit));
        const sheetStreet = formatShortStreetAddress(mobileSheetVisit.visitLocation);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detail kunjungan RM"
            className="fixed inset-0 z-50 lg:hidden flex items-end justify-center"
          >
            <div
              className="fixed inset-0 bg-black/45"
              onClick={() => setMobileSheetVisit(null)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-lg bg-white rounded-t-2xl border-t border-[#E5E7EB] shadow-2xl max-h-[85vh] overflow-y-auto px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3.5">
              <div className="w-10 h-1 rounded-full bg-[#D1D5DB] mx-auto" aria-hidden="true" />

              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-bold text-[#111827] leading-snug inline-flex items-center gap-1.5">
                      <UserIcon className="w-4 h-4 text-[#5B2C91] shrink-0" />
                      <span>{mobileSheetVisit.rmName || mobileSheetVisit.rmNik}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 whitespace-nowrap ${sheetVis.badgeClass}`}
                    >
                      {sheetVis.label}
                    </span>
                  </div>
                  <div className="text-[12.5px] text-[#4B5563] mt-1 leading-snug break-words">
                    {formatVisitSubtext(mobileSheetVisit)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheetVisit(null)}
                  aria-label="Tutup detail kunjungan"
                  className="w-8 h-8 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#6B7280] hover:text-[#111827] inline-flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {mobileSheetVisit.photoPath && (
                <div className="rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F9FAFB]">
                  <img
                    src={mobileSheetVisit.photoPath}
                    onLoad={(e) => {
                      if (e.currentTarget.parentElement) e.currentTarget.parentElement.style.display = '';
                    }}
                    alt={`Foto bukti visit ${mobileSheetVisit.rmName}`}
                    className="w-full h-[170px] object-cover"
                    onError={(e) => {
                      if (!refreshPhoto(mobileSheetVisit.photoPath)) {
                        (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
                      }
                    }}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#FAF8FD] border border-[#EDE9FE]">
                <div>
                  <div className="text-[11px] font-medium text-[#6B7280]">Nilai Lead</div>
                  <div className="text-[14px] font-bold text-[#111827] tabular-nums mt-0.5">
                    {formatIDR(mobileSheetVisit.amount)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-[#6B7280]">Waktu Visit</div>
                  <div className="text-[12.5px] font-semibold text-[#374151] tabular-nums mt-0.5 inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#5B2C91] shrink-0" />
                    <span>{formatDateTimeID(mobileSheetVisit.visitedAt)}</span>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-[#5B2C91] shrink-0 mt-0.5" />
                  <span className="text-[13px] font-medium text-[#374151] leading-snug break-words">
                    {sheetStreet}
                  </span>
                </div>
                <a
                  href={`https://www.google.com/maps?q=${mobileSheetVisit.lat},${mobileSheetVisit.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                  aria-label={`Buka lokasi ${mobileSheetVisit.rmName} di Google Maps`}
                  title="Buka di Google Maps"
                  className="w-9 h-9 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white inline-flex items-center justify-center shrink-0 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              <button
                type="button"
                onClick={() => {
                  const targetLeadId = mobileSheetVisit.leadId;
                  setMobileSheetVisit(null);
                  onOpenLead(targetLeadId);
                }}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Buka Detail Lead</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
