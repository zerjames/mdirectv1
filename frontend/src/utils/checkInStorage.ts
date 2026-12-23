export type CheckInMode = 'WFO' | 'WFH' | 'CUTI' | 'Leave';

export interface DailyCheckInRecord {
  dateKey: string; // YYYY-MM-DD in Asia/Jakarta (WIB)
  mode: CheckInMode;
  checkedInAtWib: string; // e.g. "08:35 WIB"
  locationName: string; // Clean human-readable building/street name (ZERO raw coordinates)
  cutoffTime: string; // e.g. "17:00"
  leaveReason?: string;
}

const RAW_COORD_REGEX = /\(?\s*-?\d{1,2}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\s*\)?/g;

export function getWibDateKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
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

export function formatWibClock(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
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

export function formatWibEyebrowDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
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

export function sanitizeCheckInLocation(loc?: string | null, fallback = 'Kantor Cabang Bank Muamalat'): string {
  if (!loc) return fallback;
  const cleaned = loc
    .replace(RAW_COORD_REGEX, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,\s-]+|[,\s-]+$/g, '')
    .trim();
  return cleaned || fallback;
}

export function getCheckInStorageKey(userKey: string, dateKey: string = getWibDateKey()): string {
  return `mdirect_checkin_${userKey}_${dateKey}`;
}

export function getWorkModeStorageKey(userKey: string, dateKey: string = getWibDateKey()): string {
  return `mdirect_work_mode_${userKey}_${dateKey}`;
}

export function getDailyCheckIn(userKey: string, dateKey: string = getWibDateKey()): DailyCheckInRecord | null {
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
