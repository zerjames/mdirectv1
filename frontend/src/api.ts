export interface User {
  userId: number;
  nik: string;
  name: string;
  position: string;
  role: 'RM' | 'SPV';
  mktCodes: string;
  uplineNik?: string;
  attendanceToday: string;
}

export interface Lead {
  leadId: number;
  referenceNo: string;
  clientName: string;
  customerCategory: string;
  leadsType: string;
  source: string;
  segment: string;
  product: string;
  amount: number;
  status: string;
  dueDate: string;
  remarks: string;
  ownerNik: string;
  actionedToday: boolean;
  lastVisitLocation?: string | null;
  lastVisitLat?: number | null;
  lastVisitLng?: number | null;
  lastActivitySummary?: string | null;
  createdAt: string;
}

export interface LeadActivity {
  leadActivityId: number;
  leadId: number;
  actorNik: string;
  activityType: string;
  activityResult: string;
  statusAfter: string;
  nextActionDate?: string | null;
  remarks?: string | null;
  visitPhotoPath?: string | null;
  visitPhotoName?: string | null;
  visitLocation?: string | null;
  visitLat?: number | null;
  visitLng?: number | null;
  createdAt: string;
}

export interface LeadComment {
  leadCommentId: number;
  leadId: number;
  authorNik: string;
  authorName: string;
  authorRole: string;
  commentText: string;
  createdAt: string;
}

export interface TeamMember {
  nik: string;
  name: string;
  position: string;
  mktCodes: string;
  attendanceToday: string;
  actionedCount: number;
  activeCount: number;
  closedCount: number;
}

export interface MasterData {
  activities: { activityId: number; name: string; requiresGeotag: boolean }[];
  activityResults: { activityResultId: number; name: string; status: 'Open' | 'Pending' | 'Closed' }[];
  segments: string[];
  products: string[];
  settings: Record<string, string>;
}

const TOKEN_KEY = 'mdirect_jwt';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(t: string | null) {
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Terjadi kesalahan server' }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  login: (nik: string, password: string) =>
    req<{ token: string; user: User }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ nik, password }),
    }),
  me: () => req<User>('/api/v1/auth/me'),
  master: () => req<MasterData>('/api/v1/master'),
  myLeads: (params?: { status?: string; ref?: string; client?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.ref) q.set('ref', params.ref);
    if (params?.client) q.set('client', params.client);
    const qs = q.toString();
    return req<Lead[]>(`/api/v1/leads${qs ? `?${qs}` : ''}`);
  },
  followUpQueue: () =>
    req<{ overdueCount: number; pendingCount: number; doneCount: number; totalActive: number; items: Lead[] }>(
      '/api/v1/leads/follow-up'
    ),
  createLead: (payload: Record<string, unknown>) =>
    req<Lead>('/api/v1/leads', { method: 'POST', body: JSON.stringify(payload) }),
  leadDetail: (leadId: number) =>
    req<{ lead: Lead; canEdit: boolean; activities: LeadActivity[]; comments: LeadComment[] }>(
      `/api/v1/leads/${leadId}`
    ),
  submitFollowUp: (leadId: number, formData: FormData) =>
    req<{ message: string }>(`/api/v1/leads/${leadId}/follow-up`, {
      method: 'POST',
      body: formData,
    }),
  addComment: (leadId: number, commentText: string) =>
    req<LeadComment>(`/api/v1/leads/${leadId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ commentText }),
    }),
  monitoringTeam: () => req<{ supervisor: User; members: TeamMember[] }>('/api/v1/team'),
  downlineLeads: (nik: string, params?: { status?: string; ref?: string; client?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.ref) q.set('ref', params.ref);
    if (params?.client) q.set('client', params.client);
    const qs = q.toString();
    return req<{ staff: User; leads: Lead[] }>(`/api/v1/team/${nik}/leads${qs ? `?${qs}` : ''}`);
  },
  downloadReport: async (scope: 'my' | 'team') => {
    const token = getToken();
    const res = await fetch(`/api/v1/reports/export?scope=${scope}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Gagal mengunduh report XLSX');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MDirect-DDNM-Report-${scope}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  },
};

export function formatIDR(amount: number) {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(Number(amount || 0));
}

export function formatDateID(iso?: string | null) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTimeID(iso?: string | null) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' · ' +
    d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  );
}

