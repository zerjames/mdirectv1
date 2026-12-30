import type { WorkSchedule } from '../api';

export type CheckInMode = 'WFO' | 'WFH' | 'CUTI' | 'Leave';

export interface DailyCheckInRecord {
  dateKey: string; // YYYY-MM-DD in branch timezone
  mode: CheckInMode;
  checkedInAtWib: string; // Formatted clock with branch timezone label, e.g. "08:35 WIB" / "09:35 WITA"
  locationName: string; // Clean human-readable building/street name (ZERO raw coordinates)
  cutoffTime: string; // e.g. "17:00"
  startTime?: string; // e.g. "08:00"
  timezone?: string; // e.g. "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura"
  timezoneLabel?: string; // e.g. "WIB" | "WITA" | "WIT"
  leaveReason?: string;
}

const RAW_COORD_REGEX = /\(?\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\s*\)?/g;

export const DEFAULT_WORK_SCHEDULE: WorkSchedule = {
  startTime: '08:00',
  cutoffTime: '17:00',
  timezone: 'Asia/Jakarta',
  timezoneLabel: 'WIB',
};

export function labelForTimezone(timezone?: string | null): string {
  const tz = (timezone || '').trim();
  if (tz === 'Asia/Makassar' || tz === 'Asia/Ujung_Pandang') return 'WITA';
  if (tz === 'Asia/Jayapura') return 'WIT';
  return 'WIB';
}

export function resolveWorkSchedule(
  user?: { workSchedule?: WorkSchedule | null } | null,
  master?: { workSchedule?: WorkSchedule | null; settings?: Record<string, string> } | null
): WorkSchedule {
  const src = user?.workSchedule || master?.workSchedule;
  const settings = master?.settings || {};
  const timezone = (src?.timezone || settings.timezone || DEFAULT_WORK_SCHEDULE.timezone).trim();
  const timezoneLabel = (
    src?.timezoneLabel ||
    settings.timezone_label ||
    labelForTimezone(timezone)
  ).trim();
  const startTime = (src?.startTime || settings.work_start_time || DEFAULT_WORK_SCHEDULE.startTime).trim();
  const cutoffTime = (src?.cutoffTime || settings.cutoff_time || DEFAULT_WORK_SCHEDULE.cutoffTime).trim();
  return { startTime, cutoffTime, timezone, timezoneLabel };
}

export function getDateKeyInTimeZone(date: Date = new Date(), timeZone: string = 'Asia/Jakarta'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local calendar date
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatClockInTimeZone(date: Date = new Date(), timeZone: string = 'Asia/Jakarta'): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(date)
      .replace('.', ':');
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatClockWithZone(date: Date, schedule: WorkSchedule): string {
  return `${formatClockInTimeZone(date, schedule.timezone)} ${schedule.timezoneLabel}`;
}

export function formatEyebrowDateInTimeZone(
  date: Date = new Date(),
  timeZone: string = 'Asia/Jakarta'
): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(date)
      .toUpperCase();
  } catch {
    return date
      .toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
      .toUpperCase();
  }
}

// Backwards-compatible aliases accepting optional timezone
export function getWibDateKey(date: Date = new Date(), timeZone: string = 'Asia/Jakarta'): string {
  return getDateKeyInTimeZone(date, timeZone);
}

export function formatWibClock(date: Date = new Date(), timeZone: string = 'Asia/Jakarta'): string {
  return formatClockInTimeZone(date, timeZone);
}

export function formatWibEyebrowDate(date: Date = new Date(), timeZone: string = 'Asia/Jakarta'): string {
  return formatEyebrowDateInTimeZone(date, timeZone);
}

export function sanitizeCheckInLocation(loc?: string | null, fallback = 'Kantor Cabang Bank Muamalat'): string {
  if (!loc) return fallback;
  const cleaned = loc
    .replace(RAW_COORD_REGEX, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,\s-]+|[,\s-]+$/g, '')
    .trim();
  return cleaned || fallback;
}

export function getCheckInStorageKey(userKey: string, dateKey: string = getDateKeyInTimeZone()): string {
  return `mdirect_checkin_${userKey}_${dateKey}`;
}

export function getWorkModeStorageKey(userKey: string, dateKey: string = getDateKeyInTimeZone()): string {
  return `mdirect_work_mode_${userKey}_${dateKey}`;
}

export function getDailyCheckIn(userKey: string, dateKey: string = getDateKeyInTimeZone()): DailyCheckInRecord | null {
  try {
    const raw = localStorage.getItem(getCheckInStorageKey(userKey, dateKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyCheckInRecord;
    if (!parsed || !parsed.mode || !parsed.checkedInAtWib) return null;
    return {
      ...parsed,
      locationName: sanitizeCheckInLocation(parsed.locationName),
    };
  } catch {
    return null;
  }
}

export function saveDailyCheckIn(userKey: string, record: DailyCheckInRecord): DailyCheckInRecord {
  const cleanRecord: DailyCheckInRecord = {
    ...record,
    locationName: sanitizeCheckInLocation(
      record.locationName,
      record.mode === 'WFH'
        ? 'Lokasi Kerja Jarak Jauh (WFH)'
        : record.mode === 'CUTI' || record.mode === 'Leave'
        ? 'Cuti Disetujui'
        : 'Kantor Cabang Bank Muamalat'
    ),
  };
  try {
    localStorage.setItem(getCheckInStorageKey(userKey, cleanRecord.dateKey), JSON.stringify(cleanRecord));
    localStorage.setItem(getWorkModeStorageKey(userKey, cleanRecord.dateKey), cleanRecord.mode);
  } catch {
    // Ignore storage quota errors
  }
  return cleanRecord;
}
