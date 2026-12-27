import React, { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken, User, reportApiError, SESSION_EXPIRED_EVENT } from './api';
import { Layout, NavKey } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MyLeadsPage } from './pages/MyLeadsPage';
import { NewOwnLeadPage } from './pages/NewOwnLeadPage';
import { LeadDetailPage } from './pages/LeadDetailPage';
import { MonitoringTeamPage } from './pages/MonitoringTeamPage';
import { MyLeavesPage } from './pages/MyLeavesPage';
import { MorningCheckInModal } from './components/MorningCheckInModal';
import type { MyLeadsQuickFilter } from './utils/leadPriority';
import {
  CheckInMode,
  DailyCheckInRecord,
  formatWibClock,
  getDailyCheckIn,
  getWibDateKey,
  saveDailyCheckIn,
} from './utils/checkInStorage';

interface RouteState {
  page: NavKey;
  selectedLeadId: string | null;
  returnPage: NavKey;
  selectedDownlineNik: string;
  selectedDownlineName: string;
  myLeadsQuickFilter?: MyLeadsQuickFilter;
}

const ROUTE_STORAGE_KEY = 'mdirect_nav_state';

function parseQuickFilterParam(): MyLeadsQuickFilter {
  const f = new URLSearchParams(window.location.search).get('filter');
  if (f === 'follow-up' || f === 'overdue' || f === 'priority') return f;
  return 'all';
}

function parseRouteFromLocation(saved?: Partial<RouteState> | null): RouteState {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const fallbackReturn: NavKey = saved?.returnPage || 'dashboard';

  if (path === '/my-leads') {
    return {
      page: 'my-leads',
      selectedLeadId: null,
      returnPage: 'my-leads',
      selectedDownlineNik: '',
      selectedDownlineName: '',
      myLeadsQuickFilter: parseQuickFilterParam(),
    };
  }
  if (path === '/follow-up') {
    return {
      page: 'my-leads',
      selectedLeadId: null,
      returnPage: 'my-leads',
      selectedDownlineNik: '',
      selectedDownlineName: '',
      myLeadsQuickFilter: 'follow-up',
    };
  }
  if (path === '/my-leads/new') {
    return {
      page: 'new-lead',
      selectedLeadId: null,
      returnPage: saved?.returnPage === 'dashboard' ? 'dashboard' : 'my-leads',
      selectedDownlineNik: '',
      selectedDownlineName: '',
    };
  }
  if (path === '/my-leaves') {
    return {
      page: 'my-leaves',
      selectedLeadId: null,
      returnPage: 'dashboard',
      selectedDownlineNik: '',
      selectedDownlineName: '',
    };
  }
  if (path === '/leave-requests') {
    return {
      page: 'leave-requests',
      selectedLeadId: null,
      returnPage: 'dashboard',
      selectedDownlineNik: '',
      selectedDownlineName: '',
    };
  }
  if (path === '/monitoring-team') {
    return {
      page: 'monitoring-team',
      selectedLeadId: null,
      returnPage: 'monitoring-team',
      selectedDownlineNik: '',
      selectedDownlineName: '',
    };
  }
  const downlineMatch = path.match(/^\/monitoring-team\/([^/]+)$/);
  if (downlineMatch) {
    const key = decodeURIComponent(downlineMatch[1]);
    return {
      page: 'downline-leads',
      selectedLeadId: null,
      returnPage: 'monitoring-team',
      selectedDownlineNik: key,
      selectedDownlineName: saved?.selectedDownlineNik === key ? saved.selectedDownlineName || '' : '',
    };
  }
  const leadMatch = path.match(/^\/leads\/([0-9a-fA-F-]+)$/);
  if (leadMatch) {
    return {
      page: 'lead-detail',
      selectedLeadId: leadMatch[1],
      returnPage: fallbackReturn === 'lead-detail' ? 'my-leads' : fallbackReturn,
      selectedDownlineNik: saved?.selectedDownlineNik || '',
      selectedDownlineName: saved?.selectedDownlineName || '',
      myLeadsQuickFilter: saved?.myLeadsQuickFilter || 'all',
    };
  }
  if (path === '/dashboard') {
    return {
      page: 'dashboard',
      selectedLeadId: null,
      returnPage: 'dashboard',
      selectedDownlineNik: '',
      selectedDownlineName: '',
    };
  }

  if (saved?.page) {
    if ((saved.page as string) === 'follow-up') {
      return {
        page: 'my-leads',
        selectedLeadId: null,
        returnPage: 'my-leads',
        selectedDownlineNik: '',
        selectedDownlineName: '',
        myLeadsQuickFilter: 'follow-up',
      };
    }
    if (saved.page === 'lead-detail' && !saved.selectedLeadId) {
      return {
        page: 'my-leads',
        selectedLeadId: null,
        returnPage: 'my-leads',
        selectedDownlineNik: '',
        selectedDownlineName: '',
        myLeadsQuickFilter: saved.myLeadsQuickFilter || 'all',
      };
    }
    if (saved.page === 'downline-leads' && !saved.selectedDownlineNik) {
      return {
        page: 'monitoring-team',
        selectedLeadId: null,
        returnPage: 'monitoring-team',
        selectedDownlineNik: '',
        selectedDownlineName: '',
      };
    }
    return {
      page: saved.page,
      selectedLeadId: saved.selectedLeadId ?? null,
      returnPage: saved.returnPage || 'dashboard',
      selectedDownlineNik: saved.selectedDownlineNik || '',
      selectedDownlineName: saved.selectedDownlineName || '',
      myLeadsQuickFilter: saved.myLeadsQuickFilter || 'all',
    };
  }

  return {
    page: 'dashboard',
    selectedLeadId: null,
    returnPage: 'dashboard',
    selectedDownlineNik: '',
    selectedDownlineName: '',
    myLeadsQuickFilter: 'all',
  };
}

function buildPathForRoute(state: RouteState): string {
  switch (state.page) {
    case 'my-leads':
      return state.myLeadsQuickFilter && state.myLeadsQuickFilter !== 'all'
        ? `/my-leads?filter=${encodeURIComponent(state.myLeadsQuickFilter)}`
        : '/my-leads';
    case 'new-lead':
      return '/my-leads/new';
    case 'my-leaves':
      return '/my-leaves';
    case 'leave-requests':
      return '/leave-requests';
    case 'monitoring-team':
      return '/monitoring-team';
    case 'downline-leads':
      return state.selectedDownlineNik
        ? `/monitoring-team/${encodeURIComponent(state.selectedDownlineNik)}`
        : '/monitoring-team';
    case 'lead-detail':
      return state.selectedLeadId ? `/leads/${encodeURIComponent(state.selectedLeadId)}` : '/my-leads';
    case 'dashboard':
    default:
      return '/dashboard';
  }
}

function readSavedRoute(): Partial<RouteState> | null {
  try {
    const raw = sessionStorage.getItem(ROUTE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<RouteState>;
  } catch {
    return null;
  }
}

function writeSavedRoute(state: RouteState) {
  try {
    sessionStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function isSupervisorRole(u: User): boolean {
  return Boolean(u.canMonitorTeam || u.role === 'SPV' || u.role === 'HQ');
}

function guardRouteForUser(state: RouteState, u: User): RouteState {
  if (
    !isSupervisorRole(u) &&
    (state.page === 'monitoring-team' || state.page === 'downline-leads' || state.page === 'leave-requests')
  ) {
    return {
      page: 'dashboard',
      selectedLeadId: null,
      returnPage: 'dashboard',
      selectedDownlineNik: '',
      selectedDownlineName: '',
      myLeadsQuickFilter: 'all',
    };
  }
  return state;
}

export default function App() {
  const initialRoute = parseRouteFromLocation(readSavedRoute());

  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState<NavKey>(initialRoute.page);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(initialRoute.selectedLeadId);
  const [selectedLeadMeta, setSelectedLeadMeta] = useState<{
    clientName: string;
    referenceNo: string;
    leadsType: string;
  } | null>(null);
  const [returnPage, setReturnPage] = useState<NavKey>(initialRoute.returnPage);
  const [selectedDownlineNik, setSelectedDownlineNik] = useState<string>(initialRoute.selectedDownlineNik);
  const [selectedDownlineName, setSelectedDownlineName] = useState<string>(initialRoute.selectedDownlineName);
  const [myLeadsQuickFilter, setMyLeadsQuickFilter] = useState<MyLeadsQuickFilter>(
    initialRoute.myLeadsQuickFilter || 'all'
  );
  const [myLeadCount, setMyLeadCount] = useState<number>(0);
  const [checkInRecord, setCheckInRecord] = useState<DailyCheckInRecord | null>(null);
  const [cutoffTime, setCutoffTime] = useState<string>('17:00');
  const [checkInBypassedForLeave, setCheckInBypassedForLeave] = useState<boolean>(false);

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    setMyLeadCount(0);
    setSelectedLeadMeta(null);
    setSelectedDownlineName('');
    setSelectedDownlineNik('');
    setSelectedLeadId(null);
    setMyLeadsQuickFilter('all');
    setCheckInRecord(null);
    setCheckInBypassedForLeave(false);
    setPage('dashboard');
    setReturnPage('dashboard');
    try {
      sessionStorage.removeItem(ROUTE_STORAGE_KEY);
    } catch {
      // ignore
    }
    window.history.replaceState(null, '', '/');
  }, []);

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, clearSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clearSession);
  }, [clearSession]);

  const applyRoute = useCallback((next: RouteState, historyMode: 'push' | 'replace' | 'none' = 'push') => {
    const normalized: RouteState = {
      ...next,
      myLeadsQuickFilter: next.myLeadsQuickFilter || 'all',
    };
    setPage(normalized.page);
    setSelectedLeadId(normalized.selectedLeadId);
    setReturnPage(normalized.returnPage);
    setSelectedDownlineNik(normalized.selectedDownlineNik);
    setSelectedDownlineName(normalized.selectedDownlineName);
    setMyLeadsQuickFilter(normalized.myLeadsQuickFilter || 'all');
    if (normalized.page !== 'lead-detail') {
      setSelectedLeadMeta(null);
    }
    writeSavedRoute(normalized);
    const targetPath = buildPathForRoute(normalized);
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (historyMode === 'push' && currentFull !== targetPath) {
      window.history.pushState(null, '', targetPath);
    } else if (historyMode === 'replace' && currentFull !== targetPath) {
      window.history.replaceState(null, '', targetPath);
    }
  }, []);

  const refreshMyLeadCount = useCallback(() => {
    api
      .myLeads({ status: 'ACTIVE' })
      .then((list) => setMyLeadCount(list.length))
      .catch(reportApiError);
  }, []);

  const syncAttendanceFromDb = useCallback(async (u: User, activeCutoff: string) => {
    try {
      const att = await api.todayAttendance();
      const todayKey = att.businessDate || getWibDateKey();
      const cached = getDailyCheckIn(u.userId, todayKey);
      if (att.checkedIn && att.workModeCode) {
        const dt = att.checkedInAt ? new Date(att.checkedInAt) : new Date();
        const mode = att.workModeCode as CheckInMode;
        const rec = saveDailyCheckIn(u.userId, {
          dateKey: todayKey,
          mode,
          checkedInAtWib: `${formatWibClock(dt)} WIB`,
          locationName:
            cached?.locationName ||
            (mode === 'CUTI'
              ? 'Cuti Disetujui'
              : mode === 'WFH'
              ? 'Lokasi Kerja Jarak Jauh (Terverifikasi)'
              : `${u.unitName || 'Kantor Cabang Bank Muamalat'} (Terverifikasi)`),
          cutoffTime: activeCutoff,
        });
        setCheckInRecord(rec);
        setUser((prev) => (prev ? { ...prev, attendanceToday: mode } : prev));
      } else {
        setCheckInRecord(null);
      }
    } catch (error) {
      reportApiError(error);
      if (u.attendanceToday) {
        const todayKey = getWibDateKey();
        const dt = u.attendanceCheckedInAt ? new Date(u.attendanceCheckedInAt) : new Date();
        setCheckInRecord({
          dateKey: todayKey,
          mode: u.attendanceToday as CheckInMode,
          checkedInAtWib: `${formatWibClock(dt)} WIB`,
          locationName: `${u.unitName || 'Kantor Cabang Bank Muamalat'} (Terverifikasi)`,
          cutoffTime: activeCutoff,
        });
      } else {
        setCheckInRecord(null);
      }
    }
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    api
      .me()
      .then(async (u) => {
        setUser(u);
        setCheckInBypassedForLeave(false);
        const restored = guardRouteForUser(parseRouteFromLocation(readSavedRoute()), u);
        applyRoute(restored, 'replace');
        refreshMyLeadCount();
        let activeCutoff = '17:00';
        try {
          const m = await api.master();
          if (m.settings?.cutoff_time) {
            activeCutoff = m.settings.cutoff_time;
            setCutoffTime(activeCutoff);
          }
        } catch (error) {
          reportApiError(error);
        }
        await syncAttendanceFromDb(u, activeCutoff);
      })
      .catch(reportApiError)
      .finally(() => setChecking(false));
  }, [applyRoute, refreshMyLeadCount, syncAttendanceFromDb]);

  useEffect(() => {
    if (!user) return;
    const handlePopState = () => {
      const parsed = guardRouteForUser(parseRouteFromLocation(readSavedRoute()), user);
      applyRoute(parsed, 'none');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user, applyRoute]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-[13px] text-[#6B7280]">
        Memuat M|Direct Portal...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onSuccess={async (u) => {
          setUser(u);
          setCheckInBypassedForLeave(false);
          const nextRoute = guardRouteForUser(
            window.location.pathname && window.location.pathname !== '/'
              ? parseRouteFromLocation(null)
              : {
                  page: 'dashboard',
                  selectedLeadId: null,
                  returnPage: 'dashboard',
                  selectedDownlineNik: '',
                  selectedDownlineName: '',
                  myLeadsQuickFilter: 'all',
                },
            u
          );
          applyRoute(nextRoute, 'replace');
          refreshMyLeadCount();
          let activeCutoff = '17:00';
          try {
            const m = await api.master();
            if (m.settings?.cutoff_time) {
              activeCutoff = m.settings.cutoff_time;
              setCutoffTime(activeCutoff);
            }
          } catch (error) {
            reportApiError(error);
          }
          await syncAttendanceFromDb(u, activeCutoff);
        }}
      />
    );
  }

  const isSpv = isSupervisorRole(user);

  const headerMeta: Record<NavKey, { title: string; subtitle: string }> = {
    dashboard: {
      title: 'Dashboard',
      subtitle: isSpv
        ? 'Ringkasan kehadiran tim, grafik aktivitas cabang, dan monitoring downline'
        : 'Ringkasan kinerja harian, grafik aktivitas, dan prioritas nasabah multi-produk',
    },
    'my-leads': {
      title: 'My Leads',
      subtitle: 'Kelola antrean follow up, prioritas nasabah, campaign leads HO, dan own leads Anda',
    },
    'new-lead': {
      title: 'Input New Own Lead',
      subtitle: 'Catat prospek baru dari aktivitas NTB, Walk-In Customer, atau hasil event',
    },
    'my-leaves': {
      title: 'Pengajuan Cuti / Izin (My Leaves)',
      subtitle: 'Ajukan cuti atau izin harian agar status kehadiran tercatat di database',
    },
    'leave-requests': {
      title: 'Persetujuan Cuti Tim (Leave Requests)',
      subtitle: 'Tinjau dan proses permohonan cuti/izin dari tim di bawah posisi Anda',
    },
    'lead-detail': {
      title: selectedLeadMeta?.clientName || 'Detail & Follow Up Nasabah',
      subtitle: selectedLeadMeta
        ? `Ref ${selectedLeadMeta.referenceNo} · ${selectedLeadMeta.leadsType}`
        : 'Data prospek, formulir follow up, riwayat pipeline kronologis, dan komentar coaching',
    },
    'monitoring-team': {
      title: 'Monitoring Team',
      subtitle: 'Hierarki posisi tim, status kehadiran harian, dan progres tindak lanjut leads',
    },
    'downline-leads': {
      title: selectedDownlineName ? `Monitoring Leads — ${selectedDownlineName}` : 'Monitoring Leads Downline',
      subtitle: 'Mode Monitoring Supervisor (Read-Only Data + Coaching Comment)',
    },
  };

  return (
    <Layout
      user={user}
      activeNav={page}
      returnNav={returnPage}
      title={headerMeta[page].title}
      subtitle={headerMeta[page].subtitle}
      leadCount={myLeadCount}
      onNavigate={(k) => {
        applyRoute({
          page: k,
          selectedLeadId: null,
          returnPage: k,
          selectedDownlineNik: '',
          selectedDownlineName: '',
          myLeadsQuickFilter: 'all',
        });
        refreshMyLeadCount();
      }}
      onLogout={async () => {
        try {
          await api.logout();
        } catch (error) {
          reportApiError(error);
        } finally {
          clearSession();
        }
      }}
    >
      {page === 'dashboard' && (
        <DashboardPage
          user={user}
          checkInRecord={checkInRecord}
          onCheckInUpdated={(rec) => {
            setCheckInRecord(rec);
            setUser((prev) => (prev ? { ...prev, attendanceToday: rec.mode } : prev));
          }}
          onNewLead={() => {
            applyRoute({
              page: 'new-lead',
              selectedLeadId: null,
              returnPage: 'dashboard',
              selectedDownlineNik: '',
              selectedDownlineName: '',
            });
          }}
          onOpenLead={(id) => {
            setSelectedLeadMeta(null);
            applyRoute({
              page: 'lead-detail',
              selectedLeadId: id,
              returnPage: 'dashboard',
              selectedDownlineNik: '',
              selectedDownlineName: '',
            });
          }}
          onNavigate={(k, opts) => {
            applyRoute({
              page: k,
              selectedLeadId: null,
              returnPage: k,
              selectedDownlineNik: '',
              selectedDownlineName: '',
              myLeadsQuickFilter: opts?.quickFilter || 'all',
            });
            refreshMyLeadCount();
          }}
          onSelectDownline={(memberKey, name) => {
            applyRoute({
              page: 'downline-leads',
              selectedLeadId: null,
              returnPage: 'monitoring-team',
              selectedDownlineNik: memberKey,
              selectedDownlineName: name || '',
            });
          }}
          onAttendanceChange={(att) => {
            setUser((prev) => (prev ? { ...prev, attendanceToday: att } : prev));
          }}
        />
      )}

      {page === 'my-leads' && (
        <MyLeadsPage
          mode="my"
          user={user}
          initialQuickFilter={myLeadsQuickFilter}
          onQuickFilterChange={(qf) => {
            setMyLeadsQuickFilter(qf);
            const nextState: RouteState = {
              page: 'my-leads',
              selectedLeadId: null,
              returnPage: 'my-leads',
              selectedDownlineNik: '',
              selectedDownlineName: '',
              myLeadsQuickFilter: qf,
            };
            writeSavedRoute(nextState);
            const targetPath = buildPathForRoute(nextState);
            if (`${window.location.pathname}${window.location.search}` !== targetPath) {
              window.history.replaceState(null, '', targetPath);
            }
          }}
          onNewLead={() => {
            applyRoute({
              page: 'new-lead',
              selectedLeadId: null,
              returnPage: 'my-leads',
              selectedDownlineNik: '',
              selectedDownlineName: '',
              myLeadsQuickFilter,
            });
          }}
          onOpenLead={(id) => {
            setSelectedLeadMeta(null);
            applyRoute({
              page: 'lead-detail',
              selectedLeadId: id,
              returnPage: 'my-leads',
              selectedDownlineNik: '',
              selectedDownlineName: '',
              myLeadsQuickFilter,
            });
          }}
        />
      )}

      {page === 'new-lead' && (
        <NewOwnLeadPage
          onBack={() => {
            const backTarget: NavKey = returnPage === 'dashboard' ? 'dashboard' : 'my-leads';
            applyRoute({
              page: backTarget,
              selectedLeadId: null,
              returnPage: backTarget,
              selectedDownlineNik: '',
              selectedDownlineName: '',
              myLeadsQuickFilter,
            });
          }}
          onCreated={() => {
            refreshMyLeadCount();
            applyRoute({
              page: 'my-leads',
              selectedLeadId: null,
              returnPage: 'my-leads',
              selectedDownlineNik: '',
              selectedDownlineName: '',
              myLeadsQuickFilter: 'all',
            });
          }}
        />
      )}

      {page === 'lead-detail' && selectedLeadId && (
        <LeadDetailPage
          leadId={selectedLeadId}
          user={user}
          onBack={() => {
            refreshMyLeadCount();
            applyRoute({
              page: returnPage,
              selectedLeadId: null,
              returnPage,
              selectedDownlineNik: returnPage === 'downline-leads' ? selectedDownlineNik : '',
              selectedDownlineName: returnPage === 'downline-leads' ? selectedDownlineName : '',
              myLeadsQuickFilter,
            });
          }}
          onLeadLoaded={(lead) =>
            setSelectedLeadMeta({
              clientName: lead.clientName,
              referenceNo: lead.referenceNo,
              leadsType: lead.leadsType,
            })
          }
          onUpdated={refreshMyLeadCount}
        />
      )}

      {(page === 'my-leaves' || page === 'leave-requests') && (
        <MyLeavesPage
          user={user}
          initialTab={page === 'leave-requests' ? 'approvals' : 'my'}
          onBack={() =>
            applyRoute({
              page: 'dashboard',
              selectedLeadId: null,
              returnPage: 'dashboard',
              selectedDownlineNik: '',
              selectedDownlineName: '',
            })
          }
          onAttendanceRefresh={() => syncAttendanceFromDb(user, cutoffTime)}
        />
      )}

      {page === 'monitoring-team' && (
        <MonitoringTeamPage
          onSelectMember={(memberKey, name) => {
            applyRoute({
              page: 'downline-leads',
              selectedLeadId: null,
              returnPage: 'monitoring-team',
              selectedDownlineNik: memberKey,
              selectedDownlineName: name || '',
            });
          }}
        />
      )}

      {page === 'downline-leads' && (
        <MyLeadsPage
          mode="downline"
          user={user}
          downlineNik={selectedDownlineNik}
          onNewLead={() => {}}
          onBackToTeam={() =>
            applyRoute({
              page: 'monitoring-team',
              selectedLeadId: null,
              returnPage: 'monitoring-team',
              selectedDownlineNik: '',
              selectedDownlineName: '',
            })
          }
          onStaffLoaded={(staff) => {
            setSelectedDownlineName(staff.name);
            writeSavedRoute({
              page: 'downline-leads',
              selectedLeadId: null,
              returnPage: 'monitoring-team',
              selectedDownlineNik,
              selectedDownlineName: staff.name,
            });
          }}
          onOpenLead={(id) => {
            setSelectedLeadMeta(null);
            applyRoute({
              page: 'lead-detail',
              selectedLeadId: id,
              returnPage: 'downline-leads',
              selectedDownlineNik,
              selectedDownlineName,
            });
          }}
        />
      )}

      {!checkInRecord && !checkInBypassedForLeave && page !== 'my-leaves' && page !== 'leave-requests' && (
        <MorningCheckInModal
          user={user}
          cutoffTime={cutoffTime}
          onCheckedIn={(rec) => {
            setCheckInRecord(rec);
            setUser((prev) => (prev ? { ...prev, attendanceToday: rec.mode } : prev));
          }}
          onProceedToLeave={() => {
            setCheckInBypassedForLeave(true);
            applyRoute({
              page: 'my-leaves',
              selectedLeadId: null,
              returnPage: 'dashboard',
              selectedDownlineNik: '',
              selectedDownlineName: '',
            });
          }}
        />
      )}
    </Layout>
  );
}
