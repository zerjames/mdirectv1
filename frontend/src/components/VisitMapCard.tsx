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
} from 'lucide-react';
import { formatDateTimeID, formatIDR } from '../api';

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

type StatusFilter = 'ALL' | 'Pending' | 'Closed';

interface BranchSummaryGroup {
  branchId: string;
  branchName: string;
  bmName: string | null;
  region: string | null;
  pendingCount: number;
  closedCount: number;
  totalCount: number;
  totalAmount: number;
  centerLat: number;
  centerLng: number;
  visits: VisitMapPoint[];
}

const RAW_COORD_REGEX = /\(?\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\s*\)?/g;
const DEFAULT_CENTER: [number, number] = [-6.22497, 106.83081]; // Jakarta Selatan (Muamalat Tower area)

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

function createPinIcon(status: string, isSelected: boolean): L.DivIcon {
  const isPending = status.toLowerCase() === 'pending';
  const fill = isPending ? '#C59B48' : '#5B2C91';
  const halo = isSelected ? (isPending ? 'rgba(197,155,72,0.28)' : 'rgba(91,44,145,0.26)') : 'transparent';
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

function buildDesktopPopupHtml(v: VisitMapPoint): string {
  const safeName = escapeHtml(v.clientName);
  const safeRm = escapeHtml(`${v.rmName} (${v.rmNik})`);
  const safeBranch = v.branchName ? escapeHtml(v.branchName) : '';
  const safeLoc = escapeHtml(sanitizeLocationDisplay(v.visitLocation));
  const safeActivity = escapeHtml(`${v.activityType} — ${v.activityResult}`);
  const safeTime = escapeHtml(formatDateTimeID(v.visitedAt));
  const safeAmount = escapeHtml(formatIDR(v.amount));
  const safeStatus = escapeHtml(v.status);
  const mapsHref = `https://www.google.com/maps?q=${encodeURIComponent(`${v.lat},${v.lng}`)}`;

  const statusColors =
    v.status.toLowerCase() === 'closed'
      ? 'background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;'
      : 'background:#FEF9EC;color:#92610B;border:1px solid #E7C983;';

  const photoHtml = v.photoPath
    ? `
      <div style="margin-top:8px;border-radius:8px;overflow:hidden;border:1px solid #E5E7EB;background:#F9FAFB;">
        <img src="${escapeHtml(v.photoPath)}" alt="Foto visit ${safeName}" style="width:100%;height:96px;object-fit:cover;display:block;" onerror="this.parentElement.style.display='none';" />
      </div>
    `
    : '';

  return `
    <div style="font-family:Inter,system-ui,sans-serif;color:#111827;">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:700;line-height:1.3;color:#111827;">${safeName}</div>
          <div style="font-size:11px;color:#6B7280;margin-top:2px;">${safeRm}${safeBranch ? ` · ${safeBranch}` : ''}</div>
        </div>
        <span style="font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px;white-space:nowrap;${statusColors}">${safeStatus}</span>
      </div>
      <div style="margin-top:7px;padding:6px 8px;border-radius:7px;background:#FAF8FD;border:1px solid #EDE9FE;font-size:11px;line-height:1.35;color:#374151;font-weight:500;">
        ${safeLoc}
      </div>
      <div style="margin-top:6px;font-size:10.5px;color:#6B7280;">
        <div style="font-weight:600;color:#374151;">${safeActivity}</div>
        <div style="margin-top:1px;">${safeTime} · <strong style="color:#111827;">${safeAmount}</strong></div>
      </div>
      ${photoHtml}
      <div style="margin-top:9px;padding-top:8px;border-top:1px solid #F3F4F6;display:flex;align-items:center;gap:6px;">
        <a href="${mapsHref}" target="_blank" rel="noreferrer" style="flex:1;height:30px;padding:0 8px;border-radius:7px;background:#5B2C91;color:#FFFFFF;font-size:11px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;">Google Maps</a>
        <button type="button" data-open-lead-id="${v.leadId}" style="flex:1;height:30px;padding:0 8px;border-radius:7px;background:#5B2C91;color:#FFFFFF;border:none;font-size:11px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;">Detail Lead</button>
      </div>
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
      if (s !== 'pending' && s !== 'closed') continue;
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
    let closed = 0;
    for (const v of scopeVisits) {
      if (v.status.toLowerCase() === 'pending') pending += 1;
      else if (v.status.toLowerCase() === 'closed') closed += 1;
    }
    return { all: scopeVisits.length, pending, closed };
  }, [scopeVisits]);

  const filteredVisits = useMemo(() => {
    if (statusFilter === 'ALL') return scopeVisits;
    const target = statusFilter.toLowerCase();
    return scopeVisits.filter((v) => v.status.toLowerCase() === target);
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
      let closedCount = 0;
      let totalAmount = 0;
      let sumLat = 0;
      let sumLng = 0;
      let validCoordCount = 0;
      for (const item of list) {
        const lat = parseValidCoord(item.lat, -90, 90);
        const lng = parseValidCoord(item.lng, -180, 180);
        if (lat === null || lng === null) continue;
        if (item.status.toLowerCase() === 'pending') pendingCount += 1;
        else closedCount += 1;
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
        closedCount,
        totalCount: validCoordCount,
        totalAmount,
        centerLat,
        centerLng,
        visits: list,
      });
    }
    return groups.sort((a, b) => b.totalCount - a.totalCount || a.branchName.localeCompare(b.branchName));
  }, [isBranchSummaryMode, filteredVisits, allBranchOptions]);

  // Apply gentle spider offset ONLY when multiple RM pins share almost identical coordinates
  const positionedVisits = useMemo(() => {
    const validVisits = filteredVisits.filter((v) => isValidLatLng(v.lat, v.lng));
    const groups: number[][] = [];
    const visitedIdx = new Set<number>();

    for (let i = 0; i < validVisits.length; i++) {
      if (visitedIdx.has(i)) continue;
      const cluster = [i];
      visitedIdx.add(i);
      for (let j = i + 1; j < validVisits.length; j++) {
        if (visitedIdx.has(j)) continue;
        const dLat = Math.abs(validVisits[i].lat - validVisits[j].lat);
        const dLng = Math.abs(validVisits[i].lng - validVisits[j].lng);
        if (dLat < 0.00018 && dLng < 0.00018) {
          cluster.push(j);
          visitedIdx.add(j);
        }
      }
      groups.push(cluster);
    }

    const displayCoords = new Map<string, [number, number]>();
    for (const cluster of groups) {
      if (cluster.length === 0) continue;
      if (cluster.length === 1) {
        const v = validVisits[cluster[0]];
        displayCoords.set(v.id, [v.lat, v.lng]);
      } else {
        const centerLat = cluster.reduce((s, idx) => s + validVisits[idx].lat, 0) / cluster.length;
        const centerLng = cluster.reduce((s, idx) => s + validVisits[idx].lng, 0) / cluster.length;
        const radius = 0.00022;
        cluster.forEach((idx, k) => {
          const angle = (2 * Math.PI * k) / cluster.length - Math.PI / 2;
          const v = validVisits[idx];
          const nextLat = Math.max(-90, Math.min(90, centerLat + Math.sin(angle) * radius));
          const nextLng = Math.max(-180, Math.min(180, centerLng + Math.cos(angle) * radius));
          if (isValidLatLng(nextLat, nextLng)) {
            displayCoords.set(v.id, [nextLat, nextLng]);
          } else {
            displayCoords.set(v.id, [v.lat, v.lng]);
          }
        });
      }
    }

    return validVisits
      .map((v) => {
        const [displayLat, displayLng] = displayCoords.get(v.id) || [v.lat, v.lng];
        return { ...v, displayLat, displayLng };
      })
      .filter((v) => isValidLatLng(v.displayLat, v.displayLng));
  }, [filteredVisits]);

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

  // Ensure selectedId stays valid when filters change
  useEffect(() => {
    if (isBranchSummaryMode || positionedVisits.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !positionedVisits.some((v) => v.id === selectedId)) {
      setSelectedId(positionedVisits[0].id);
    }
  }, [isBranchSummaryMode, positionedVisits, selectedId]);

  const selectedVisit = useMemo(
    () =>
      isBranchSummaryMode
        ? null
        : positionedVisits.find((v) => v.id === selectedId) || positionedVisits[0] || null,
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

    positionedVisits.forEach((v) => {
      if (!isValidLatLng(v.displayLat, v.displayLng)) return;
      const marker = L.marker([v.displayLat, v.displayLng], {
        icon: createPinIcon(v.status, v.id === selectedId),
        zIndexOffset: v.id === selectedId ? 500 : 0,
      });

      if (isDesktop) {
        marker.bindPopup(buildDesktopPopupHtml(v), {
          maxWidth: 272,
          minWidth: 230,
          autoPanPadding: [24, 24],
        });
        marker.on('popupopen', (evt) => {
          const popupEl = evt.popup.getElement();
          const btn = popupEl?.querySelector<HTMLButtonElement>('[data-open-lead-id]');
          if (btn) {
            btn.onclick = () => onOpenLeadRef.current(v.leadId);
          }
        });
      }

      marker.on('click', () => {
        setSelectedId(v.id);
        if (!isDesktop && hasUsableMapSize(map) && isValidLatLng(v.displayLat, v.displayLng)) {
          map.closePopup();
          map.panTo([v.displayLat, v.displayLng], { animate: true });
        }
      });

      marker.addTo(layer);
      markerByIdRef.current.set(v.id, marker);
    });
  }, [isBranchSummaryMode, branchGroups, positionedVisits, selectedId, isDesktop]);

  // Fit bounds automatically whenever filtered view changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    fitMapToCurrentView(map, true);
  }, [isBranchSummaryMode, branchGroups, positionedVisits]);

  function handleSelectFromList(visit: (typeof positionedVisits)[number]) {
    setSelectedId(visit.id);
    const map = mapInstanceRef.current;
    if (!map || !hasUsableMapSize(map) || !isValidLatLng(visit.displayLat, visit.displayLng)) return;
    map.flyTo([visit.displayLat, visit.displayLng], 13, { duration: 0.55 });
    if (isDesktop) {
      window.setTimeout(() => {
        const m = markerByIdRef.current.get(visit.id);
        m?.openPopup();
      }, 260);
    } else {
      map.closePopup();
      mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleSelectBranch(branchId: string) {
    setSelectedBranch(branchId);
    setSelectedRm('ALL');
  }

  function handleResetBounds() {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.closePopup();
    fitMapToCurrentView(map, true);
  }

  const statusBadgeClass = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'closed') return 'bg-emerald-50 border border-emerald-200 text-emerald-700';
    return 'bg-[#FEF9EC] border border-[#E7C983] text-[#92610B]';
  };

  const activeBranchMeta = useMemo(
    () => allBranchOptions.find((b) => b.branchId === selectedBranch) || null,
    [allBranchOptions, selectedBranch]
  );

  return (
    <section ref={mapSectionRef} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
      {/* Header + Status Filter (Semua | Pending | Closed) + Branch/RM Cascading Filter */}
      <div className="p-4 lg:px-5 lg:py-4 border-b border-[#F3F4F6] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] flex items-center justify-center shrink-0 mt-0.5">
            <MapPin className="w-4 h-4 text-[#5B2C91]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-bold text-[#111827]">Peta Sebaran Kunjungan RM</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] text-[12px] lg:text-[10.5px] font-semibold text-[#5B2C91] tabular-nums">
                {filteredVisits.length} Lokasi
              </span>
            </div>
            <p className="text-[12.5px] lg:text-[12px] text-[#6B7280] mt-0.5">
              Hanya Pending &amp; Closed (tanpa Open) · Sinkron range aktif ({rangeLabel})
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          {/* Status Filter Buttons: Semua | Pending | Closed (min-h-[44px] on Mobile for 35+ ergonomics) */}
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: 'Semua', count: statusCounts.all },
                { key: 'Pending', label: 'Pending', count: statusCounts.pending },
                { key: 'Closed', label: 'Closed', count: statusCounts.closed },
              ] as const
            ).map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  className={`min-h-[44px] lg:min-h-0 lg:h-[34px] px-2.5 lg:px-3 rounded-lg text-[13px] lg:text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors tabular-nums ${
                    active
                      ? 'bg-[#5B2C91] hover:bg-[#4A1E7A] text-white shadow-sm'
                      : 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91] hover:bg-[#EDE9FE]'
                  }`}
                >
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

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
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
              <LocateFixed className="w-4 h-4 lg:w-3.5 lg:h-3.5 shrink-0" />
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
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] bg-white/95 border border-[#E5E7EB] rounded-lg px-2.5 py-1.5 shadow-sm flex items-center gap-3 text-[11px] font-semibold text-[#374151]">
            {isBranchSummaryMode ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#5B2C91]" />
                Pin Ringkas Cabang / BM (Klik untuk Zoom Detail RM)
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#5B2C91]" />
                  Closed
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

        {/* Mobile Selected Visit Detail Card (shown cleanly BELOW map on < lg, only in RM detail mode) */}
        {!isBranchSummaryMode && selectedVisit && (
          <div className="lg:hidden p-4 bg-[#FAF8FD] border-b border-[#E5E7EB] space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[12px] font-bold uppercase tracking-wide text-[#5B2C91]">
                  Detail Kunjungan Terpilih
                </div>
                <div className="text-[15px] font-bold text-[#111827] mt-0.5 break-words">
                  {selectedVisit.clientName}
                </div>
                <div className="text-[13px] text-[#374151] flex items-center gap-1.5 mt-0.5">
                  <UserIcon className="w-4 h-4 text-[#5B2C91] shrink-0" />
                  <span className="truncate">
                    {selectedVisit.rmName} ({selectedVisit.rmNik})
                  </span>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[12px] font-semibold shrink-0 ${statusBadgeClass(
                  selectedVisit.status
                )}`}
              >
                {selectedVisit.status}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-white border border-[#DDD6FE] flex items-start gap-2 text-[13px] text-[#374151]">
              <MapPin className="w-4 h-4 text-[#5B2C91] shrink-0 mt-0.5" />
              <span className="leading-snug break-words font-medium">
                {sanitizeLocationDisplay(selectedVisit.visitLocation)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-[13px] text-[#4B5563]">
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <Calendar className="w-4 h-4 shrink-0" />
                <span className="truncate">{formatDateTimeID(selectedVisit.visitedAt)}</span>
              </span>
              <span className="font-bold text-[#111827] whitespace-nowrap tabular-nums">
                {formatIDR(selectedVisit.amount)}
              </span>
            </div>

            {selectedVisit.photoPath && (
              <div className="rounded-lg overflow-hidden border border-[#E5E7EB] bg-white">
                <img
                  src={selectedVisit.photoPath}
                  onLoad={(e) => { if (e.currentTarget.parentElement) e.currentTarget.parentElement.style.display = ''; }}
                  alt={`Foto bukti visit ${selectedVisit.clientName}`}
                  className="w-full h-[150px] object-cover"
                  onError={(e) => {
                    if (!refreshPhoto(selectedVisit.photoPath)) (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
                  }}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-0.5">
              <a
                href={`https://www.google.com/maps?q=${selectedVisit.lat},${selectedVisit.lng}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Google Maps</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
              <button
                type="button"
                onClick={() => onOpenLead(selectedVisit.leadId)}
                className="min-h-[44px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Detail Lead</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {/* Synchronized Sidebar: Branch Summary (RH/HQ Semua Cabang) OR Detailed RM Visit List */}
        <div className="lg:col-span-4 flex flex-col bg-[#FAFAFC] lg:h-[400px]">
          <div className="px-4 py-2.5 bg-white border-b border-[#E5E7EB] flex items-center justify-between gap-2 shrink-0">
            {isBranchSummaryMode ? (
              <>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#374151]">
                  Ringkasan Cabang / BM
                </span>
                <span className="text-[11px] font-semibold text-[#5B2C91] tabular-nums">
                  {branchGroups.length} cabang · {filteredVisits.length} titik
                </span>
              </>
            ) : (
              <>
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
                    {activeBranchMeta ? activeBranchMeta.branchName : 'Daftar Kunjungan Sinkron'}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-[#5B2C91] tabular-nums shrink-0">
                  {positionedVisits.length} titik (Pending &amp; Closed)
                </span>
              </>
            )}
          </div>

          <div className="p-3 space-y-2.5 overflow-y-auto flex-1 max-h-[360px] lg:max-h-none">
            {loading ? (
              <div className="py-8 text-center text-[12px] text-[#6B7280]">Memuat titik kunjungan RM...</div>
            ) : isBranchSummaryMode ? (
              branchGroups.length === 0 ? (
                <div className="py-8 px-3 text-center text-[12px] text-[#6B7280]">
                  Belum ada cabang dengan kunjungan Pending / Closed pada rentang tanggal aktif.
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
                      <span className="px-2 py-0.5 rounded-full bg-[#5B2C91] text-white text-[11px] font-bold tabular-nums shrink-0">
                        {bg.totalCount} titik
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF9EC] border border-[#E7C983] text-[#92610B]">
                        Pending: {bg.pendingCount}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                        Closed: {bg.closedCount}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-[#F3F4F6] flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[#111827] tabular-nums">
                        {formatIDR(bg.totalAmount)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectBranch(bg.branchId);
                        }}
                        className="min-h-[40px] lg:min-h-0 lg:h-[28px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] lg:text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <span>Detail Pin RM</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : positionedVisits.length === 0 ? (
              <div className="py-8 px-3 text-center text-[12px] text-[#6B7280]">
                Belum ada kunjungan Pending / Closed pada filter yang dipilih.
              </div>
            ) : (
              positionedVisits.map((v) => {
                const isSelected = v.id === selectedVisit?.id;
                const cleanLoc = sanitizeLocationDisplay(v.visitLocation);
                return (
                  <div
                    key={v.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectFromList(v)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectFromList(v);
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
                          alt={v.clientName}
                          className="w-11 h-11 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                          onError={(e) => {
                            if (!refreshPhoto(v.photoPath)) e.currentTarget.style.display = 'none';
                          }}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="text-[14px] lg:text-[12.5px] font-bold text-[#111827] leading-snug truncate">
                            {v.clientName}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11.5px] lg:text-[9.5px] font-semibold shrink-0 ${statusBadgeClass(
                              v.status
                            )}`}
                          >
                            {v.status}
                          </span>
                        </div>
                        <div className="text-[12.5px] lg:text-[11px] text-[#4B5563] lg:text-[#6B7280] mt-0.5 truncate">
                          {v.rmName} ({v.rmNik}) · {v.product}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-start gap-1.5 text-[13px] lg:text-[11px] text-[#374151] leading-snug">
                      <MapPin className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#5B2C91] shrink-0 mt-0.5" />
                      <span className="line-clamp-2 break-words font-medium">{cleanLoc}</span>
                    </div>

                    <div className="mt-2.5 pt-2.5 border-t border-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] lg:text-[10.5px]">
                      <div className="flex items-center gap-2 text-[#6B7280] min-w-0">
                        <span className="truncate">{formatDateTimeID(v.visitedAt)}</span>
                        {v.photoPath && (
                          <span className="inline-flex items-center gap-0.5 text-[#5B2C91] font-semibold shrink-0">
                            <ImageIcon className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                            <span>Foto</span>
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-1.5 shrink-0">
                        <a
                          href={`https://www.google.com/maps?q=${v.lat},${v.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="min-h-[44px] lg:min-h-0 lg:h-[26px] px-3 lg:px-2 rounded-lg lg:rounded-md bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] lg:text-[10.5px] font-semibold inline-flex items-center justify-center gap-1.5 lg:gap-1 transition-colors"
                        >
                          <span>Maps</span>
                          <ExternalLink className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenLead(v.leadId);
                          }}
                          className="min-h-[44px] lg:min-h-0 lg:h-[26px] px-3 lg:px-2 rounded-lg lg:rounded-md bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] lg:text-[10.5px] font-semibold inline-flex items-center justify-center gap-1.5 lg:gap-1 transition-colors"
                        >
                          <span>Detail</span>
                          <ArrowRight className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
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
    </section>
  );
}
