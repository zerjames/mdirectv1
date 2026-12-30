import { useMemo } from 'react';
import { Lock } from 'lucide-react';
import type { UplineNode, User, WorkSchedule } from '../api';
import { DailyCheckInRecord, formatClockWithZone, resolveWorkSchedule } from '../utils/checkInStorage';
import { CALL_TARGET_PER_DAY, VISIT_TARGET_PER_DAY, normalizeAttendanceInfo } from '../utils/salesPerformance';

interface ProfilePageProps {
  user: User;
  workSchedule?: WorkSchedule;
  checkInRecord?: DailyCheckInRecord | null;
  onBackToDashboard: () => void;
  onNavigateLeaves: () => void;
  onLogout: () => void;
}

interface HierarchyItem {
  key: string;
  tierLabel: string;
  name: string;
  meta: string | null;
  isDirectUpline: boolean;
  isSelf: boolean;
}

function getInitials(name?: string | null): string {
  const parts = (name || 'MU')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'MU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatRoleLabel(role: User['role']): string {
  if (role === 'HQ') return 'Monitoring Kantor Pusat (HQ)';
  if (role === 'SPV') return 'Supervisor / Branch Manager (SPV)';
  return 'Relationship Manager (RM)';
}

function resolveCheckInClock(
  user: User,
  schedule: WorkSchedule,
  checkInRecord?: DailyCheckInRecord | null
): string | null {
  if (user.attendanceCheckedInAt) {
    const dt = new Date(user.attendanceCheckedInAt);
    if (!Number.isNaN(dt.getTime())) {
      return formatClockWithZone(dt, schedule);
    }
  }
  if (checkInRecord?.checkedInAtWib) {
    return checkInRecord.checkedInAtWib;
  }
  return null;
}

function getNodeTierLabel(node: UplineNode): string {
  const text = `${node.positionName || ''} ${node.unitName || ''} ${node.region || ''}`.toLowerCase();
  if (text.includes('pusat') || text.includes('hq') || text.includes('direktur') || text.includes('director')) {
    return 'Kantor Pusat';
  }
  if (
    text.includes('cabang') ||
    text.includes('branch') ||
    text.includes('head') ||
    text.includes('supervisor') ||
    text.includes('spv')
  ) {
    return 'Kepala Cabang';
  }
  if (text.includes('regional') || text.includes('wilayah') || text.includes('region')) {
    return 'Regional / Wilayah';
  }
  return node.positionName || 'Atasan';
}

export function ProfilePage({
  user,
  workSchedule,
  checkInRecord,
  onNavigateLeaves,
}: ProfilePageProps) {
  const schedule = useMemo(
    () => resolveWorkSchedule(user, workSchedule ? { workSchedule } : null),
    [user, workSchedule]
  );
  const initials = useMemo(() => getInitials(user.name), [user.name]);
  const roleLabel = useMemo(() => formatRoleLabel(user.role), [user.role]);

  const attendanceInfo = useMemo(() => {
    const raw = checkInRecord?.mode || user.attendanceToday;
    return normalizeAttendanceInfo(raw, false);
  }, [checkInRecord?.mode, user.attendanceToday]);

  const checkInClock = useMemo(
    () => resolveCheckInClock(user, schedule, checkInRecord),
    [user, schedule, checkInRecord]
  );

  // Build ordered upline chain (top -> direct upline). Falls back to direct upline fields if chain not populated.
  const uplineChain = useMemo<UplineNode[]>(() => {
    if (user.uplineChain && user.uplineChain.length > 0) {
      return [...user.uplineChain].sort((a, b) => b.level - a.level);
    }
    if (user.uplineName || user.uplineSalesAccount) {
      return [
        {
          level: 1,
          userId: null,
          salesAccount: user.uplineSalesAccount || user.uplineNik || null,
          name: user.uplineName || user.uplinePositionName || 'Atasan Langsung',
          positionName: user.uplinePositionName || 'Atasan Langsung',
          unitName: user.unitName,
          region: user.region,
        },
      ];
    }
    return [];
  }, [user]);

  const attendanceVisual = useMemo(() => {
    if (attendanceInfo.tone === 'cuti') {
      return {
        dot: 'bg-[#D97706]',
        text: 'text-[#B45309]',
        label: 'Cuti Resmi',
      };
    }
    if (attendanceInfo.tone === 'wfh' || attendanceInfo.tone === 'wfo') {
      return {
        dot: 'bg-[#10B981]',
        text: 'text-[#047857]',
        label: attendanceInfo.label,
      };
    }
    return {
      dot: 'bg-[#9CA3AF]',
      text: 'text-[#6B7280]',
      label: 'Belum check-in',
    };
  }, [attendanceInfo]);

  const hierarchyItems = useMemo<HierarchyItem[]>(() => {
    const ancestors: HierarchyItem[] = uplineChain.map((node) => {
      const isDirectUpline = node.level === 1;
      const displayName = node.name || node.positionName;
      return {
        key: `${node.level}-${node.userId || node.salesAccount || node.positionName}`,
        tierLabel: getNodeTierLabel(node),
        name: displayName,
        meta: isDirectUpline ? 'Atasan langsung · approver cuti' : null,
        isDirectUpline,
        isSelf: false,
      };
    });

    const isTopOfHierarchy = ancestors.length === 0;
    const selfItem: HierarchyItem = {
      key: `self-${user.userId}`,
      tierLabel: isTopOfHierarchy && user.role === 'HQ' ? 'Anda · Kantor Pusat' : 'Anda',
      name: user.name,
      meta: isTopOfHierarchy ? 'Posisi puncak struktur · tanpa atasan langsung di portal' : null,
      isDirectUpline: false,
      isSelf: true,
    };

    return [...ancestors, selfItem];
  }, [uplineChain, user.name, user.role, user.userId]);

  const unitDisplay = user.unitName || 'Bank Muamalat';
  const nikDisplay = user.salesAccount || user.nik || '-';
  const showCheckInClock =
    Boolean(checkInClock) && attendanceInfo.tone !== 'missing' && attendanceInfo.tone !== 'cuti';

  return (
    <div className="space-y-4 lg:space-y-5 min-w-0">
      {/* Compact Profile Header */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#1F2937] text-white text-[16px] sm:text-[18px] font-semibold flex items-center justify-center shrink-0 tracking-wide">
              {initials}
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-[18px] sm:text-[20px] font-bold text-[#111827] leading-snug truncate">
                {user.name}
              </h2>
              <p className="text-[13.5px] text-[#4B5563] mt-0.5 truncate">{user.position}</p>
              <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] leading-tight min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${attendanceVisual.dot}`}
                  aria-hidden="true"
                />
                <span className={`font-medium shrink-0 ${attendanceVisual.text}`}>
                  {attendanceVisual.label}
                </span>
                {showCheckInClock && (
                  <>
                    <span className="text-[#D1D5DB] shrink-0" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#6B7280] truncate tabular-nums">
                      Check-in {checkInClock}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onNavigateLeaves}
            className="w-full sm:w-auto min-h-[42px] sm:min-h-0 sm:h-[40px] px-4 rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white text-[13.5px] font-semibold inline-flex items-center justify-center transition-colors shrink-0"
          >
            Ajukan cuti / izin
          </button>
        </div>
      </section>

      {/* Main 2-Column Layout (Desktop 1440px: 2 cols, Mobile 412px: stacked 1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4 lg:gap-5 items-start">
        {/* Card: Akun dan unit kerja */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-4 sm:px-6 sm:py-5 min-w-0">
          <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[#F3F4F6]">
            <h3 className="text-[14.5px] font-semibold text-[#111827]">Akun dan unit kerja</h3>
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] shrink-0">
              <Lock className="w-3.5 h-3.5 text-[#9CA3AF]" aria-hidden="true" />
              <span>HRIS</span>
            </span>
          </div>

          <dl className="divide-y divide-[#F3F4F6]">
            <div className="py-3 first:pt-3.5 last:pb-0.5 flex items-baseline justify-between gap-4">
              <dt className="text-[13px] text-[#6B7280] shrink-0">NIK</dt>
              <dd className="text-[13.5px] font-medium text-[#111827] text-right min-w-0 break-words tabular-nums">
                {nikDisplay}
              </dd>
            </div>

            <div className="py-3 last:pb-0.5 flex items-baseline justify-between gap-4">
              <dt className="text-[13px] text-[#6B7280] shrink-0">Username</dt>
              <dd className="text-[13.5px] font-medium text-[#111827] text-right min-w-0 break-words">
                {user.username}
              </dd>
            </div>

            <div className="py-3 last:pb-0.5 flex items-baseline justify-between gap-4">
              <dt className="text-[13px] text-[#6B7280] shrink-0">Unit / cabang</dt>
              <dd className="text-[13.5px] font-medium text-[#111827] text-right min-w-0 break-words">
                {unitDisplay}
              </dd>
            </div>

            <div className="py-3 last:pb-0.5 flex items-baseline justify-between gap-4">
              <dt className="text-[13px] text-[#6B7280] shrink-0">Peran akses</dt>
              <dd className="text-[13.5px] font-medium text-[#111827] text-right min-w-0 break-words">
                {roleLabel}
              </dd>
            </div>

            <div className="py-3 last:pb-0.5 flex items-baseline justify-between gap-4">
              <dt className="text-[13px] text-[#6B7280] shrink-0">Jam kerja &amp; zona waktu</dt>
              <dd className="text-[13.5px] font-medium text-[#111827] text-right min-w-0 break-words tabular-nums">
                {schedule.startTime}–{schedule.cutoffTime} {schedule.timezoneLabel}
              </dd>
            </div>

            {user.role === 'RM' && (
              <div className="py-3 last:pb-0.5 flex items-baseline justify-between gap-4">
                <dt className="text-[13px] text-[#6B7280] shrink-0">Target harian</dt>
                <dd className="text-[13.5px] font-medium text-[#111827] text-right min-w-0 break-words tabular-nums">
                  {CALL_TARGET_PER_DAY} Call · {VISIT_TARGET_PER_DAY} Visit / hari
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* Card: Jalur atasan */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-4 sm:px-6 sm:py-5 min-w-0">
          <div className="pb-3.5 border-b border-[#F3F4F6]">
            <h3 className="text-[14.5px] font-semibold text-[#111827]">Jalur atasan</h3>
          </div>

          <ol className="pt-4">
            {hierarchyItems.map((item, idx) => {
              const isLast = idx === hierarchyItems.length - 1;
              return (
                <li
                  key={item.key}
                  className={`relative pl-6 ${isLast ? 'pb-0.5' : 'pb-5'}`}
                >
                  {!isLast && (
                    <span
                      className="absolute left-[4.5px] top-[15px] -bottom-[5px] w-px bg-[#E5E7EB]"
                      aria-hidden="true"
                    />
                  )}

                  <span
                    className={`absolute left-0 top-[5px] z-[1] w-[10px] h-[10px] rounded-full ${
                      item.isDirectUpline
                        ? 'bg-[#111827] ring-4 ring-[#F3F4F6]'
                        : item.isSelf
                        ? 'bg-white border-2 border-[#6B7280]'
                        : 'bg-[#D1D5DB]'
                    }`}
                    aria-hidden="true"
                  />

                  <div className="min-w-0">
                    <div
                      className={`text-[11.5px] leading-tight ${
                        item.isDirectUpline
                          ? 'font-semibold text-[#4B5563]'
                          : 'font-medium text-[#6B7280]'
                      }`}
                    >
                      {item.tierLabel}
                    </div>
                    <div
                      className={`mt-0.5 leading-snug break-words ${
                        item.isDirectUpline
                          ? 'text-[14px] font-bold text-[#111827]'
                          : item.isSelf
                          ? 'text-[13.5px] font-semibold text-[#111827]'
                          : 'text-[13.5px] font-medium text-[#374151]'
                      }`}
                    >
                      {item.name}
                    </div>
                    {item.meta && (
                      <div
                        className={`mt-0.5 text-[12px] leading-snug ${
                          item.isDirectUpline ? 'font-medium text-[#4B5563]' : 'text-[#6B7280]'
                        }`}
                      >
                        {item.meta}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      {/* Quiet Footer Note */}
      <p className="text-[12px] text-[#6B7280] leading-relaxed px-0.5">
        Untuk reset password atau perubahan unit kerja, hubungi Admin Cabang atau HRIS.
      </p>
    </div>
  );
}
