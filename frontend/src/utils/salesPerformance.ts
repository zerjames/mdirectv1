import type { TeamMember } from '../api';

export const CALL_TARGET_PER_DAY = 10;
export const VISIT_TARGET_PER_DAY = 2;

export type TrafficLightStatus = 'RED' | 'YELLOW' | 'GREEN' | 'CUTI';
export type PerformanceFilterKey = 'ALL' | TrafficLightStatus;

export interface EvaluatedTeamMember {
  member: TeamMember;
  status: TrafficLightStatus;
  statusLabel: 'Merah' | 'Kuning' | 'Hijau' | 'Cuti';
  sublabel: string;
  avgCall: number;
  avgVisit: number;
  callTarget: number;
  visitTarget: number;
  callMet: boolean;
  visitMet: boolean;
  callPct: number;
  visitPct: number;
  onLeave: boolean;
  attendanceDisplay: string;
  attendanceTone: 'wfo' | 'wfh' | 'cuti' | 'missing';
  closedWonCount: number;
  activeWorkDays: number;
  achievementScore: number;
}

export interface StatusVisualStyle {
  badgeClass: string;
  dotClass: string;
  chipIdleClass: string;
  chipActiveClass: string;
  leftAccentClass: string;
  cardBorderClass: string;
}

export const TRAFFIC_LIGHT_STYLES: Record<TrafficLightStatus, StatusVisualStyle> = {
  RED: {
    badgeClass: 'bg-[#FEE2E2] border border-[#FECACA] text-[#DC2626]',
    dotClass: 'bg-[#DC2626]',
    chipIdleClass: 'bg-[#FEE2E2] border border-[#FECACA] text-[#DC2626] hover:bg-[#FECACA]/70',
    chipActiveClass: 'bg-[#DC2626] border border-[#DC2626] text-white shadow-sm',
    leftAccentClass: 'border-l-4 border-l-[#DC2626]',
    cardBorderClass: 'border-[#FECACA]',
  },
  YELLOW: {
    badgeClass: 'bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309]',
    dotClass: 'bg-[#D97706]',
    chipIdleClass: 'bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] hover:bg-[#FDE68A]/70',
    chipActiveClass: 'bg-[#B45309] border border-[#B45309] text-white shadow-sm',
    leftAccentClass: 'border-l-4 border-l-[#D97706]',
    cardBorderClass: 'border-[#FDE68A]',
  },
  GREEN: {
    badgeClass: 'bg-[#DCFCE7] border border-[#BBF7D0] text-[#15803D]',
    dotClass: 'bg-[#15803D]',
    chipIdleClass: 'bg-[#DCFCE7] border border-[#BBF7D0] text-[#15803D] hover:bg-[#BBF7D0]/70',
    chipActiveClass: 'bg-[#15803D] border border-[#15803D] text-white shadow-sm',
    leftAccentClass: 'border-l-4 border-l-[#15803D]',
    cardBorderClass: 'border-[#BBF7D0]',
  },
  CUTI: {
    badgeClass: 'bg-[#F3F4F6] border border-[#E5E7EB] text-[#4B5563]',
    dotClass: 'bg-[#6B7280]',
    chipIdleClass: 'bg-[#F3F4F6] border border-[#E5E7EB] text-[#4B5563] hover:bg-[#E5E7EB]',
    chipActiveClass: 'bg-[#4B5563] border border-[#4B5563] text-white shadow-sm',
    leftAccentClass: 'border-l-4 border-l-[#9CA3AF]',
    cardBorderClass: 'border-[#E5E7EB]',
  },
};

const ID_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatAvgID(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}

export function parseDateKeyLocal(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateKeyLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(baseKey: string, deltaDays: number): string {
  const d = parseDateKeyLocal(baseKey);
  d.setDate(d.getDate() + deltaDays);
  return formatDateKeyLocal(d);
}

export function diffDaysInclusive(startKey: string, endKey: string): number {
  const s = parseDateKeyLocal(startKey);
  const e = parseDateKeyLocal(endKey);
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

export function formatRangeShortID(startKey: string, endKey: string): string {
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

export function normalizeAttendanceInfo(raw?: string | null, onLeaveFlag?: boolean): {
  label: string;
  tone: 'wfo' | 'wfh' | 'cuti' | 'missing';
  isLeave: boolean;
} {
  const trimmed = (raw || '').trim();
  const lower = trimmed.toLowerCase();
  if (onLeaveFlag || lower === 'cuti' || lower === 'leave' || lower.includes('cuti')) {
    return { label: 'Cuti Resmi', tone: 'cuti', isLeave: true };
  }
  if (lower === 'wfh') {
    return { label: 'WFH', tone: 'wfh', isLeave: false };
  }
  if (lower === 'wfo') {
    return { label: 'WFO', tone: 'wfo', isLeave: false };
  }
  if (!trimmed || lower.includes('belum')) {
    return { label: 'Belum Check-In', tone: 'missing', isLeave: false };
  }
  // Never emit WFA; fallback to WFO if unknown active mode
  if (lower === 'wfa') {
    return { label: 'WFH', tone: 'wfh', isLeave: false };
  }
  return { label: trimmed, tone: 'wfo', isLeave: false };
}

export function evaluateMemberPerformance(
  member: TeamMember,
  callTarget = CALL_TARGET_PER_DAY,
  visitTarget = VISIT_TARGET_PER_DAY
): EvaluatedTeamMember {
  const att = normalizeAttendanceInfo(member.attendanceToday, Boolean(member.onLeave));
  const onLeave =
    Boolean(member.onLeave) ||
    att.isLeave ||
    (member.performanceStatus || '').toUpperCase() === 'CUTI' ||
    (member.activeWorkDays === 0 && (member.cutiDays ?? 0) > 0);

  const avgCall = Number.isFinite(Number(member.avgCallPerDay)) ? Number(member.avgCallPerDay) : 0;
  const avgVisit = Number.isFinite(Number(member.avgVisitPerDay)) ? Number(member.avgVisitPerDay) : 0;
  const callMet = !onLeave && avgCall >= callTarget;
  const visitMet = !onLeave && avgVisit >= visitTarget;

  let status: TrafficLightStatus;
  let statusLabel: 'Merah' | 'Kuning' | 'Hijau' | 'Cuti';
  let sublabel: string;

  if (onLeave) {
    status = 'CUTI';
    statusLabel = 'Cuti';
    sublabel = 'Cuti Resmi · Dikecualikan';
  } else if (callMet && visitMet) {
    status = 'GREEN';
    statusLabel = 'Hijau';
    sublabel = 'Target Tercapai';
  } else if (callMet || visitMet) {
    status = 'YELLOW';
    statusLabel = 'Kuning';
    sublabel = callMet ? 'Visit Kurang' : 'Call Kurang';
  } else {
    status = 'RED';
    statusLabel = 'Merah';
    sublabel = 'Call & Visit Kurang';
  }

  const callPct = onLeave ? 0 : Math.min(100, Math.round((avgCall / Math.max(1, callTarget)) * 100));
  const visitPct = onLeave ? 0 : Math.min(100, Math.round((avgVisit / Math.max(1, visitTarget)) * 100));
  const achievementScore = avgCall / Math.max(1, callTarget) + avgVisit / Math.max(1, visitTarget);

  return {
    member,
    status,
    statusLabel,
    sublabel,
    avgCall,
    avgVisit,
    callTarget,
    visitTarget,
    callMet,
    visitMet,
    callPct,
    visitPct,
    onLeave,
    attendanceDisplay: onLeave ? 'Cuti Resmi' : att.label,
    attendanceTone: onLeave ? 'cuti' : att.tone,
    closedWonCount: Number(member.closedWonCount ?? 0),
    activeWorkDays: Number(member.activeWorkDays ?? member.rangeDays ?? 7),
    achievementScore,
  };
}

function statusOrder(status: TrafficLightStatus): number {
  switch (status) {
    case 'RED':
      return 0;
    case 'YELLOW':
      return 1;
    case 'GREEN':
      return 2;
    case 'CUTI':
    default:
      return 3;
  }
}

export function sortEvaluatedMembers(items: EvaluatedTeamMember[]): EvaluatedTeamMember[] {
  return [...items].sort((a, b) => {
    const rankDiff = statusOrder(a.status) - statusOrder(b.status);
    if (rankDiff !== 0) return rankDiff;

    if (a.status === 'RED' || a.status === 'YELLOW') {
      if (a.achievementScore !== b.achievementScore) return a.achievementScore - b.achievementScore;
      if (a.avgCall !== b.avgCall) return a.avgCall - b.avgCall;
      if (a.avgVisit !== b.avgVisit) return a.avgVisit - b.avgVisit;
    } else if (a.status === 'GREEN') {
      if (a.achievementScore !== b.achievementScore) return b.achievementScore - a.achievementScore;
    }
    return a.member.name.localeCompare(b.member.name, 'id');
  });
}

export function getMetricColorClasses(status: TrafficLightStatus, met: boolean): {
  textClass: string;
  barClass: string;
  boxClass: string;
  subLabel: string;
} {
  if (status === 'CUTI') {
    return {
      textClass: 'text-[#4B5563]',
      barClass: 'bg-[#9CA3AF]',
      boxClass: 'bg-[#F3F4F6] border-[#E5E7EB] text-[#4B5563]',
      subLabel: 'Dikecualikan',
    };
  }
  if (status === 'RED') {
    return {
      textClass: 'text-[#DC2626]',
      barClass: 'bg-[#DC2626]',
      boxClass: 'bg-[#FEE2E2]/65 border-[#FECACA] text-[#DC2626]',
      subLabel: 'Kurang',
    };
  }
  if (status === 'GREEN' || met) {
    return {
      textClass: 'text-[#15803D]',
      barClass: 'bg-[#15803D]',
      boxClass: 'bg-[#DCFCE7]/70 border-[#BBF7D0] text-[#15803D]',
      subLabel: 'Tercapai',
    };
  }
  return {
    textClass: 'text-[#B45309]',
    barClass: 'bg-[#D97706]',
    boxClass: 'bg-[#FEF3C7]/75 border-[#FDE68A] text-[#B45309]',
    subLabel: 'Kurang',
  };
}
