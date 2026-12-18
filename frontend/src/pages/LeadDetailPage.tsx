import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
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
} from 'lucide-react';
import { api, Lead, LeadActivity, LeadComment, MasterData, formatDateID, formatDateTimeID, formatIDR } from '../api';

export function LeadDetailPage({ leadId, onBack }: { leadId: number; onBack: () => void }) {
  const [lead, setLead] = useState<Lead | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [activities, setActivities] = useState<LeadActivity[]>([]);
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
  const [commentText, setCommentText] = useState('');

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
            setVisitLocation('Lokasi Visit Terverifikasi (GPS)');
          }
        } catch {
          setVisitLocation('Lokasi Visit Terverifikasi (GPS)');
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
    setActivities(res.activities);
    setComments(res.comments);
  }

  useEffect(() => {
    load();
    api.master().then(setMaster).catch(() => {});
  }, [leadId]);

  const selectedActivity = master.activities.find((a) => a.name === activityType);
  const isFaceToFace = !!selectedActivity?.requiresGeotag;

  useEffect(() => {
    if (canEdit && isFaceToFace && gpsStatus === 'idle') {
      detectGps();
    }
  }, [canEdit, isFaceToFace]);

  async function handleFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!activityType || !activityResult) {
      alert('Silakan pilih Activity dan Activity Result terlebih dahulu.');
      return;
    }
    if (isFaceToFace && !visitLocation.trim()) {
      alert('Lokasi visit wajib terdeteksi atau diisi untuk aktivitas tatap muka.');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('activityType', activityType);
      fd.append('activityResult', activityResult);
      fd.append('statusAfter', statusAfter);
      if (nextActionDate) fd.append('nextActionDate', nextActionDate);
      fd.append('remarks', remarks);
      if (isFaceToFace && visitLocation) fd.append('visitLocation', visitLocation);
      if (isFaceToFace && visitLat !== null && visitLng !== null) {
        fd.append('visitLat', String(visitLat));
        fd.append('visitLng', String(visitLng));
      }
      if (isFaceToFace && photo) fd.append('photo', photo);
      await api.submitFollowUp(leadId, fd);
      setRemarks('');
      setPhoto(null);
      setPhotoPreviewUrl(null);
      await load();
      alert('Follow up berhasil disimpan!');
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    await api.addComment(leadId, commentText);
    setCommentText('');
    await load();
  }

  if (!lead) {
    return <div className="bg-white border border-[#E5E7EB] rounded-xl p-8 text-center text-[13px] text-[#6B7280]">Memuat detail nasabah...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Top Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-[34px] px-3 rounded-lg bg-white border border-[#D1D5DB] hover:bg-gray-50 text-[12px] font-medium text-[#374151] inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="px-2.5 py-1 rounded-full bg-[#FAF8FD] border border-[#DDD6FE] font-semibold text-[#5B2C91]">
            Status: {lead.status}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white border border-[#E5E7EB] font-medium text-[#374151]">
            Source: {lead.source}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white border border-[#E5E7EB] font-medium text-[#374151]">
            Due: {formatDateID(lead.dueDate)}
          </span>
        </div>
      </div>

      {!canEdit && (
        <div className="bg-white border border-[#E5E7EB] rounded-[10px] px-4 py-3 flex items-center gap-2.5 text-[12px] text-[#374151] font-medium">
          <Lock className="w-4 h-4 text-[#5B2C91] shrink-0" />
          Mode Supervisor (Read-Only): Data leads &amp; follow-up bersifat read-only. Gunakan Leads Comment untuk arahan
          coaching.
        </div>
      )}

      {/* 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_374px] gap-5 items-start">
        {/* Left Column */}
        <div className="space-y-5">
          {/* 1. Leads Data */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="h-[48px] px-5 border-b border-[#F3F4F6] flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wide text-[#111827]">1. LEADS DATA</span>
              <span className="text-[11px] text-[#6B7280] flex items-center gap-1">
                <Lock className="w-3 h-3" /> Identitas Terkunci
              </span>
            </div>
            <div className="p-5 space-y-3.5 text-[13px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Client Name</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center font-semibold text-[#111827]">
                    {lead.clientName}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Reference No</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center text-[#374151]">
                    {lead.referenceNo}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Segment / Product</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center text-[#374151]">
                    {lead.segment} · {lead.product}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#6B7280] mb-1">Estimasi Amount</div>
                  <div className="h-[38px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center font-semibold text-[#111827]">
                    {formatIDR(lead.amount)}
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
          <form onSubmit={handleFollowUp} className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="h-[48px] px-5 border-b border-[#F3F4F6] flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wide text-[#111827]">2. LATEST FOLLOW UP DATA</span>
              <span className="text-[11px] text-[#6B7280]">Tatap muka wajib Upload Foto &amp; Lokasi</span>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#374151] mb-1">Activity *</label>
                  <select
                    disabled={!canEdit}
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    required
                    className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white disabled:bg-[#F9FAFB] text-[13px]"
                  >
                    <option value="">-- Please select activity --</option>
                    {master.activities.map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#374151] mb-1">Activity Result *</label>
                  <select
                    disabled={!canEdit}
                    value={activityResult}
                    onChange={(e) => {
                      const val = e.target.value;
                      setActivityResult(val);
                      const found = master.activityResults.find((r) => r.name === val);
                      if (found) setStatusAfter(found.status);
                    }}
                    required
                    className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] bg-white disabled:bg-[#F9FAFB] text-[13px]"
                  >
                    <option value="">-- Please select activity result --</option>
                    {master.activityResults.map((r) => (
                      <option key={r.name} value={r.name}>
                        {r.name} - [ {r.status.toUpperCase()} ]
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {canEdit && isFaceToFace && (
                <div className="p-4 rounded-[10px] bg-[#FAFAFC] border border-[#E5E7EB] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[12px] font-semibold text-[#111827]">
                      <MapPin className="w-4 h-4 text-[#5B2C91]" />
                      Bukti Visit · Upload Foto &amp; Geotag
                    </div>
                    <button
                      type="button"
                      onClick={detectGps}
                      disabled={gpsStatus === 'loading'}
                      className="h-[28px] px-2.5 rounded-md bg-white border border-[#D1D5DB] hover:bg-gray-50 text-[11px] font-medium text-[#374151] inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3 h-3 ${gpsStatus === 'loading' ? 'animate-spin' : ''}`} />
                      {gpsStatus === 'loading' ? 'Mendeteksi...' : 'Refresh GPS'}
                    </button>
                  </div>

                  {/* Geotagging Status Card (clean location name only, no raw coordinates) */}
                  <div className="p-3 rounded-lg bg-white border border-[#E5E7EB] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[12px] font-semibold text-[#111827]">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            gpsStatus === 'locked'
                              ? 'bg-emerald-500'
                              : gpsStatus === 'loading'
                              ? 'bg-amber-500 animate-pulse'
                              : 'bg-gray-400'
                          }`}
                        />
                        {gpsStatus === 'locked'
                          ? 'Lokasi Visit Terkunci'
                          : gpsStatus === 'loading'
                          ? 'Mendeteksi lokasi GPS Anda...'
                          : 'Lokasi Belum Terdeteksi Otomatis'}
                      </div>
                      {visitLat !== null && visitLng !== null && (
                        <a
                          href={`https://www.google.com/maps?q=${visitLat},${visitLng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-medium text-[#5B2C91] hover:underline inline-flex items-center gap-1"
                        >
                          Google Maps <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    {gpsError && <div className="text-[11px] text-amber-700">{gpsError}</div>}

                    <input
                      value={visitLocation}
                      onChange={(e) => setVisitLocation(e.target.value)}
                      placeholder="Alamat lokasi otomatis terisi dari GPS (atau ketik manual)..."
                      className="w-full h-[34px] px-2.5 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] focus:bg-white focus:border-[#5B2C91] focus:outline-none text-[12px] text-[#374151]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="h-[38px] px-3.5 rounded-lg bg-white border-[1.5px] border-[#5B2C91] text-[#5B2C91] text-[12px] font-semibold inline-flex items-center gap-2 cursor-pointer hover:bg-[#FAF8FD]">
                      <Upload className="w-4 h-4" />
                      Upload Foto Bukti Visit
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          setPhoto(f);
                          setPhotoPreviewUrl(f ? URL.createObjectURL(f) : null);
                        }}
                      />
                    </label>
                    <span className="text-[11px] text-[#6B7280]">JPG / PNG maks. 5 MB · Tanpa watermark web</span>
                  </div>

                  {photo && (
                    <div className="p-2.5 rounded-lg bg-white border border-[#E5E7EB] flex items-center gap-3">
                      {photoPreviewUrl ? (
                        <img
                          src={photoPreviewUrl}
                          alt="Preview bukti visit"
                          className="w-12 h-12 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-[#FAF8FD] border border-[#E9D5FF] flex items-center justify-center">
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
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12px] font-medium text-[#374151] mb-1">
                    Status Setelah Follow Up (Otomatis dari Result)
                  </label>
                  <input
                    disabled
                    value={activityResult ? statusAfter : '-'}
                    className="w-full h-[40px] px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[13px] font-semibold text-[#111827]"
                  />
                </div>
                {statusAfter === 'Pending' && (
                  <div>
                    <label className="block text-[12px] font-medium text-[#374151] mb-1">
                      Next Action Date (Wajib untuk Pending)
                    </label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={nextActionDate}
                      onChange={(e) => setNextActionDate(e.target.value)}
                      className="w-full h-[40px] px-3 rounded-lg border border-[#D1D5DB] disabled:bg-[#F9FAFB] text-[13px]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#374151] mb-1">Remarks</label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Tuliskan detail produk, hasil kunjungan/telepon..."
                  className="w-full p-3 rounded-lg border border-[#D1D5DB] disabled:bg-[#F9FAFB] text-[13px]"
                />
              </div>
            </div>

            {canEdit && (
              <div className="px-5 py-3.5 bg-[#FAFAFC] border-t border-[#F3F4F6]">
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[40px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13px] font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting ? 'Menyimpan...' : 'Submit Follow Up'}
                </button>
              </div>
            )}
          </form>
        </div>

        {/* Right Column: 3. Pipeline History (Top-to-Bottom Chronological!) + 4. Leads Comment */}
        <div className="space-y-5">
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="h-[48px] px-5 border-b border-[#F3F4F6] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#5B2C91]" />
              <span className="text-[11px] font-bold tracking-wide text-[#111827]">3. PIPELINE HISTORY</span>
            </div>
            <div className="p-5 divide-y divide-[#F3F4F6]">
              {activities.map((a, idx) => {
                const isLatest = idx === activities.length - 1;
                return (
                  <div key={a.leadActivityId} className={idx === 0 ? 'pb-3.5' : 'py-3.5'}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="flex items-center gap-2 text-[11px]">
                        <span
                          className={`w-2 h-2 rounded-full ${isLatest ? 'bg-[#5B2C91]' : 'bg-[#D1D5DB]'}`}
                        />
                        <span className={isLatest ? 'font-semibold text-[#5B2C91]' : 'text-[#6B7280]'}>
                          {formatDateTimeID(a.createdAt)}
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          isLatest
                            ? 'bg-[#FAF8FD] border border-[#DDD6FE] text-[#5B2C91]'
                            : 'bg-[#F3F4F6] text-[#374151]'
                        }`}
                      >
                        {a.statusAfter}
                      </span>
                    </div>
                    <div className="text-[13px] font-semibold text-[#111827]">
                      {a.activityType} — {a.activityResult}
                    </div>
                    {a.remarks && <p className="text-[12px] text-[#4B5563] mt-1">{a.remarks}</p>}
                    {a.visitPhotoName && (
                      <div className="mt-2 p-2.5 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-center shrink-0">
                          <ImageIcon className="w-4 h-4 text-[#5B2C91]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#111827] truncate">{a.visitPhotoName}</div>
                          {a.visitPhotoPath ? (
                            <a
                              href={a.visitPhotoPath}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-[#5B2C91] hover:underline"
                            >
                              Lihat foto penuh ↗
                            </a>
                          ) : (
                            <span className="text-[11px] text-[#6B7280]">Foto Bukti Visit (Asli)</span>
                          )}
                        </div>
                      </div>
                    )}
                    {a.visitLocation && (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#5B2C91]">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        {a.visitLat && a.visitLng ? (
                          <a
                            href={`https://www.google.com/maps?q=${a.visitLat},${a.visitLng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline inline-flex items-center gap-1"
                          >
                            <span>{a.visitLocation}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span>{a.visitLocation}</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Leads Comment */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="h-[48px] px-5 border-b border-[#F3F4F6] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#5B2C91]" />
              <span className="text-[11px] font-bold tracking-wide text-[#111827]">4. LEADS COMMENT</span>
            </div>
            <div className="p-5 space-y-3">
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
                  className="w-full h-[38px] rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Kirim Komentar
                </button>
              </form>

              <div className="space-y-2">
                {comments.map((c) => (
                  <div key={c.leadCommentId} className="p-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#111827]">
                        {c.authorName} · {c.authorRole}
                      </span>
                      <span className="text-[#9CA3AF]">{formatDateTimeID(c.createdAt)}</span>
                    </div>
                    <p className="text-[12px] text-[#4B5563]">{c.commentText}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

