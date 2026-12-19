import {
  AIAnalysisResult,
  BudgetItem,
  Contractor,
  ContractorScorecard,
  DashboardStats,
  Department,
  InfrastructureAsset,
  Issue,
  NotificationItem,
  SafeUser,
  Ward,
  WarrantyRecord,
  WeatherData,
  WorkOrder,
} from '../types';

const RAW_API_URL = (import.meta.env.VITE_API_URL || '/api').trim().replace(/\/+$/, '');
const API_BASE =
  RAW_API_URL === '/api' || RAW_API_URL.endsWith('/api')
    ? RAW_API_URL
    : `${RAW_API_URL}/api`;
const BACKEND_ORIGIN = API_BASE.startsWith('http') ? API_BASE.replace(/\/api$/, '') : '';
const TOKEN_KEY = 'civicsense_token';
const OFFLINE_KEY = 'civicsense_offline_drafts';

/** Resolves relative /uploads/... URLs against the deployed backend origin (cross-origin Vercel → Render). */
export function resolveMediaUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/uploads/') && BACKEND_ORIGIN) {
    return `${BACKEND_ORIGIN}${url}`;
  }
  return url;
}

function hydrateIssueMedia(issue: Issue): Issue {
  return {
    ...issue,
    image: resolveMediaUrl(issue.image),
    images: (issue.images || []).map((u) => resolveMediaUrl(u)),
    afterImage: issue.afterImage ? resolveMediaUrl(issue.afterImage) : undefined,
    verification: issue.verification
      ? {
          ...issue.verification,
          beforeImage: issue.verification.beforeImage ? resolveMediaUrl(issue.verification.beforeImage) : undefined,
          afterImage: issue.verification.afterImage ? resolveMediaUrl(issue.verification.afterImage) : undefined,
        }
      : undefined,
  };
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const json = await res.json().catch(() => ({ success: false, message: `HTTP ${res.status}` }));
  if (!res.ok) {
    throw new Error(json.message || `Request failed (${res.status})`);
  }
  return json;
}

// --- Offline Drafts (idempotent with clientSubmissionId) ---
export interface OfflineDraft {
  localId: string;
  clientSubmissionId: string;
  savedAt: string;
  syncStatus: 'LOCAL_DRAFT' | 'SYNCING' | 'SYNC_FAILED';
  lastError?: string;
  payload: Partial<Issue> & { wardId?: string; aiAnalyzed?: boolean; clientSubmissionId?: string };
}
export function getOfflineDrafts(): OfflineDraft[] {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_KEY) || '[]');
  } catch {
    return [];
  }
}
export function saveOfflineDraft(payload: OfflineDraft['payload']): OfflineDraft {
  const clientSubmissionId =
    payload.clientSubmissionId || `cs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const draft: OfflineDraft = {
    localId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    clientSubmissionId,
    savedAt: new Date().toISOString(),
    syncStatus: 'LOCAL_DRAFT',
    payload: { ...payload, clientSubmissionId },
  };
  const next = [draft, ...getOfflineDrafts()];
  localStorage.setItem(OFFLINE_KEY, JSON.stringify(next));
  return draft;
}
export function updateOfflineDraftStatus(
  localId: string,
  syncStatus: OfflineDraft['syncStatus'],
  lastError?: string
) {
  const next = getOfflineDrafts().map((d) =>
    d.localId === localId ? { ...d, syncStatus, lastError } : d
  );
  localStorage.setItem(OFFLINE_KEY, JSON.stringify(next));
}
export function removeOfflineDraft(localId: string) {
  const next = getOfflineDrafts().filter((d) => d.localId !== localId);
  localStorage.setItem(OFFLINE_KEY, JSON.stringify(next));
}

// --- Auth ---
export async function loginApi(email: string, password: string): Promise<{ user: SafeUser; token: string }> {
  const res = await apiRequest<{ data: { user: SafeUser; token: string } }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return res.data;
}
export async function registerApi(payload: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  wardId?: string;
  preferredLanguage?: 'en' | 'hi' | 'mr';
}): Promise<{ user: SafeUser; token: string }> {
  const res = await apiRequest<{ data: { user: SafeUser; token: string } }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}
export async function fetchMeApi(): Promise<SafeUser> {
  const res = await apiRequest<{ data: SafeUser }>('/auth/me');
  return res.data;
}
export async function updateProfileApi(payload: Partial<SafeUser>): Promise<SafeUser> {
  const res = await apiRequest<{ data: SafeUser }>('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.data;
}
export async function forgotPasswordApi(email: string): Promise<{ message: string; demoResetToken?: string }> {
  return apiRequest('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
}
export async function resetPasswordApi(token: string, newPassword: string): Promise<{ message: string }> {
  return apiRequest('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) });
}

// --- Reference & Public ---
export async function fetchReferenceData(): Promise<{
  wards: Ward[];
  departments: Department[];
  contractors: Contractor[];
  assets: InfrastructureAsset[];
  weather: WeatherData;
}> {
  const res = await apiRequest<{ data: { wards: Ward[]; departments: Department[]; contractors: Contractor[]; assets: InfrastructureAsset[]; weather: WeatherData } }>('/reference');
  return res.data;
}

export async function fetchPublicTransparency(): Promise<any> {
  const res = await apiRequest<{ data: any }>('/public/transparency');
  return res.data;
}

// --- Issues ---
export async function fetchIssues(params?: Record<string, string | undefined>): Promise<Issue[]> {
  const clean: Record<string, string> = {};
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v) clean[k] = v;
    });
  }
  const query = new URLSearchParams(clean).toString();
  const res = await apiRequest<{ data: Issue[] }>(`/issues${query ? `?${query}` : ''}`);
  return res.data.map(hydrateIssueMedia);
}
export async function fetchIssueById(id: string): Promise<Issue> {
  const res = await apiRequest<{ data: Issue }>(`/issues/${id}`);
  return hydrateIssueMedia(res.data);
}
export async function uploadImagesApi(files: File[]): Promise<string[]> {
  const fd = new FormData();
  files.forEach((f) => fd.append('images', f));
  const res = await apiRequest<{ data: { urls: string[] } }>('/upload', { method: 'POST', body: fd });
  return res.data.urls.map(resolveMediaUrl);
}
export async function analyzeImageFile(file?: File, hint?: string): Promise<AIAnalysisResult> {
  const formData = new FormData();
  if (file) formData.append('image', file);
  if (hint) formData.append('hint', hint);
  const res = await apiRequest<{ data: AIAnalysisResult }>('/analyze', { method: 'POST', body: formData });
  return {
    ...res.data,
    uploadedUrl: res.data.uploadedUrl ? resolveMediaUrl(res.data.uploadedUrl) : undefined,
  };
}
export async function previewPriorityApi(payload: {
  category: string;
  severity: string;
  latitude: number;
  longitude: number;
  wardId?: string;
  title?: string;
  description?: string;
}): Promise<any> {
  const res = await apiRequest<{ data: any }>('/issues/preview-priority', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data;
}
export async function submitIssueReport(issueData: Record<string, unknown>): Promise<{ data: Issue; clustering: any; repeatFailure: any; creditsAwarded: number }> {
  const res = await apiRequest<{ data: Issue; clustering: any; repeatFailure: any; creditsAwarded: number }>('/issues', {
    method: 'POST',
    body: JSON.stringify(issueData),
  });
  return { ...res, data: hydrateIssueMedia(res.data) };
}
export async function updateIssueStatus(
  id: string,
  payload: string | Record<string, unknown>,
  afterImage?: string
): Promise<Issue> {
  const body = typeof payload === 'string' ? { status: payload, afterImage } : payload;
  const res = await apiRequest<{ data: Issue }>(`/issues/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return hydrateIssueMedia(res.data);
}
export async function verifyRepairDecisionApi(id: string, decision: 'APPROVE' | 'REOPEN', notes?: string): Promise<Issue> {
  const res = await apiRequest<{ data: Issue }>(`/issues/${id}/verify`, {
    method: 'POST',
    body: JSON.stringify({ decision, notes }),
  });
  return hydrateIssueMedia(res.data);
}

// --- Stats & Intelligence ---
export async function fetchDashboardStats(): Promise<DashboardStats> {
  const res = await apiRequest<{ data: DashboardStats }>('/dashboard/stats');
  return res.data;
}
export async function fetchIntelligenceOverview(): Promise<any> {
  const res = await apiRequest<{ data: any }>('/intelligence/overview');
  return res.data;
}
export async function refreshIntelligenceApi(): Promise<any> {
  return apiRequest('/intelligence/refresh', { method: 'POST' });
}
export async function askCopilotApi(question: string): Promise<any> {
  const res = await apiRequest<{ data: any }>('/copilot/ask', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
  return res.data;
}
export async function detectVehicleFrameApi(file?: File, hint?: string, locationName?: string, wardId?: string): Promise<any> {
  const fd = new FormData();
  if (file) fd.append('image', file);
  if (hint) fd.append('hint', hint);
  if (locationName) fd.append('locationName', locationName);
  if (wardId) fd.append('wardId', wardId);
  const res = await apiRequest<{ data: any }>('/vehicle-detect', { method: 'POST', body: fd });
  return { ...res.data, image: resolveMediaUrl(res.data?.image) };
}

// --- Operations ---
export async function fetchWorkOrders(): Promise<WorkOrder[]> {
  const res = await apiRequest<{ data: WorkOrder[] }>('/work-orders');
  return res.data;
}
export async function respondWorkOrderApi(id: string, payload: { response?: string; reason?: string; progressPercent?: number }): Promise<any> {
  return apiRequest(`/work-orders/${id}/respond`, { method: 'PATCH', body: JSON.stringify(payload) });
}
export async function fetchContractorScorecards(): Promise<ContractorScorecard[]> {
  const res = await apiRequest<{ data: ContractorScorecard[] }>('/contractors/scorecards');
  return res.data;
}
export async function fetchWarranties(): Promise<WarrantyRecord[]> {
  const res = await apiRequest<{ data: WarrantyRecord[] }>('/warranties');
  return res.data;
}
export async function fetchBudgets(): Promise<{ summary: any; items: BudgetItem[] }> {
  const res = await apiRequest<{ data: { summary: any; items: BudgetItem[] } }>('/budgets');
  return res.data;
}
export async function fetchSchedules(): Promise<any[]> {
  const res = await apiRequest<{ data: any[] }>('/schedules');
  return res.data;
}
export async function createScheduleApi(payload: Record<string, unknown>): Promise<any> {
  return apiRequest('/schedules', { method: 'POST', body: JSON.stringify(payload) });
}
export async function fetchWeatherApi(): Promise<{ active: WeatherData; scenarios: WeatherData[] }> {
  const res = await apiRequest<{ data: { active: WeatherData; scenarios: WeatherData[] } }>('/weather');
  return res.data;
}
export async function switchWeatherScenarioApi(scenario: string): Promise<{ active: WeatherData; scenarios: WeatherData[] }> {
  const res = await apiRequest<{ data: { active: WeatherData; scenarios: WeatherData[] } }>('/weather/scenario', {
    method: 'POST',
    body: JSON.stringify({ scenario }),
  });
  return res.data;
}
export async function syncLiveWeatherApi(): Promise<{ weather: WeatherData; synced: boolean; message: string; scenarios: WeatherData[] }> {
  const res = await apiRequest<{ data: any }>('/weather/sync-live', { method: 'POST' });
  return res.data;
}
export async function fetchSignalsApi(): Promise<any[]> {
  const res = await apiRequest<{ data: any[] }>('/signals');
  return res.data;
}
export async function addSignalApi(payload: { rawText: string; sourceLabel?: string; locationText?: string; wardId?: string }): Promise<any> {
  return apiRequest('/signals', { method: 'POST', body: JSON.stringify(payload) });
}
export async function fetchNotificationsApi(): Promise<NotificationItem[]> {
  const res = await apiRequest<{ data: NotificationItem[] }>('/notifications');
  return res.data;
}
export async function markNotificationsReadApi(id?: string): Promise<void> {
  await apiRequest('/notifications/read', { method: 'POST', body: JSON.stringify({ id }) });
}
export async function fetchCreditsApi(): Promise<{ leaderboard: any[]; myHistory: any[] }> {
  const res = await apiRequest<{ data: { leaderboard: any[]; myHistory: any[] } }>('/credits');
  return res.data;
}
export async function fetchAuditLogsApi(): Promise<any[]> {
  const res = await apiRequest<{ data: any[] }>('/audit-logs');
  return res.data;
}
export async function resetDemoDataApi(): Promise<{ message: string }> {
  return apiRequest('/admin/reset-demo', { method: 'POST' });
}
