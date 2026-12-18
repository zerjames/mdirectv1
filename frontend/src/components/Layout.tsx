import React, { useState } from 'react';
import {
  LayoutGrid,
  FileText,
  CheckCircle2,
  Users,
  Calendar,
  FileSpreadsheet,
  User as UserIcon,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { User, api } from '../api';

export type NavKey = 'my-leads' | 'follow-up' | 'monitoring-team' | 'new-lead' | 'lead-detail' | 'downline-leads';

interface LayoutProps {
  user: User;
  activeNav: NavKey;
  title: string;
  subtitle: string;
  onNavigate: (key: NavKey) => void;
  onLogout: () => void;
  leadCount?: number;
  children: React.ReactNode;
}

export function Layout({
  user,
  activeNav,
  title,
  subtitle,
  onNavigate,
  onLogout,
  leadCount = 0,
  children,
}: LayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isSpv = user.role === 'SPV';
  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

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
      className={`w-full flex items-center justify-between h-[38px] rounded-lg transition-colors text-[13px] ${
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
            <div className="text-[9px] font-semibold tracking-wider text-[#C59B48]">DDNM PORTAL</div>
          </div>
        </div>
        <button className="lg:hidden text-white/70 hover:text-white" onClick={() => setDrawerOpen(false)}>
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* User Summary */}
      <div className="px-3.5 pt-3.5 pb-2">
        <div className="p-3 rounded-[10px] bg-white/[0.06] border border-white/10 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-[34px] h-[34px] rounded-lg bg-[#5B2C91] border border-white/15 flex items-center justify-center text-[12px] font-bold">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-white truncate">{user.name}</div>
              <div className="text-[11px] text-[#C4B5DE] truncate">{user.position}</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-[#EDE9FE]">
              NIK {user.nik}
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-[10px] font-semibold text-emerald-300 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {user.attendanceToday}
            </span>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5">
        {navItem('Dashboard', <LayoutGrid className="w-4 h-4" />, false, () => onNavigate('my-leads'))}

        <div className="pt-3 pb-1 px-3 text-[10px] font-semibold tracking-wider text-[#9A8AB8]">ACTIVITY</div>
        {navItem(
          'My Leads',
          <FileText className="w-4 h-4" />,
          activeNav === 'my-leads' || activeNav === 'new-lead',
          () => onNavigate('my-leads'),
          leadCount
        )}
        {navItem(
          'Follow Up',
          <CheckCircle2 className="w-4 h-4" />,
          activeNav === 'follow-up' || activeNav === 'lead-detail',
          () => onNavigate('follow-up')
        )}
        {isSpv &&
          navItem(
            'Monitoring Team',
            <Users className="w-4 h-4" />,
            activeNav === 'monitoring-team' || activeNav === 'downline-leads',
            () => onNavigate('monitoring-team')
          )}

        <div className="pt-3 pb-1 px-3 text-[10px] font-semibold tracking-wider text-[#9A8AB8]">ATTENDANCE</div>
        {navItem('My Leaves', <Calendar className="w-4 h-4" />, false, () => alert('Modul My Leaves siap di Fase 2.'))}

        <div className="pt-3 pb-1 px-3 text-[10px] font-semibold tracking-wider text-[#9A8AB8]">REPORTING</div>
        {navItem('Leads Report (XLSX)', <FileSpreadsheet className="w-4 h-4" />, false, () =>
          api.downloadReport('my').catch((e) => alert(e.message))
        )}
        {isSpv &&
          navItem('Team Report (XLSX)', <FileSpreadsheet className="w-4 h-4" />, false, () =>
            api.downloadReport('team').catch((e) => alert(e.message))
          )}

        <div className="pt-3 pb-1 px-3 text-[10px] font-semibold tracking-wider text-[#9A8AB8]">ACCOUNT</div>
        {navItem('Profile & Upline', <UserIcon className="w-4 h-4" />, false, () =>
          alert(`NIK: ${user.nik}\nNama: ${user.name}\nKode MKT: ${user.mktCodes}\nUpline: ${user.uplineNik || '-'}`)
        )}
      </nav>

      {/* Footer */}
      <div className="h-[44px] px-4 flex items-center justify-between bg-[#250F40] border-t border-white/10 text-[11px]">
        <span className="text-[#A799C4]">Bank Muamalat</span>
        <span className="font-semibold text-[#C59B48]">DDNM v2.1</span>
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
        <header className="sticky top-0 z-20 h-[62px] lg:h-[68px] bg-white border-b border-[#E5E7EB] px-4 lg:px-7 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-[#374151] hover:bg-gray-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[15px] lg:text-[18px] font-bold text-[#111827] truncate">{title}</h1>
              <p className="text-[11px] lg:text-[12px] text-[#6B7280] truncate">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="h-[34px] px-2.5 lg:px-3 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center gap-1.5 text-[12px] font-medium text-[#374151]">
              <UserIcon className="w-3.5 h-3.5 text-[#5B2C91]" />
              <span className="hidden sm:inline">{user.name}</span>
              <span>({user.nik})</span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="h-[34px] px-2.5 lg:px-3 rounded-lg bg-white border border-[#E5E7EB] hover:bg-gray-50 flex items-center gap-1.5 text-[12px] font-medium text-[#374151]"
            >
              <LogOut className="w-3.5 h-3.5 text-[#6B7280]" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-7 max-w-[1280px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}

