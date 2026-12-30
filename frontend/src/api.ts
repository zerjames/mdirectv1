export interface UserTarget {
  targetId: string;
  name: string;
  targetValue: number;
  description?: string | null;
}

export interface UplineNode {
  level: number;
  userId?: string | null;
  salesAccount?: string | null;
  name?: string | null;
  positionName: string;
  unitName?: string | null;
  region?: string | null;
}

export interface WorkSchedule {
  startTime: string;
  cutoffTime: string;
  timezone: string;
  timezoneLabel: string;
}

export interface User {
  userId: string;
  username: string;
  salesAccount: string;
  nik: string;
  name: string;
  position: string;
  positionCode?: string | null;
  positionId?: string | null;
  assignmentId?: string | null;
  unitId?: string | null;
  unitCode?: string | null;
  unitName: string;
  region?: string | null;
  role: 'RM' | 'SPV' | 'HQ';
  roles?: string[];
  canMonitorTeam?: boolean;
  mktCodes: string;
  uplineNik?: string | null;
  uplineSalesAccount?: string | null;
  uplineName?: string | null;
  uplinePositionName?: string | null;
  uplineChain?: UplineNode[];
  attendanceToday?: string | null;
  attendanceCheckedInAt?: string | null;
  workSchedule?: WorkSchedule;
  targets?: UserTarget[];
  unreadContentCount?: number;
}

export interface Lead {
  leadId: string;
  customerId?: string;
  referenceNo: string;
  clientName: string;
  customerCategory: string;
  customerCategoryCode?: string;
  leadsType: string;
  leadTypeCode?: string;
  source: string;
  sourceCode?: string;
  segment: string;
  segmentCode?: string;
  product: string;
  productCode?: string;
  unitId?: string | null;
  unitCode?: string | null;
  unitName?: string;
  unitRegion?: string | null;
  amount: number;
  currencyCode?: string;
  status: string;
  statusClassCode?: 'OPEN' | 'PENDING' | 'CLOSED' | string;
  statusCode?: string;
  statusName?: string;
  dueDate: string;
  expiredDate?: string | null;
  closedAt?: string | null;
  remarks: string;
  ownerUserId?: string;
  ownerNik: string;
  ownerName?: string;
  actionedToday: boolean;
  lastVisitLocation?: string | null;
  lastVisitLat?: number | null;
  lastVisitLng?: number | null;
  lastActivitySummary?: string | null;
  photoCount?: number;
  commentCount?: number;
  closedResult?: string | null;
  createdAt: string;
  isOverdue?: boolean;
  isClosedBySystem?: boolean;
}

export interface LeadActivity {
  leadActivityId: string;
  leadId: string;
  actorNik: string;
  actorName?: string;
  activityTypeCode?: string;
  activityType: string;
  statusCode?: string;
  activityResult: string;
  statusAfter: string;
  statusClassCode?: string;
  nextActionDate?: string | null;
  remarks?: string | null;
  photoKeys?: string[];
  photoUrls?: string[];
  visitPhotoPath?: string | null;
  visitPhotoName?: string | null;
  visitLocation?: string | null;
  visitLat?: number | null;
  visitLng?: number | null;
  occurredAt?: string;
  createdAt: string;
}

export interface LeadEvent {
  eventId: string;
  leadId: string;
  eventTypeCode: string;
  eventTypeName: string;
  actorNik?: string | null;
  actorName: string;
  previousOwnerName?: string | null;
  previousOwnerSalesAccount?: string | null;
  newOwnerName?: string | null;
  newOwnerSalesAccount?: string | null;
  newStatusName?: string | null;
  statusAfter?: string;
  remarks?: string | null;
  occurredAt: string;
  createdAt: string;
}

export interface PipelineEntry {
  id: string;
  source: 'ACTIVITY' | 'EVENT';
  title: string;
  detail?: string | null;
  statusAfter: string;
  actorName?: string | null;
  remarks?: string | null;
  nextActionDate?: string | null;
  photoUrls?: string[];
  visitPhotoPath?: string | null;
  visitPhotoName?: string | null;
  visitLocation?: string | null;
  visitLat?: number | null;
  visitLng?: number | null;
  occurredAt: string;
  createdAt: string;
}

export interface LeadComment {
  leadCommentId: string;
  leadId: string;
  authorNik: string;
  authorName: string;
  authorRole: string;
  commentText: string;
  createdAt: string;
}

export interface TeamMember {
  userId: string;
  username?: string;
  salesAccount: string;
  nik: string;
  name: string;
  position: string;
  role?: 'RM' | 'SPV' | 'HQ';
  unitId?: string | null;
  unitCode?: string | null;
  unitName?: string;
  region?: string | null;
  mktCodes: string;
  attendanceToday: string;
  actionedCount: number;
  totalLeads?: number;
  activeLeads?: number;
  closedTotal?: number;
  closedWon?: number;
  closedLost?: number;
  activeCount: number;
  closedCount: number;
  closedWonCount?: number;
  overdueCount?: number;
  totalCalls?: number;
  totalVisits?: number;
  rangeDays?: number;
  cutiDays?: number;
  activeWorkDays?: number;
  avgCallPerDay?: number;
  avgVisitPerDay?: number;
  onLeave?: boolean;
  performanceStatus?: 'RED' | 'YELLOW' | 'GREEN' | 'CUTI' | string;
}

export interface MonitoringTeamResponse {
  supervisor: User;
  members: TeamMember[];
  startDate?: string;
  endDate?: string;
  rangeDays?: number;
  callTargetPerDay?: number;
  visitTargetPerDay?: number;
}

export interface AssignableRm {
  userId: string;
  username?: string;
  salesAccount: string;
  nik: string;
  name: string;
  position: string;
  unitId?: string | null;
  unitCode?: string | null;
  unitName?: string;
  region?: string | null;
  role: 'RM';
  attendanceToday?: string;
  inMyTeam?: boolean;
}

export interface MasterItem {
  id: string;
  code: string;
  name: string;
}

export interface MasterData {
  activities: {
    id?: string;
    activityId: string;
    code?: string;
    name: string;
    requiresGeotag: boolean;
    category?: 'CALL' | 'VISIT' | 'OTHER' | string;
  }[];
  activityResults: {
    id?: string;
    activityResultId: string;
    code?: string;
    name: string;
    statusClassCode?: string;
    status: 'Open' | 'Pending' | 'Closed';
  }[];
  segments: string[];
  products: string[];
  segmentItems?: MasterItem[];
  productItems?: MasterItem[];
  customerCategories?: MasterItem[];
  leadTypes?: MasterItem[];
  leadSources?: MasterItem[];
  workModes?: MasterItem[];
  leaveTypes?: MasterItem[];
  leaveStatuses?: MasterItem[];
  workSchedule?: WorkSchedule;
  settings: Record<string, string>;
}

export interface AttendanceRecord {
  checkedIn: boolean;
  attendanceId?: string | null;
  businessDate: string;
  workModeId?: string | null;
  workModeCode?: string | null;
  workModeName?: string | null;
  leaveRequestId?: string | null;
  checkedInAt?: string | null;
}

export interface LeaveRequest {
  leaveRequestId: string;
  applicantUserId: string;
  applicantName: string;
  applicantSalesAccount: string;
  applicantPosition?: string;
  applicantUnitName?: string;
  approverPositionId?: string;
  approverPositionName: string;
  leaveTypeId: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  statusId: string;
  statusCode: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  statusName: string;
  startDate: string;
  endDate: string;
  reason: string;
  attachmentKeys?: string[];
  attachmentUrls?: string[];
  submittedAt: string;
  decidedByName?: string | null;
  decidedAt?: string | null;
  canApprove?: boolean;
}

export interface DashboardSummary {
  startDate?: string;
  endDate?: string;
  rangeDays?: number;
  activeDays?: number;
  activeRmCount?: number;
  totalCalls?: number;
  totalVisits?: number;
  avgCallPerDay?: number;
  avgVisitPerDay?: number;
  callTargetPerDay?: number;
  visitTargetPerDay?: number;
  dailySummary: {
    leadsCreated: number;
    followUpActivities: number;
    leadsFollowedUp: number;
  };
  activityTrend: {
    dateKey: string;
    visit: number;
    call: number;
    total: number;
  }[];
  targets: UserTarget[];
  unreadContentCount: number;
}

export interface VisitMapApiItem {
  id: string;
  leadId: string;
  clientName: string;
  rmUserId: string;
  rmNik: string;
  rmName: string;
  branchId?: string | null;
  branchCode?: string | null;
  branchName?: string | null;
  branchRegion?: string | null;
  bmName?: string | null;
  product: string;
  status: string;
  statusCode?: string | null;
  statusName?: string | null;
  closedResult?: string | null;
  amount: number;
  activityType: string;
  activityResult: string;
  visitLocation: string;
  lat: number;
  lng: number;
  visitedAt: string;
  photoPath?: string | null;
  photoName?: string | null;
}

export interface ReportPreviewItem {
  recordDate: string | null;
  salesAccount: string;
  upline: string;
  referenceNo: string;
  clientName: string;
  leadsType: string;
  activity: string;
  result: string;
  createdDate: string | null;
  expiredDate: string | null;
  closeDate: string | null;
  product: string;
  productCategory: string;
  amount: number;
  status: string;
  aging: number;
  remarks: string;
}

export interface ReportPreviewResponse {
  items: ReportPreviewItem[];
  totalRows: number;
  totalAmount: number;
  page: number;
  size: number;
  totalPages: number;
}

const TOKEN_KEY = 'mdirect_jwt';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(t: string | null) {
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

export const SESSION_EXPIRED_EVENT = 'mdirect:session-expired';

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export function reportApiError(error: unknown) {
  if (error instanceof ApiError && error.status === 401) return;
  window.alert(error instanceof Error ? error.message : 'Tidak dapat memuat data dari server.');
}

async function request(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let res: Response;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new ApiError(0, 'Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.');
  }
  if (!res.ok) {
    const fallback: Record<number, string> = {
      401: 'Sesi login sudah berakhir. Silakan login kembali.',
      403: 'Anda tidak memiliki akses untuk tindakan ini.',
      409: 'Data telah berubah. Muat ulang sebelum mencoba lagi.',
      413: 'File melebihi batas ukuran upload.',
    };
    const err = await res.json().catch(() => null);
    if (res.status === 401 && path !== '/api/v1/auth/login' && getToken() === token) {
      setToken(null);
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    throw new ApiError(res.status, err?.message || fallback[res.status] || 'Terjadi kesalahan server.');
  }
  return res;
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  return (await request(path, options)).json();
}

export interface CreateLeadInput {
  referenceNo: string;
  clientName: string;
  customerCategoryId: string;
  segmentId: string;
  productId: string;
  leadTypeId: string;
  currencyCode: string;
  amount: number;
  remarks?: string;
}

export const api = {
  login: (identifier: string, password: string) =>
    req<{ token: string; user: User }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),
  logout: () =>
    req<{ message: string }>('/api/v1/auth/logout', { method: 'POST' }),
  me: () => req<User>('/api/v1/auth/me'),
  master: () => req<MasterData>('/api/v1/master'),
  todayAttendance: () => req<AttendanceRecord>('/api/v1/attendance/today'),
  checkIn: (workMode: string) =>
    req<AttendanceRecord>('/api/v1/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ workMode }),
    }),
  myLeaves: () => req<LeaveRequest[]>('/api/v1/leaves/my'),
  teamLeaveApprovals: () => req<LeaveRequest[]>('/api/v1/leaves/approvals'),
  submitLeave: (payload: { leaveTypeId: string; startDate: string; endDate: string; reason: string }) =>
    req<{ leaveRequestId: string; statusCode: string; message: string }>('/api/v1/leaves', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  decideLeave: (leaveId: string, decision: 'APPROVED' | 'REJECTED') =>
    req<{ leaveRequestId: string; statusCode: string; message: string }>(`/api/v1/leaves/${leaveId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),
  dashboardSummary: (params?: { startDate?: string; endDate?: string }) => {
    const q = new URLSearchParams();
    if (params?.startDate) q.set('startDate', params.startDate);
    if (params?.endDate) q.set('endDate', params.endDate);
    const qs = q.toString();
    return req<DashboardSummary>(`/api/v1/dashboard/summary${qs ? `?${qs}` : ''}`);
  },
  myLeads: (params?: { status?: string; ref?: string; client?: string; scope?: 'my' | 'team' }) => {
    const q = new URLSearchParams();
    if (params?.scope) q.set('scope', params.scope);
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
  createLead: (payload: CreateLeadInput) =>
    req<Lead>('/api/v1/leads', { method: 'POST', body: JSON.stringify(payload) }),
  leadDetail: (leadId: string) =>
    req<{
      lead: Lead;
      canEdit: boolean;
      canReassign?: boolean;
      activities: LeadActivity[];
      events?: LeadEvent[];
      pipeline?: PipelineEntry[];
      comments: LeadComment[];
    }>(`/api/v1/leads/${leadId}`),
  reassignLead: (leadId: string, payload: { targetUserId: string; reason?: string }) =>
    req<{
      message: string;
      eventId?: string | null;
      previousOwnerUserId: string;
      newOwnerUserId: string;
      lead: Lead;
    }>(`/api/v1/leads/${leadId}/reassign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reassignBulkLeads: (payload: { sourceUserId: string; targetUserId: string; reason?: string }) =>
    req<{
      message: string;
      movedCount: number;
      sourceOwnerUserId: string;
      targetOwnerUserId: string;
      movedLeadIds: string[];
      eventIds: string[];
    }>('/api/v1/leads/reassign-bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitFollowUp: (leadId: string, formData: FormData) =>
    req<{ message: string }>(`/api/v1/leads/${leadId}/follow-up`, {
      method: 'POST',
      body: formData,
    }),
  addComment: (leadId: string, commentText: string) =>
    req<{ leadCommentId: string }>(`/api/v1/leads/${leadId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ commentText }),
    }),
  monitoringTeam: (params?: { startDate?: string; endDate?: string }) => {
    const q = new URLSearchParams();
    if (params?.startDate) q.set('startDate', params.startDate);
    if (params?.endDate) q.set('endDate', params.endDate);
    const qs = q.toString();
    return req<MonitoringTeamResponse>(`/api/v1/team${qs ? `?${qs}` : ''}`);
  },
  assignableRms: (excludeUserId?: string) => {
    const qs = excludeUserId ? `?excludeUserId=${encodeURIComponent(excludeUserId)}` : '';
    return req<AssignableRm[]>(`/api/v1/team/rms${qs}`);
  },
  downlineLeads: (memberKey: string, params?: { status?: string; ref?: string; client?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.ref) q.set('ref', params.ref);
    if (params?.client) q.set('client', params.client);
    const qs = q.toString();
    return req<{ staff: User; leads: Lead[] }>(
      `/api/v1/team/${encodeURIComponent(memberKey)}/leads${qs ? `?${qs}` : ''}`
    );
  },
  teamVisits: (params?: { startDate?: string; endDate?: string }) => {
    const q = new URLSearchParams();
    if (params?.startDate) q.set('startDate', params.startDate);
    if (params?.endDate) q.set('endDate', params.endDate);
    const qs = q.toString();
    return req<VisitMapApiItem[]>(`/api/v1/team/visits${qs ? `?${qs}` : ''}`);
  },
  reportPreview: (
    scope: 'my' | 'team',
    filters?: {
      startDate?: string;
      endDate?: string;
      leadTypeId?: string;
      leadsType?: string;
      rmUserId?: string;
      page?: number;
      size?: number;
    }
  ) => {
    const q = new URLSearchParams();
    q.set('scope', scope);
    if (filters?.startDate) q.set('startDate', filters.startDate);
    if (filters?.endDate) q.set('endDate', filters.endDate);
    if (filters?.leadTypeId) q.set('leadTypeId', filters.leadTypeId);
    if (filters?.leadsType) q.set('leadsType', filters.leadsType);
    if (scope === 'team' && filters?.rmUserId) q.set('rmUserId', filters.rmUserId);
    if (filters?.page !== undefined) q.set('page', String(filters.page));
    if (filters?.size !== undefined) q.set('size', String(filters.size));
    return req<ReportPreviewResponse>(`/api/v1/reports/preview?${q.toString()}`);
  },
  downloadReport: async (
    scope: 'my' | 'team',
    filters?: {
      startDate?: string;
      endDate?: string;
      leadTypeId?: string;
      leadsType?: string;
      rmUserId?: string;
    }
  ): Promise<{ downloaded: boolean; rowCount: number }> => {
    const q = new URLSearchParams();
    q.set('scope', scope);
    if (filters?.startDate) q.set('startDate', filters.startDate);
    if (filters?.endDate) q.set('endDate', filters.endDate);
    if (filters?.leadTypeId) q.set('leadTypeId', filters.leadTypeId);
    if (filters?.leadsType) q.set('leadsType', filters.leadsType);
    if (scope === 'team' && filters?.rmUserId) q.set('rmUserId', filters.rmUserId);
    const res = await request(`/api/v1/reports/export?${q.toString()}`);
    const rowCountHeader = res.headers.get('X-Report-Row-Count');
    const rowCount = rowCountHeader !== null ? Number(rowCountHeader) : -1;
    if (rowCount === 0) {
      return { downloaded: false, rowCount: 0 };
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename=([^;]+)/i);
    a.download = match ? match[1].replace(/^["']|["']$/g, '').trim() : `MDirect-Leads-Report-${scope}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    return { downloaded: true, rowCount };
  },
};

export function formatIDR(amount: number, currencyCode = 'IDR') {
  const num = new Intl.NumberFormat('id-ID').format(Number(amount || 0));
  if (!currencyCode || currencyCode.toUpperCase() === 'IDR') return 'Rp ' + num;
  return `${currencyCode.toUpperCase()} ${num}`;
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
