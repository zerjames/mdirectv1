import React, { useEffect, useState } from 'react';
import { api, getToken, setToken, User } from './api';
import { Layout, NavKey } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { MyLeadsPage } from './pages/MyLeadsPage';
import { FollowUpPage } from './pages/FollowUpPage';
import { NewOwnLeadPage } from './pages/NewOwnLeadPage';
import { LeadDetailPage } from './pages/LeadDetailPage';
import { MonitoringTeamPage } from './pages/MonitoringTeamPage';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState<NavKey>('my-leads');
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [returnPage, setReturnPage] = useState<NavKey>('my-leads');
  const [selectedDownlineNik, setSelectedDownlineNik] = useState<string>('');
  const [myLeadCount, setMyLeadCount] = useState<number>(0);

  const refreshMyLeadCount = () => {
    api
      .myLeads({ status: 'ACTIVE' })
      .then((list) => setMyLeadCount(list.length))
      .catch(() => setMyLeadCount(0));
  };

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        setPage(u.role === 'SPV' ? 'monitoring-team' : 'my-leads');
        refreshMyLeadCount();
      })
      .catch(() => setToken(null))
      .finally(() => setChecking(false));
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-[13px] text-[#6B7280]">
        Memuat M|Direct DDNM...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onSuccess={(u) => {
          setUser(u);
          setPage(u.role === 'SPV' ? 'monitoring-team' : 'my-leads');
          refreshMyLeadCount();
        }}
      />
    );
  }

  const headerMeta: Record<NavKey, { title: string; subtitle: string }> = {
    'my-leads': {
      title: 'My Leads',
      subtitle: 'Kelola daftar campaign leads dari Kantor Pusat dan own leads Anda',
    },
    'follow-up': {
      title: 'Follow Up',
      subtitle: 'Antrean tindak lanjut harian berdasarkan prioritas jatuh tempo (Cut-off 17.00 WIB)',
    },
    'new-lead': {
      title: 'Input New Own Lead',
      subtitle: 'Catat prospek baru dari aktivitas NTB, Walk-In Customer, atau hasil event',
    },
    'lead-detail': {
      title: 'Detail & Follow Up Nasabah',
      subtitle: 'Data prospek, formulir follow up, riwayat pipeline kronologis, dan komentar coaching',
    },
    'monitoring-team': {
      title: 'Monitoring Team',
      subtitle: 'Hierarki downline, status kehadiran harian, dan progres tindak lanjut leads',
    },
    'downline-leads': {
      title: 'Monitoring Leads Downline',
      subtitle: 'Mode Monitoring Supervisor (Read-Only Data + Coaching Comment)',
    },
  };

  return (
    <Layout
      user={user}
      activeNav={page}
      title={headerMeta[page].title}
      subtitle={headerMeta[page].subtitle}
      leadCount={myLeadCount}
      onNavigate={(k) => {
        setPage(k);
        refreshMyLeadCount();
      }}
      onLogout={() => {
        setToken(null);
        setUser(null);
        setMyLeadCount(0);
      }}
    >
      {page === 'my-leads' && (
        <MyLeadsPage
          mode="my"
          onNewLead={() => setPage('new-lead')}
          onOpenLead={(id) => {
            setSelectedLeadId(id);
            setReturnPage('my-leads');
            setPage('lead-detail');
          }}
        />
      )}

      {page === 'follow-up' && (
        <FollowUpPage
          onOpenLead={(id) => {
            setSelectedLeadId(id);
            setReturnPage('follow-up');
            setPage('lead-detail');
          }}
        />
      )}

      {page === 'new-lead' && (
        <NewOwnLeadPage
          onBack={() => setPage('my-leads')}
          onCreated={() => {
            refreshMyLeadCount();
            setPage('my-leads');
          }}
        />
      )}

      {page === 'lead-detail' && selectedLeadId !== null && (
        <LeadDetailPage leadId={selectedLeadId} onBack={() => setPage(returnPage)} />
      )}

      {page === 'monitoring-team' && (
        <MonitoringTeamPage
          onSelectMember={(nik) => {
            setSelectedDownlineNik(nik);
            setPage('downline-leads');
          }}
        />
      )}

      {page === 'downline-leads' && (
        <MyLeadsPage
          mode="downline"
          downlineNik={selectedDownlineNik}
          onNewLead={() => {}}
          onBackToTeam={() => setPage('monitoring-team')}
          onOpenLead={(id) => {
            setSelectedLeadId(id);
            setReturnPage('downline-leads');
            setPage('lead-detail');
          }}
        />
      )}
    </Layout>
  );
}

