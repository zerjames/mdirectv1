import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MapPin, RefreshCw, ArrowRight } from 'lucide-react';
import { api, User, WorkSchedule } from '../api';
import {
  CheckInMode,
  DailyCheckInRecord,
  formatClockInTimeZone,
  formatClockWithZone,
  formatEyebrowDateInTimeZone,
  getDateKeyInTimeZone,
  resolveWorkSchedule,
  sanitizeCheckInLocation,
  saveDailyCheckIn,
} from '../utils/checkInStorage';

interface MorningCheckInModalProps {
  user: User;
  workSchedule?: WorkSchedule;
  cutoffTime?: string;
  onCheckedIn: (record: DailyCheckInRecord) => void;
  onProceedToLeave: () => void;
}

function formatGreetingName(rawName: string): string {
  const trimmed = (rawName || '').trim();
  if (!trimmed) return 'Rekan Muamalat';
  const acronyms = new Set(['RM', 'BM', 'CS', 'SPV', 'A/B', 'KP', 'HQ']);
  return trimmed
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (acronyms.has(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function MorningCheckInModal({
  user,
  workSchedule,
  cutoffTime,
  onCheckedIn,
  onProceedToLeave,
}: MorningCheckInModalProps) {
  const schedule = useMemo(() => {
    const resolved = resolveWorkSchedule(
      user,
      workSchedule ? { workSchedule } : cutoffTime ? { settings: { cutoff_time: cutoffTime } } : null
    );
    return resolved;
  }, [user, workSchedule, cutoffTime]);
  const [selectedMode, setSelectedMode] = useState<CheckInMode>(() => {
    const cur = (user.attendanceToday || '').trim().toUpperCase();
    if (cur === 'WFH') return 'WFH';
    return 'WFO';
  });
  const [now, setNow] = useState<Date>(() => new Date());
  const [locationName, setLocationName] = useState<string>('');
  const [locState, setLocState] = useState<'idle' | 'loading' | 'verified' | 'fallback'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const fallbackLabel = useMemo(
    () =>
      selectedMode === 'WFH'
        ? 'Lokasi Kerja Jarak Jauh (Terverifikasi)'
        : `${user.unitName || 'Kantor Cabang Bank Muamalat'} (Terverifikasi)`,
    [selectedMode, user.unitName]
  );

  const detectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocState('fallback');
      return;
    }
    setLocState('loading');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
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
              '';
            const road = addr.road || addr.pedestrian || '';
            const area = addr.suburb || addr.village || addr.neighbourhood || '';
            const city = addr.city_district || addr.city || addr.town || addr.county || '';
            const parts = [poiName, road, area, city].filter(Boolean);
            const unique = parts.filter(
              (v, i, arr) => arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === i
            );
            const clean = sanitizeCheckInLocation(
              unique.length > 0 ? unique.join(', ') : data.display_name,
              fallbackLabel
            );
            setLocationName(clean);
            setLocState('verified');
            return;
          }
        } catch {
          // Graceful fallback without ever showing raw coordinates
        }
        setLocState('fallback');
      },
      () => {
        setLocState('fallback');
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 }
    );
  }, [fallbackLabel]);

  useEffect(() => {
    if (selectedMode !== 'Leave' && selectedMode !== 'CUTI' && locState === 'idle') {
      detectLocation();
    }
  }, [selectedMode, locState, detectLocation]);

  const eyebrowDate = useMemo(
    () => formatEyebrowDateInTimeZone(now, schedule.timezone),
    [now, schedule.timezone]
  );
  const localClock = useMemo(
    () => formatClockInTimeZone(now, schedule.timezone),
    [now, schedule.timezone]
  );
  const displayName = useMemo(() => formatGreetingName(user.name), [user.name]);
  const resolvedLocation =
    locState === 'loading'
      ? 'Mendeteksi lokasi check-in...'
      : sanitizeCheckInLocation(locationName || fallbackLabel, fallbackLabel);

  const activityTargetLabel = useMemo(() => {
    const actTarget = (user.targets || []).find((t) => /aktivitas|activity/i.test(t.name));
    if (actTarget && Number(actTarget.targetValue) > 0) {
      return `Target ${Math.round(Number(actTarget.targetValue))}`;
    }
    return 'Target 2';
  }, [user.targets]);

  async function handleConfirm() {
    if (submitting) return;
    setError('');

    if (selectedMode === 'Leave' || selectedMode === 'CUTI') {
      onProceedToLeave();
      return;
    }

    setSubmitting(true);
    try {
      const savedApi = await api.checkIn(selectedMode);
      const checkedDate = savedApi.checkedInAt ? new Date(savedApi.checkedInAt) : new Date();
      const record: DailyCheckInRecord = {
        dateKey: savedApi.businessDate || getDateKeyInTimeZone(checkedDate, schedule.timezone),
        mode: (savedApi.workModeCode as CheckInMode) || selectedMode,
        checkedInAtWib: formatClockWithZone(checkedDate, schedule),
        locationName: sanitizeCheckInLocation(locationName || fallbackLabel, fallbackLabel),
        cutoffTime: schedule.cutoffTime,
        startTime: schedule.startTime,
        timezone: schedule.timezone,
        timezoneLabel: schedule.timezoneLabel,
      };
      const cached = saveDailyCheckIn(user.userId, record);
      onCheckedIn(cached);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan check-in ke server.');
    } finally {
      setSubmitting(false);
    }
  }

  const options: {
    mode: CheckInMode;
    title: string;
    subtitle: string;
    meta: string;
  }[] = [
    {
      mode: 'WFO',
      title: 'WFO — Kantor Cabang',
      subtitle: `Bekerja dari ${user.unitName || 'kantor cabang Bank Muamalat'}`,
      meta: activityTargetLabel,
    },
    {
      mode: 'WFH',
      title: 'WFH — Kerja Jarak Jauh',
      subtitle: 'Follow up nasabah dan pelaporan dari lokasi kerja jarak jauh',
      meta: activityTargetLabel,
    },
    {
      mode: 'Leave',
      title: 'Ajukan Cuti / Izin',
      subtitle: 'Pengajuan dikirim ke Supervisor untuk persetujuan resmi',
      meta: 'Approval',
    },
  ];

  const ctaLabel =
    selectedMode === 'WFO'
      ? 'Check-In Masuk (WFO)'
      : selectedMode === 'WFH'
      ? 'Check-In Masuk (WFH)'
      : 'Lanjut ke Pengajuan Cuti';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="morning-checkin-title"
      className="fixed inset-0 z-50 bg-[#111827]/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="w-full max-w-[460px] bg-white border border-[#D9DDE3] rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden max-h-[92dvh] overflow-y-auto">
        <div className="flex h-[3px] w-full">
          <div className="flex-1 bg-[#2D124D]" />
          <div className="w-[88px] bg-[#C59B48] shrink-0" />
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                {eyebrowDate}
              </div>
              <h2
                id="morning-checkin-title"
                className="text-[18px] font-bold text-[#111827] leading-snug mt-1 break-words"
              >
                Selamat pagi, {displayName}
              </h2>
            </div>

            <div className="text-right shrink-0 pt-0.5">
              <div className="text-[24px] font-bold tabular-nums text-[#111827] leading-none tracking-tight">
                {localClock}
              </div>
              <div className="text-[11px] font-semibold text-[#6B7280] mt-1 tracking-wide">
                {schedule.timezoneLabel}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-[12.5px] text-red-700">{error}</div>
          )}

          <div
            role="radiogroup"
            aria-label="Pilih status kehadiran hari ini"
            className="border border-[#E5E7EB] rounded-[10px] divide-y divide-[#F1F3F5] overflow-hidden bg-white"
          >
            {options.map((opt) => {
              const active = selectedMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedMode(opt.mode)}
                  className={`w-full min-h-[54px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    active ? 'bg-[#FAF8FD]' : 'bg-white hover:bg-[#FAFAFC]'
                  }`}
                >
                  <span className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        active ? 'border-[#5B2C91]' : 'border-[#D1D5DB]'
                      }`}
                    >
                      {active && <span className="w-2.5 h-2.5 rounded-full bg-[#5B2C91]" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold text-[#111827] leading-snug">
                        {opt.title}
                      </span>
                      <span className="block text-[12px] text-[#6B7280] leading-snug mt-0.5">
                        {opt.subtitle}
                      </span>
                    </span>
                  </span>

                  <span
                    className={`text-[11.5px] font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                      active ? 'text-[#5B2C91]' : 'text-[#6B7280]'
                    }`}
                  >
                    {opt.meta}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedMode !== 'Leave' && selectedMode !== 'CUTI' && (
            <div className="border-y border-[#F1F3F5] py-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-[#5B2C91] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#111827] leading-snug break-words">
                    {resolvedLocation}
                  </div>
                  <div className="text-[11.5px] text-[#6B7280] mt-0.5 tabular-nums">
                    Jam kerja {schedule.startTime}–{schedule.cutoffTime} {schedule.timezoneLabel} · Cut-off harian {schedule.cutoffTime} {schedule.timezoneLabel}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={detectLocation}
                disabled={locState === 'loading'}
                className="text-[12px] font-semibold text-[#5B2C91] hover:text-[#4A1E7A] hover:underline inline-flex items-center gap-1 shrink-0 py-0.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${locState === 'loading' ? 'animate-spin' : ''}`} />
                <span>Perbarui</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="w-full min-h-[48px] sm:min-h-[46px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <span>{submitting ? 'Menyimpan...' : ctaLabel}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
