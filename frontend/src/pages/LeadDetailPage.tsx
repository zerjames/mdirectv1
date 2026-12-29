import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  Lock,
  MapPin,
  Upload,
  CheckCircle2,
  Activity,
  MessageSquare,
  Send,
  Image as ImageIcon,
  RefreshCw,
  ExternalLink,
  X,
} from 'lucide-react';
import {
  api,
  reportApiError,
  AssignableRm,
  Lead,
  LeadActivity,
  LeadComment,
  MasterData,
  PipelineEntry,
  User,
  formatDateID,
  formatDateTimeID,
  formatIDR,
} from '../api';
import { isLeadOverdue } from '../utils/leadPriority';
import { isClosedBySystemLead } from '../utils/leadOutcome';
import { getWibDateKey } from '../utils/checkInStorage';

const RAW_COORD_REGEX = /-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/;

function sanitizeVisitLocation(loc?: string | null): string {
  if (!loc) return 'Lokasi Visit Terverifikasi';
  const trimmed = loc.trim();
  if (!trimmed || RAW_COORD_REGEX.test(trimmed)) return 'Lokasi Visit Terverifikasi';
  return trimmed;
}

function getAgingDays(createdAt?: string | null): number {
  if (!createdAt) return 0;
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return 0;
  const now = new Date();
  const diff = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24));
  return diff >= 0 ? diff : 0;
}

interface LeadDetailPageProps {
  leadId: string;
  user?: User;
  onBack: () => void;
  onLeadLoaded?: (lead: Lead) => void;
  onUpdated?: () => void;
}

export function LeadDetailPage({ leadId, user, onBack, onLeadLoaded, onUpdated }: LeadDetailPageProps) {
  const [lead, setLead] = useState<Lead | null>(null);
  const mediaRefresh = useRef(new Map<string, number>());
  const [canEdit, setCanEdit] = useState(false);
  const [canReassign, setCanReassign] = useState(false);
  const [rmOptions, setRmOptions] = useState<AssignableRm[]>([]);
  const [loadingRms, setLoadingRms] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [targetRmId, setTargetRmId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [reassigning, setReassigning] = useState(false);
  const [reassignModalError, setReassignModalError] = useState('');
  const [reassignSuccessBanner, setReassignSuccessBanner] = useState('');
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [pipeline, setPipeline] = useState<PipelineEntry[]>([]);
  const [comments, setComments] = useState<LeadComment[]>([]);
  const [master, setMaster] = useState<MasterData>({
    activities: [],
    activityResults: [],
    segments: [],
    products: [],
    settings: {},
  });

  // Follow Up Form
  const [activityType, setActivityType] = useState('');
  const [activityResult, setActivityResult] = useState('');
  const [statusAfter, setStatusAfter] = useState<'Open' | 'Pending' | 'Closed'>('Pending');
  const [nextActionDate, setNextActionDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [visitLocation, setVisitLocation] = useState('');
  const [visitLat, setVisitLat] = useState<number | null>(null);
  const [visitLng, setVisitLng] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'locked' | 'error'>('idle');
  const [gpsError, setGpsError] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  async function detectGps() {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Browser tidak mendukung GPS. Isi alamat lokasi secara manual.');
      return;
    }
    setGpsStatus('loading');
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setVisitLat(lat);
        setVisitLng(lng);
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&namedetails=1`,
            { headers: { 'Accept-Language': 'id' } }
          );
          if (resp.ok) {
            const data = await resp.json();
            const addr = data.address || {};
            const poiName =
              data.name ||
              addr.building ||
              addr.office ||
              addr.amenity ||
              addr.commercial ||
              addr.shop ||
              addr.tourism ||
              addr.leisure ||
              '';
            const road = addr.road || addr.pedestrian || '';
            const area = addr.suburb || addr.village || addr.neighbourhood || '';
            const district = addr.city_district || '';
            const city = addr.city || addr.town || addr.county || '';
            const rawParts = [poiName, road, area, district, city].filter(Boolean);
            const uniqueParts = rawParts.filter(
              (v, i, arr) => arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === i
            );
            setVisitLocation(
              uniqueParts.length > 0 ? uniqueParts.join(', ') : data.display_name || 'Lokasi Visit Terverifikasi'
            );
          } else {
            setVisitLocation('Lokasi Visit Terverifikasi');
          }
        } catch {
          setVisitLocation('Lokasi Visit Terverifikasi');
        }
        setGpsStatus('locked');
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(
          err.code === 1
            ? 'Izin lokasi ditolak browser. Aktifkan izin lokasi di browser lalu klik Refresh GPS.'
            : 'Gagal mendeteksi GPS otomatis. Pastikan GPS aktif atau isi lokasi manual.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  async function load() {
    const res = await api.leadDetail(leadId);
    setLead(res.lead);
    setCanEdit(res.canEdit);
    setCanReassign(Boolean(res.canReassign));
    setActivities(res.activities);
    setPipeline(res.pipeline || []);
    setComments(res.comments);
    onLeadLoaded?.(res.lead);
  }

  useEffect(() => {
    setReassignModalOpen(false);
    setReassignModalError('');
    setReassignSuccessBanner('');
    setTargetRmId('');
    setReassignReason('');
    mediaRefresh.current.clear();
    load().catch(reportApiError);
    api.master().then(setMaster).catch(reportApiError);
  }, [leadId]);

  useEffect(() => {
    if (!reassignModalOpen) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape' && !reassigning) {
        setReassignModalOpen(false);
      }
    }
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [reassignModalOpen, reassigning]);

  const showReassignFeature = canReassign;

  useEffect(() => {
    if (!showReassignFeature) {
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
  }, [showReassignFeature]);

  const todayKey = getWibDateKey(new Date());
  const isClosed = Boolean(lead && (lead.status || '').trim().toLowerCase() === 'closed');
  const isSystemClosed = Boolean(lead && isClosedBySystemLead(lead));
  const isOverdue = Boolean(lead && isLeadOverdue(lead, todayKey));
  const isOverdueOrSystemClosed = isOverdue || isSystemClosed;
  const isLockedFollowUp = isClosed || isOverdueOrSystemClosed;
  const effectiveCanEdit = canEdit && !isLockedFollowUp;

  const selectedActivity = master.activities.find((a) => a.activityId === activityType);
  const selectedCategory =
    selectedActivity?.category || (selectedActivity?.requiresGeotag ? 'VISIT' : 'CALL');
  const isFaceToFace = selectedCategory === 'VISIT' || Boolean(selectedActivity?.requiresGeotag);

  useEffect(() => {
    if (effectiveCanEdit && isFaceToFace && gpsStatus === 'idle') {
      detectGps();
    }
  }, [effectiveCanEdit, isFaceToFace, gpsStatus]);

  function handleSelectPhoto(file: File | null) {
    if (file && (!file.size || file.size > 6 * 1024 * 1024 || !file.type.startsWith('image/') || file.type === 'image/svg+xml')) {
      setFeedback({ type: 'error', text: 'Pilih foto gambar yang didukung, maksimal 6 MB; SVG tidak didukung.' });
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhoto(file);
    setPhotoPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  function refreshExpiredPhoto(url: string) {
    const key = new URL(url, window.location.href).pathname;
    const previous = mediaRefresh.current.get(key);
    if (previous !== undefined && Date.now() - previous < 60_000) return;
    mediaRefresh.current.set(key, Date.now());
    load().catch(reportApiError);
  }

  async function handleFollowUp(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!effectiveCanEdit) {
      setFeedback({
        type: 'error',
        text: isOverdueOrSystemClosed
          ? 'Lead sudah melewati tenggat (Overdue / Closed By System) sehingga tidak dapat di-follow up lagi.'
          : 'Lead sudah selesai atau bersifat read-only sehingga tidak dapat di-follow up.',
      });
      return;
    }
    if (!activityType || !activityResult) {
      setFeedback({ type: 'error', text: 'Silakan pilih Activity dan Activity Result terlebih dahulu.' });
      return;
    }
    if (isFaceToFace && (!visitLocation.trim() || visitLat === null || visitLng === null)) {
      setFeedback({ type: 'error', text: 'Aktivitas tatap muka memerlukan koordinat GPS. Aktifkan lokasi lalu klik Refresh GPS.' });
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('activityType', activityType);
      fd.append('activityResult', activityResult);
      if (statusAfter === 'Pending' && nextActionDate) fd.append('nextActionDate', nextActionDate);
      fd.append('remarks', remarks);
      if (isFaceToFace && visitLocation) fd.append('visitLocation', visitLocation);
      if (isFaceToFace && visitLat !== null && visitLng !== null) {
        fd.append('visitLat', String(visitLat));
        fd.append('visitLng', String(visitLng));
      }
      if (isFaceToFace && photo) fd.append('photo', photo);
      await api.submitFollowUp(leadId, fd);
      setRemarks('');
      handleSelectPhoto(null);
      await load().catch(reportApiError);
      onUpdated?.();
      setFeedback({ type: 'success', text: 'Follow up berhasil disimpan dan tercatat pada Pipeline History.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Gagal menyimpan follow up.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    setSendingComment(true);
    try {
      await api.addComment(leadId, commentText.trim());
      setCommentText('');
      await load().catch(reportApiError);
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Gagal menyimpan komentar.' });
    } finally {
      setSendingComment(false);
    }
  }

  function openReassignModal() {
    setReassignModalError('');
    setTargetRmId('');
    setReassignReason('');
    setReassignModalOpen(true);
  }

  function closeReassignModal() {
    if (reassigning) return;
    setReassignModalOpen(false);
    setReassignModalError('');
  }

  async function handleReassign(e: React.FormEvent) {
    e.preventDefault();
    setReassignModalError('');
    if (!targetRmId) {
      setReassignModalError('Silakan pilih akun RM tujuan terlebih dahulu.');
      return;
    }
    setReassigning(true);
    try {
      const res = await api.reassignLead(leadId, {
        targetUserId: targetRmId,
        reason: reassignReason.trim() || undefined,
      });
      setTargetRmId('');
      setReassignReason('');
      setReassignModalOpen(false);
      await load().catch(reportApiError);
      onUpdated?.();
      setReassignSuccessBanner(
        `${res.message} Riwayat pemindahan otomatis tercatat pada Pipeline History.`
      );
    } catch (err: any) {
      setReassignModalError(err.message || 'Gagal memindahkan lead ke RM tujuan.');
    } finally {
      setReassigning(false);
    }
  }

  if (!lead) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-8 text-center text-[13px] text-[#6B7280]">
        Memuat detail nasabah...
      </div>
    );
  }

  const agingDays = getAgingDays(lead.createdAt);
  const selectableRms = rmOptions.filter((rm) => rm.userId !== lead.ownerUserId);

  return (
    <div className="space-y-4">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="h-[36px] sm:h-[34px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12px] font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali
          </button>

          {showReassignFeature && (
            <button
              type="button"
              onClick={openReassignModal}
              className="h-[36px] sm:h-[34px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[12px] font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Pindahkan Lead</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="px-2.5 py-1 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] font-semibold text-[#5B2C91]">
            Status: {lead.status}
          </span>
          {isOverdueOrSystemClosed && (
            <span className="px-2.5 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] font-semibold text-[#B91C1C]">
              {isSystemClosed ? 'Overdue · Closed By System' : 'Overdue (Lewat Tenggat)'}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-white border border-[#E5E7EB] font-medium text-[#374151]">
            Source: {lead.source}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white border border-[#E5E7EB] font-medium text-[#374151]">
            Aging: {agingDays} hari
          </span>
        </div>
      </div>

      {reassignSuccessBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-[10px] px-4 py-3 flex items-start justify-between gap-3 text-[12px] text-emerald-800 font-medium">
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span className="break-words">{reassignSuccessBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setReassignSuccessBanner('')}
            aria-label="Tutup notifikasi pemindahan lead"
            className="text-emerald-700 hover:text-emerald-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isOverdueOrSystemClosed ? (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-[10px] px-4 py-3 flex items-start sm:items-center gap-2.5 text-[12px] text-[#B91C1C] font-medium">
          <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Lead ini sudah melewati tenggat (Overdue / Closed By System) sehingga tidak dapat ditindaklanjuti (Follow Up) lagi. Anda tetap dapat melihat riwayat aktivitas dan komentar.
          </span>
        </div>
      ) : isClosed ? (
        <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-[10px] px-4 py-3 flex items-start sm:items-center gap-2.5 text-[12px] text-[#374151] font-medium">
          <Lock className="w-4 h-4 text-[#6B7280] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Lead ini sudah berstatus Closed sehingga form Follow Up dikunci. Anda tetap dapat melihat riwayat aktivitas dan komentar.
          </span>
        </div>
      ) : !effectiveCanEdit ? (
        <div className="bg-white border border-[#E5E7EB] rounded-[10px] px-4 py-3 flex items-start sm:items-center gap-2.5 text-[12px] text-[#374151] font-medium">
          <Lock className="w-4 h-4 text-[#5B2C91] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            {showReassignFeature
              ? 'Mode Supervisor: Data follow-up bersifat read-only. Gunakan tombol Pindahkan Lead untuk mengalihkan kepemilikan lead atau Leads Comment untuk arahan coaching.'
              : 'Mode Supervisor (Read-Only): Data leads & follow-up bersifat read-only. Gunakan Leads Comment untuk arahan coaching.'}
          </span>
        </div>
      ) : null}

      {/* 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_374px] gap-5 items-start">
        {/* Left Column */}
        <div className="space-y-5 min-w-0">
          {/* 1. Leads Data */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="h-[48px] px-4 lg:px-5 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wide text-[#111827]">1. LEADS DATA</span>
              <span className="text-[11px] text-[#6B7280] flex items-center gap-1 shrink-0">
                <Lock className="w-3 h-3" /> Identitas Terkunci
              </span>
            </div>
            <div className="p-4 lg:p-5 space-y-3.5 text-[13px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Expired Date (Due Date)</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center text-[#374151]">
                    {formatDateID(lead.dueDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Reference No</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center text-[#374151]">
                    {lead.referenceNo}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Client Name</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center font-semibold text-[#111827] truncate">
                    {lead.clientName}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Leads Type</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center text-[#374151]">
                    {lead.leadsType}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#6B7280] mb-1.5">Customer Category</div>
                <div className="flex flex-wrap gap-2">
                  {(master.customerCategories && master.customerCategories.length > 0
                    ? master.customerCategories.map((c) => c.name)
                    : ['Individu', 'Non Individu', 'Muamalat Prioritas']
                  ).map((cat) => {
                    const selected = lead.customerCategory.toLowerCase() === cat.toLowerCase();
                    return (
                      <div
                        key={cat}
                        className={`inline-flex items-center gap-2 h-[36px] px-3 rounded-lg border text-[12px] ${
                          selected
                            ? effectiveCanEdit
                              ? 'bg-[#FAF8FD] border-[#5B2C91] font-semibold text-[#111827]'
                              : 'bg-[#F9FAFB] border-[#D1D5DB] font-semibold text-[#374151]'
                            : 'bg-white border-[#E5E7EB] text-[#6B7280]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            selected
                              ? effectiveCanEdit
                                ? 'border-[#5B2C91]'
                                : 'border-[#6B7280]'
                              : 'border-[#D1D5DB]'
                          }`}
                        >
                          {selected && (
                            <span
                              className={`w-2 h-2 rounded-full ${effectiveCanEdit ? 'bg-[#5B2C91]' : 'bg-[#6B7280]'}`}
                            />
                          )}
                        </span>
                        <span>{cat}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Segment</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center text-[#374151]">
                    {lead.segment}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Product</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center text-[#374151]">
                    {lead.product}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Amount ({lead.currencyCode || 'IDR'})</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center font-semibold text-[#111827]">
                    {formatIDR(lead.amount, lead.currencyCode)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Pemilik Lead (RM)</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#FAF8FD] border border-[#DDD6FE] flex items-center font-semibold text-[#5B2C91] truncate">
                    {lead.ownerName ? `${lead.ownerName} (${lead.ownerNik})` : lead.ownerNik}
                  </div>
                </div>
              </div>

              {lead.remarks && (
                <div className="p-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[12px] text-[#4B5563]">
                  <div className="text-[11px] font-semibold text-[#374151] mb-0.5">Metadata / Initial Remarks</div>
                  {lead.remarks}
                </div>
              )}
            </div>
          </div>

          {/* 2. Latest Follow Up Data */}
          {isLockedFollowUp ? (
            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-4 lg:px-5 py-3 border-b border-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-[11px] font-bold tracking-wide text-[#111827]">2. LATEST FOLLOW UP DATA</span>
                <span className="text-[11px] font-semibold text-[#B91C1C] flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Follow Up Dikunci
                </span>
              </div>
              <div className="p-4 lg:p-5">
                <div
                  className={`p-3.5 rounded-lg border flex items-start gap-2.5 text-[12.5px] leading-relaxed ${
                    isOverdueOrSystemClosed
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                      : 'bg-[#F9FAFB] border-[#E5E7EB] text-[#374151]'
                  }`}
                >
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      isOverdueOrSystemClosed ? 'text-[#DC2626]' : 'text-[#6B7280]'
                    }`}
                  />
                  <div>
                    <div className="font-bold">
                      {isOverdueOrSystemClosed
                        ? 'Lead Sudah Lewat Tenggat (Overdue / Closed By System)'
                        : 'Lead Sudah Berstatus Closed'}
                    </div>
                    <p className="mt-1">
                      {isOverdueOrSystemClosed
                        ? 'Lead yang sudah melewati due date (Overdue) atau Closed By System tidak dapat ditindaklanjuti (Follow Up) lagi. Silakan gunakan Pipeline History dan Leads Comment untuk melihat riwayat.'
                        : 'Lead ini sudah selesai ditutup sehingga tidak dapat ditambahkan aktivitas Follow Up baru. Silakan tinjau Pipeline History dan Leads Comment untuk melihat riwayat.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
          <form onSubmit={handleFollowUp} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-4 lg:px-5 py-3 border-b border-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-[11px] font-bold tracking-wide text-[#111827]">2. LATEST FOLLOW UP DATA</span>
              <span className="text-[11px] text-[#6B7280]">Tatap muka wajib Upload Foto &amp; Geotag</span>
            </div>

            <div className="p-4 lg:p-5 space-y-4">
              {feedback && (
                <div
                  className={`p-3 rounded-lg border text-[12px] font-medium ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#374151] mb-1">Activity *</label>
                  <select
                    disabled={!effectiveCanEdit}
                    value={activityType}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setActivityType(nextId);
                      const nextAct = master.activities.find((a) => a.activityId === nextId);
                      if (!nextAct?.requiresGeotag) {
                        setVisitLocation('');
                        setVisitLat(null);
                        setVisitLng(null);
                        setGpsStatus('idle');
                        setGpsError('');
                        handleSelectPhoto(null);
                      }
                    }}
                    required
                    className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white disabled:bg-[#F9FAFB] disabled:text-[#6B7280] text-[13px] focus:border-[#5B2C91] focus:outline-none"
                  >
                    <option value="">-- Please select activity --</option>
                    {master.activities.map((a) => (
                      <option key={a.activityId} value={a.activityId}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  {selectedActivity && (
                    <div className="mt-1 text-[11px] font-medium text-[#6B7280]">
                      Kategori:{' '}
                      <span
                        className={
                          selectedCategory === 'VISIT'
                            ? 'text-[#9A6B1E] font-semibold'
                            : selectedCategory === 'CALL'
                            ? 'text-[#5B2C91] font-semibold'
                            : 'text-[#4B5563] font-semibold'
                        }
                      >
                        {selectedCategory === 'VISIT'
                          ? 'Visit / Tatap Muka (dihitung sebagai Visit, wajib Geotag)'
                          : selectedCategory === 'CALL'
                          ? 'Call (dihitung sebagai Call)'
                          : 'Aktivitas Lainnya (tidak dihitung Call/Visit)'}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#374151] mb-1">Activity Result *</label>
                  <select
                    disabled={!effectiveCanEdit}
                    value={activityResult}
                    onChange={(e) => {
                      const val = e.target.value;
                      setActivityResult(val);
                      const found = master.activityResults.find((r) => r.activityResultId === val);
                      if (found) setStatusAfter(found.status);
                    }}
                    required
                    className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white disabled:bg-[#F9FAFB] disabled:text-[#6B7280] text-[13px] focus:border-[#5B2C91] focus:outline-none"
                  >
                    <option value="">-- Please select activity result --</option>
                    {master.activityResults.map((r) => (
                      <option key={r.activityResultId} value={r.activityResultId}>
                        {r.name} - [ {r.status.toUpperCase()} ]
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {effectiveCanEdit && isFaceToFace && (
                <div className="p-3.5 lg:p-4 rounded-[10px] bg-[#FAFAFC] border border-[#E5E7EB] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[12px] font-semibold text-[#111827]">
                      <MapPin className="w-4 h-4 text-[#5B2C91] shrink-0" />
                      <span>Bukti Visit · Upload Foto &amp; Geotag</span>
                    </div>
                    <button
                      type="button"
                      onClick={detectGps}
                      disabled={gpsStatus === 'loading'}
                      className="h-[30px] px-3 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-[11px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60 transition-colors"
                    >
                      <RefreshCw className={`w-3 h-3 ${gpsStatus === 'loading' ? 'animate-spin' : ''}`} />
                      {gpsStatus === 'loading' ? 'Mendeteksi...' : 'Refresh GPS'}
                    </button>
                  </div>

                  {/* Geotagging Status Card (clean location name + Google Maps link, ZERO raw coordinates) */}
                  <div className="p-3 rounded-lg bg-white border border-[#E5E7EB] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[12px] font-semibold text-[#111827]">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            gpsStatus === 'locked'
                              ? 'bg-emerald-500'
                              : gpsStatus === 'loading'
                              ? 'bg-amber-500 animate-pulse'
                              : 'bg-gray-400'
                          }`}
                        />
                        <span>
                          {gpsStatus === 'locked'
                            ? 'Lokasi Visit Terkunci'
                            : gpsStatus === 'loading'
                            ? 'Mendeteksi lokasi GPS Anda...'
                            : 'Lokasi Belum Terdeteksi Otomatis'}
                        </span>
                      </div>
                      {visitLat !== null && visitLng !== null && (
                        <a
                          href={`https://www.google.com/maps?q=${visitLat},${visitLng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-medium text-[#5B2C91] hover:underline inline-flex items-center gap-1 shrink-0"
                        >
                          Google Maps <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {gpsError && <div className="text-[11px] text-amber-700">{gpsError}</div>}

                    <input
                      value={visitLocation}
                      onChange={(e) => setVisitLocation(e.target.value)}
                      placeholder="Nama gedung / jalan otomatis terisi dari GPS (atau ketik manual)..."
                      className="w-full h-[34px] px-2.5 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] focus:bg-white focus:border-[#5B2C91] focus:outline-none text-[12px] text-[#374151]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="h-[38px] px-3.5 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors">
                      <Upload className="w-4 h-4" />
                      Upload Foto Bukti Visit
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleSelectPhoto(e.target.files?.[0] || null)}
                      />
                    </label>
                    <span className="text-[11px] text-[#6B7280]">JPG / PNG maks. 6 MB · Tanpa watermark web</span>
                  </div>

                  {photo && (
                    <div className="p-2.5 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {photoPreviewUrl ? (
                          <img
                            src={photoPreviewUrl}
                            alt="Preview bukti visit"
                            className="w-12 h-12 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-[#FAF8FD] border border-[#E9D5FF] flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-[#5B2C91]" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#111827] truncate">{photo.name}</div>
                          <div className="text-[11px] text-[#6B7280]">
                            {(photo.size / 1024 / 1024).toFixed(2)} MB · Foto asli siap dikirim
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectPhoto(null)}
                        aria-label="Hapus foto"
                        className="p-1.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white shrink-0 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#374151] mb-1">
                    Status Setelah Follow Up
                  </label>
                  <input
                    disabled
                    value={activityResult ? statusAfter : '-'}
                    className="w-full h-[40px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[13px] font-semibold text-[#111827]"
                  />
                </div>
                {(statusAfter === 'Pending' || !effectiveCanEdit) && (
                  <div>
                    <label className="block text-[12px] font-medium text-[#374151] mb-1">
                      Next Action Date (Opsional)
                    </label>
                    <input
                      type="date"
                      disabled={!effectiveCanEdit}
                      value={nextActionDate}
                      onChange={(e) => setNextActionDate(e.target.value)}
                      className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] disabled:bg-[#F9FAFB] disabled:text-[#6B7280] text-[13px] focus:border-[#5B2C91] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1">Remarks</label>
                <textarea
                  rows={3}
                  disabled={!effectiveCanEdit}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Tuliskan detail produk, hasil kunjungan/telepon..."
                  className="w-full p-3 rounded-lg border border-[#D1D5DB] disabled:bg-[#F9FAFB] disabled:text-[#6B7280] text-[13px] focus:border-[#5B2C91] focus:outline-none"
                />
              </div>
            </div>

            {effectiveCanEdit && (
              <div className="px-4 lg:px-5 py-3.5 bg-[#FAFAFC] border-t border-[#F3F4F6]">
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[40px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold inline-flex items-center gap-2 disabled:opacity-60 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting ? 'Menyimpan...' : 'Submit Follow Up'}
                </button>
              </div>
            )}
          </form>
          )}
        </div>

        {/* Right Column: 3. Pipeline History (aligned with 1. Leads Data) + 4. Leads Comment */}
        <div className="space-y-5 min-w-0">
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col">
            <div className="h-[48px] px-4 lg:px-5 border-b border-[#F3F4F6] flex items-center justify-between gap-2 shrink-0 bg-white">
              <span className="flex items-center gap-2 min-w-0">
                <Activity className="w-4 h-4 text-[#5B2C91] shrink-0" />
                <span className="text-[11px] font-bold tracking-wide text-[#111827] truncate">
                  3. PIPELINE HISTORY
                </span>
              </span>
              {(pipeline.length > 0 || activities.length > 0) && (
                <span className="text-[11px] font-medium text-[#6B7280] tabular-nums shrink-0">
                  {pipeline.length > 0 ? pipeline.length : activities.length} entri
                </span>
              )}
            </div>
            <div className="max-h-[520px] lg:max-h-[580px] overflow-y-auto p-4 lg:p-5 pr-3 lg:pr-4 divide-y divide-[#F3F4F6]">
              {pipeline.length === 0 && activities.length === 0 ? (
                <div className="text-[12px] text-[#6B7280] text-center py-3">Belum ada riwayat pipeline.</div>
              ) : (
                (pipeline.length > 0
                  ? pipeline
                  : activities.map((a): PipelineEntry => ({
                      id: a.leadActivityId,
                      source: 'ACTIVITY',
                      title: a.activityType,
                      detail: a.activityResult,
                      statusAfter: a.statusAfter,
                      actorName: a.actorName || a.actorNik,
                      remarks: a.remarks,
                      nextActionDate: a.nextActionDate,
                      photoUrls: a.photoUrls || (a.visitPhotoPath ? [a.visitPhotoPath] : []),
                      visitPhotoPath: a.visitPhotoPath,
                      visitPhotoName: a.visitPhotoName,
                      visitLocation: a.visitLocation,
                      visitLat: a.visitLat,
                      visitLng: a.visitLng,
                      occurredAt: a.occurredAt || a.createdAt,
                      createdAt: a.createdAt,
                    }))
                ).map((a, idx, arr) => {
                  const isLatest = idx === arr.length - 1;
                  const photoUrls = a.photoUrls && a.photoUrls.length > 0 ? a.photoUrls : a.visitPhotoPath ? [a.visitPhotoPath] : [];
                  return (
                    <div key={`${a.source}-${a.id}`} className={idx === 0 ? 'pb-3.5' : 'py-3.5'}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="flex items-center gap-2 text-[11px] min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${isLatest ? 'bg-[#5B2C91]' : 'bg-[#D1D5DB]'}`}
                          />
                          <span className={`truncate ${isLatest ? 'font-semibold text-[#5B2C91]' : 'text-[#6B7280]'}`}>
                            {formatDateTimeID(a.occurredAt || a.createdAt)}
                          </span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                            isLatest
                              ? 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91]'
                              : 'bg-[#F3F4F6] text-[#374151]'
                          }`}
                        >
                          {a.statusAfter}
                        </span>
                      </div>
                      <div className="text-[13px] font-semibold text-[#111827]">
                        {a.title}
                        {a.detail ? ` — ${a.detail}` : ''}
                      </div>
                      {a.actorName && (
                        <div className="text-[11px] text-[#6B7280] mt-0.5">Oleh: {a.actorName}</div>
                      )}
                      {a.remarks && <p className="text-[12px] text-[#4B5563] mt-1">{a.remarks}</p>}
                      {a.nextActionDate && (
                        <div className="text-[11px] text-[#6B7280] mt-1">
                          Next action: {formatDateID(a.nextActionDate)}
                        </div>
                      )}
                      {photoUrls.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {photoUrls.map((url, pIdx) => (
                            <div
                              key={url}
                              className="p-2.5 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] flex items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={url}
                                  onError={() => refreshExpiredPhoto(url)}
                                  alt={a.visitPhotoName || `Foto Bukti Visit ${pIdx + 1}`}
                                  className="w-10 h-10 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-[12px] font-semibold text-[#111827] truncate">
                                    {photoUrls.length === 1
                                      ? a.visitPhotoName || 'Foto Bukti Visit'
                                      : `Foto Bukti Visit #${pIdx + 1}`}
                                  </div>
                                  <a
                                    href={url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[11px] font-medium text-[#5B2C91] hover:underline inline-flex items-center gap-1"
                                  >
                                    <span>Lihat foto penuh</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {(() => {
                        const hasCoords =
                          a.visitLat !== null &&
                          a.visitLat !== undefined &&
                          a.visitLng !== null &&
                          a.visitLng !== undefined;
                        const hasAddress = Boolean(a.visitLocation && a.visitLocation.trim());
                        if (!hasCoords && !hasAddress) return null;
                        const cleanLabel = sanitizeVisitLocation(a.visitLocation);
                        const mapsUrl = hasCoords
                          ? `https://www.google.com/maps?q=${a.visitLat},${a.visitLng}`
                          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              a.visitLocation!.trim()
                            )}`;
                        return (
                          <div className="mt-2 p-2 rounded-lg bg-[#FAF8FD] border border-[#EDE9FE] flex items-start justify-between gap-2 text-[11px]">
                            <div className="flex items-start gap-1.5 text-[#374151] min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-[#5B2C91] shrink-0 mt-0.5" />
                              <span className="break-words font-medium leading-snug">{cleanLabel}</span>
                            </div>
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] font-semibold text-[#5B2C91] hover:underline inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                            >
                              <span>Google Maps</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 4. Leads Comment */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="h-[48px] px-4 lg:px-5 border-b border-[#F3F4F6] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#5B2C91]" />
              <span className="text-[11px] font-bold tracking-wide text-[#111827]">4. LEADS COMMENT</span>
            </div>
            <div className="p-4 lg:p-5 space-y-3">
              <form onSubmit={handleComment} className="space-y-2.5">
                <textarea
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Tulis catatan atau arahan coaching..."
                  className="w-full p-2.5 rounded-lg border border-[#D1D5DB] text-[12px] focus:border-[#5B2C91] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingComment || !commentText.trim()}
                  className="w-full h-[38px] rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" /> {sendingComment ? 'Mengirim...' : 'Kirim Komentar'}
                </button>
              </form>

              <div className="space-y-2">
                {comments.length === 0 ? (
                  <div className="text-[12px] text-[#9CA3AF] text-center py-2">Belum ada komentar coaching.</div>
                ) : (
                  comments.map((c) => (
                    <div key={c.leadCommentId} className="p-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#111827] truncate">
                          {c.authorName} · {c.authorRole}
                        </span>
                        <span className="text-[#9CA3AF] shrink-0">{formatDateTimeID(c.createdAt)}</span>
                      </div>
                      <p className="text-[12px] text-[#4B5563]">{c.commentText}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Modal Pindahkan Lead ke RM Lain (Supervisor/BM only) */}
      {showReassignFeature && reassignModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reassign-lead-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={closeReassignModal}
        >
          <form
            onSubmit={handleReassign}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] max-h-[90dvh] overflow-y-auto bg-white border border-[#E5E7EB] rounded-xl shadow-xl"
          >
            <div className="h-[52px] px-5 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ArrowRightLeft className="w-4 h-4 text-[#5B2C91] shrink-0" />
                <span
                  id="reassign-lead-modal-title"
                  className="text-[13px] font-bold text-[#111827] truncate"
                >
                  Pindahkan Lead ke RM Lain
                </span>
              </div>
              <button
                type="button"
                onClick={closeReassignModal}
                disabled={reassigning}
                aria-label="Tutup modal"
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[12px] space-y-1">
                <div className="text-[11px] text-[#6B7280]">RM Pemilik Saat Ini</div>
                <div className="font-semibold text-[#111827] text-[13px] break-words">
                  {lead.ownerName ? `${lead.ownerName} (${lead.ownerNik})` : lead.ownerNik}
                  {lead.unitName ? ` · ${lead.unitName}` : ''}
                </div>
                <div className="text-[11.5px] text-[#6B7280] pt-0.5 truncate">
                  {lead.clientName} · {lead.product} · {formatIDR(lead.amount, lead.currencyCode)}
                </div>
              </div>

              {reassignModalError && (
                <div className="p-3 rounded-lg border bg-red-50 border-red-200 text-red-700 text-[12px] font-medium">
                  {reassignModalError}
                </div>
              )}

              <div>
                <label htmlFor="lead-detail-target-rm" className="block text-[12px] font-medium text-[#374151] mb-1">
                  RM Tujuan *
                </label>
                <select
                  id="lead-detail-target-rm"
                  value={targetRmId}
                  onChange={(e) => setTargetRmId(e.target.value)}
                  disabled={loadingRms || reassigning || selectableRms.length === 0}
                  required
                  className="w-full min-h-[42px] sm:min-h-0 sm:h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white disabled:bg-[#F9FAFB] disabled:text-[#6B7280] text-[13px] text-[#111827] focus:border-[#5B2C91] focus:outline-none"
                >
                  <option value="">
                    {loadingRms
                      ? 'Memuat daftar RM...'
                      : selectableRms.length === 0
                      ? 'Tidak ada akun RM tujuan lainnya'
                      : '-- Pilih akun RM tujuan --'}
                  </option>
                  {selectableRms.map((rm) => (
                    <option key={rm.userId} value={rm.userId}>
                      {rm.name} ({rm.salesAccount}){rm.unitName ? ` — ${rm.unitName}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lead-detail-reassign-reason" className="block text-[12px] font-medium text-[#374151] mb-1">
                  Alasan Pemindahan (Opsional)
                </label>
                <textarea
                  id="lead-detail-reassign-reason"
                  rows={3}
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  disabled={reassigning}
                  maxLength={500}
                  placeholder="Contoh: Penyesuaian beban kerja atau mutasi portofolio RM..."
                  className="w-full p-2.5 rounded-lg border border-[#D1D5DB] disabled:bg-[#F9FAFB] text-[12.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#5B2C91] focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#FAFAFC] border-t border-[#F3F4F6] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
              <button
                type="button"
                onClick={closeReassignModal}
                disabled={reassigning}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 sm:h-[38px] px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-[13px] font-semibold text-white disabled:opacity-60 transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={reassigning || !targetRmId || selectableRms.length === 0}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 sm:h-[38px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
              >
                <ArrowRightLeft className="w-4 h-4 shrink-0" />
                <span>{reassigning ? 'Memindahkan Lead...' : 'Pindahkan Lead'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

