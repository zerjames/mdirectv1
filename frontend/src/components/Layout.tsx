import React, { useState } from 'react';
import {
  LayoutGrid,
  FileText,
  Users,
  Calendar,
  CalendarCheck,
  FileSpreadsheet,
  User as UserIcon,
  LogOut,
  Menu,
  X,
  ArrowLeft,
} from 'lucide-react';
import { User } from '../api';

export type NavKey =
  | 'dashboard'
  | 'my-leads'
  | 'my-leaves'
  | 'leave-requests'
  | 'monitoring-team'
  | 'new-lead'
  | 'lead-detail'
  | 'downline-leads'
  | 'report-leads'
  | 'report-team-leads'
  | 'profile';

interface LayoutProps {
  user: User;
  activeNav: NavKey;
  returnNav?: NavKey;
  title: string;
  titleBadge?: React.ReactNode;
  subtitle: string;
  mobileSubtitle?: string;
  headerAction?: React.ReactNode;
  onMobileBack?: () => void;
  onNavigate: (key: NavKey) => void;
  onLogout: () => void;
  leadCount?: number;
  children: React.ReactNode;
}

export function Layout({
  user,
  activeNav,
  returnNav,
  title,
  titleBadge,
  subtitle,
  mobileSubtitle,
  headerAction,
  onMobileBack,
  onNavigate,
  onLogout,
  leadCount = 0,
  children,
}: LayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isSpv = Boolean(user.canMonitorTeam || user.role === 'SPV' || user.role === 'HQ');
  const initials = (user.name || 'MU')
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  const attLabel = user.attendanceToday || 'Belum Check-In';
  const isLeaveAtt = attLabel.toLowerCase() === 'leave' || attLabel.toLowerCase() === 'cuti';

  const navItem = (
    label: string,
    icon: React.ReactNode,
    isActive: boolean,
    onClick: () => void,
    badge?: number
  ) => (
    <button
      type="button"
      onClick={() => {
        onClick();
        setDrawerOpen(false);
      }}
      className={`w-full flex items-center justify-between h-[38px] lg:h-[34px] rounded-lg transition-colors text-[13px] ${
        isActive
          ? 'bg-[#4A1E7A] text-white font-semibold pl-2.5 pr-2.5'
          : 'text-[#D8CCF0] hover:bg-white/5 font-medium pl-3 pr-2.5'
      }`}
    >
      <span className="flex items-center gap-2.5">
        {isActive && <span className="w-[3px] h-4 rounded-sm bg-[#C59B48]" />}
        <span className={isActive ? 'text-white' : 'text-[#B8A8D8]'}>{icon}</span>
        <span>{label}</span>
      </span>
      {badge !== undefined && badge > 0 && (
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
            isActive ? 'bg-white/15 text-white' : 'bg-white/10 text-[#E9D5FF]'
          }`}
        >
          {badge}
        </span>
      )}
    </button>
  );

  const sidebarContent = (
    <div className="w-[252px] h-full bg-[#2D124D] flex flex-col text-white select-none">
      {/* Brand Header */}
      <div className="h-[68px] px-[18px] flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-[34px] h-[34px] rounded-lg bg-white flex items-center justify-center font-extrabold text-[17px] text-[#2D124D]">
            M
          </div>
          <div>
            <div className="text-[15px] font-bold leading-tight text-white">M|Direct</div>
            <div className="text-[9px] font-semibold tracking-wider text-[#C59B48]">BRANCH PORTAL</div>
          </div>
        </div>
        <button className="lg:hidden text-white/70 hover:text-white" onClick={() => setDrawerOpen(false)}>
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* User Summary (clickable to /profile) */}
      <div className="px-3.5 pt-3.5 pb-2 lg:px-3 lg:pt-2.5 lg:pb-1.5">
        <button
          type="button"
          onClick={() => {
            onNavigate('profile');
            setDrawerOpen(false);
          }}
          aria-label="Buka halaman Profile dan Upline"
          className={`w-full text-left p-3 lg:p-2.5 rounded-[10px] border space-y-2.5 lg:space-y-1.5 transition-colors cursor-pointer ${
            activeNav === 'profile'
              ? 'bg-white/[0.12] border-[#C59B48]/70'
              : 'bg-white/[0.06] border-white/10 hover:bg-white/[0.10] hover:border-white/20'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-[34px] h-[34px] lg:w-[30px] lg:h-[30px] rounded-lg bg-[#5B2C91] border border-white/15 flex items-center justify-center text-[12px] font-bold shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-white truncate">{user.name}</div>
              <div className="text-[11px] text-[#C4B5DE] truncate">{user.position}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 lg:gap-1">
            <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-[#EDE9FE]">
              {user.salesAccount}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1.5 ${
                isLeaveAtt ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isLeaveAtt ? 'bg-amber-400' : 'bg-emerald-400'}`} />
              {attLabel}
            </span>
          </div>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 lg:py-1.5 space-y-0.5">
        {navItem(
          'Dashboard',
          <LayoutGrid className="w-4 h-4" />,
          activeNav === 'dashboard' || (activeNav === 'lead-detail' && returnNav === 'dashboard'),
          () => onNavigate('dashboard')
        )}

        <div className="pt-3 pb-1 lg:pt-2 lg:pb-0.5 px-3 text-[10px] font-semibold tracking-wider text-[#9A8AB8]">ACTIVITY</div>
        {navItem(
          'My Leads',
          <FileText className="w-4 h-4" />,
          activeNav === 'my-leads' ||
            activeNav === 'new-lead' ||
            (activeNav === 'lead-detail' && returnNav === 'my-leads'),
          () => onNavigate('my-leads'),
          leadCount
        )}
        {isSpv &&
          navItem(
            'Monitoring Team',
            <Users className="w-4 h-4" />,
            activeNav === 'monitoring-team' ||
              activeNav === 'downline-leads' ||
              (activeNav === 'lead-detail' && returnNav === 'downline-leads'),
            () => onNavigate('monitoring-team')
          )}

        <div className="pt-3 pb-1 lg:pt-2 lg:pb-0.5 px-3 text-[10px] font-semibold tracking-wider text-[#9A8AB8]">ATTENDANCE</div>
        {navItem('My Leaves', <Calendar className="w-4 h-4" />, activeNav === 'my-leaves', () =>
          onNavigate('my-leaves')
        )}
        {isSpv &&
          navItem('Leave Requests', <CalendarCheck className="w-4 h-4" />, activeNav === 'leave-requests', () =>
            onNavigate('leave-requests')
          )}

        <div className="pt-3 pb-1 lg:pt-2 lg:pb-0.5 px-3 text-[10px] font-semibold tracking-wider text-[#9A8AB8]">REPORTING</div>
        {navItem('Leads Report', <FileSpreadsheet className="w-4 h-4" />, activeNav === 'report-leads', () =>
          onNavigate('report-leads')
        )}
        {isSpv &&
          navItem('Team Leads Report', <FileSpreadsheet className="w-4 h-4" />, activeNav === 'report-team-leads', () =>
            onNavigate('report-team-leads')
          )}

        <div className="pt-3 pb-1 lg:pt-2 lg:pb-0.5 px-3 text-[10px] font-semibold tracking-wider text-[#9A8AB8]">ACCOUNT</div>
        {navItem('Profile & Upline', <UserIcon className="w-4 h-4" />, activeNav === 'profile', () =>
          onNavigate('profile')
        )}
        <div className="lg:hidden pt-3 mt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              onLogout();
            }}
            className="w-full flex items-center gap-2.5 h-[40px] px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[13px] font-semibold transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </nav>

      {/* Desktop Sign Out (subtle neutral button above sidebar footer) */}
      <div className="hidden lg:block px-2.5 py-1.5 border-t border-white/10">
        <button
          type="button"
          onClick={onLogout}
          aria-label="Sign Out"
          className="w-full flex items-center gap-2.5 h-[34px] px-3 rounded-lg text-[#C4B5DE] hover:text-white hover:bg-white/[0.06] text-[13px] font-medium transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0 opacity-80" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Footer */}
      <div className="h-[44px] px-4 flex items-center justify-between bg-[#250F40] border-t border-white/10 text-[11px]">
        <span className="text-[#A799C4]">Bank Muamalat</span>
        <span className="font-semibold text-[#C59B48]">M|Direct v3.0</span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <div className="relative z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 lg:pl-[252px] min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 min-h-[64px] lg:h-[68px] bg-white border-b border-[#E5E7EB] px-3.5 sm:px-4 lg:px-7 py-2 lg:py-0 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {onMobileBack ? (
              <button
                type="button"
                onClick={onMobileBack}
                aria-label="Kembali"
                className="lg:hidden min-h-[40px] min-w-[40px] rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white inline-flex items-center justify-center shrink-0 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden min-h-[40px] min-w-[40px] rounded-lg bg-[#5B2C91] hover:bg-[#4A1E7A] text-white inline-flex items-center justify-center shrink-0 transition-colors"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-[16px] lg:text-[18px] font-bold text-[#111827] truncate">{title}</h1>
                {titleBadge && <span className="hidden lg:inline-flex shrink-0">{titleBadge}</span>}
              </div>
              {subtitle && (
                <p className="hidden lg:block text-[12px] text-[#6B7280] truncate tabular-nums">{subtitle}</p>
              )}
              {(mobileSubtitle !== undefined ? mobileSubtitle : subtitle) && (
                <p className="lg:hidden text-[12px] text-[#6B7280] truncate tabular-nums">
                  {mobileSubtitle !== undefined ? mobileSubtitle : subtitle}
                </p>
              )}
            </div>
          </div>

          {headerAction && (
            <div className="hidden lg:flex items-center gap-2 shrink-0">{headerAction}</div>
          )}
        </header>

        <main className="flex-1 min-w-0 p-4 pb-24 lg:p-7 lg:pb-7 max-w-[1280px] w-full mx-auto">{children}</main>

        {/* Mobile Bottom Navigation Bar (3 Main Menus — Izin Cuti & Keluar inside Menu Lain drawer) */}
        <nav
          aria-label="Navigasi utama mobile"
          className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-white border-t border-[#E5E7EB] shadow-[0_-2px_10px_rgba(17,24,39,0.06)]"
        >
          <div className="grid grid-cols-3 min-h-[64px]">
            {(() => {
              const isDashActive =
                activeNav === 'dashboard' || (activeNav === 'lead-detail' && returnNav === 'dashboard');
              const isTeamActive =
                activeNav === 'monitoring-team' ||
                activeNav === 'downline-leads' ||
                (activeNav === 'lead-detail' && returnNav === 'downline-leads');
              const isMyLeadsActive =
                activeNav === 'my-leads' ||
                activeNav === 'new-lead' ||
                (activeNav === 'lead-detail' && returnNav === 'my-leads');
              const isMoreActive =
                drawerOpen ||
                activeNav === 'profile' ||
                activeNav === 'my-leaves' ||
                activeNav === 'leave-requests' ||
                activeNav === 'report-leads' ||
                activeNav === 'report-team-leads' ||
                (isSpv && isMyLeadsActive);

              const items = isSpv
                ? [
                    {
                      key: 'dashboard',
                      label: 'Dashboard',
                      icon: <LayoutGrid className="w-5 h-5" />,
                      active: isDashActive,
                      badge: 0,
                      onClick: () => onNavigate('dashboard'),
                    },
                    {
                      key: 'team',
                      label: 'Tim Saya',
                      icon: <Users className="w-5 h-5" />,
                      active: isTeamActive,
                      badge: 0,
                      onClick: () => onNavigate('monitoring-team'),
                    },
                    {
                      key: 'more',
                      label: 'Menu Lain',
                      icon: <Menu className="w-5 h-5" />,
                      active: isMoreActive,
                      badge: 0,
                      onClick: () => setDrawerOpen(true),
                    },
                  ]
                : [
                    {
                      key: 'dashboard',
                      label: 'Dashboard',
                      icon: <LayoutGrid className="w-5 h-5" />,
                      active: isDashActive,
                      badge: 0,
                      onClick: () => onNavigate('dashboard'),
                    },
                    {
                      key: 'my-leads',
                      label: 'My Leads',
                      icon: <FileText className="w-5 h-5" />,
                      active: isMyLeadsActive,
                      badge: leadCount,
                      onClick: () => onNavigate('my-leads'),
                    },
                    {
                      key: 'more',
                      label: 'Menu Lain',
                      icon: <Menu className="w-5 h-5" />,
                      active: isMoreActive,
                      badge: 0,
                      onClick: () => setDrawerOpen(true),
                    },
                  ];

              return items.map((it) => (
                <button
                  key={it.key}
                  type="button"
                  onClick={it.onClick}
                  className={`relative flex flex-col items-center justify-center gap-1 py-2 px-1 transition-colors ${
                    it.active ? 'bg-[#FAF8FD] text-[#5B2C91]' : 'text-[#4B5563] hover:bg-gray-50'
                  }`}
                >
                  {it.active && <span className="absolute top-0 inset-x-3 h-[3px] rounded-b bg-[#5B2C91]" />}
                  <span className="relative inline-flex items-center justify-center">
                    {it.icon}
                    {it.badge > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#5B2C91] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {it.badge}
                      </span>
                    )}
                  </span>
                  <span className={`text-[12px] leading-tight truncate max-w-full ${it.active ? 'font-bold' : 'font-medium'}`}>
                    {it.label}
                  </span>
                </button>
              ));
            })()}
          </div>
        </nav>
      </div>
    </div>
  );
}
