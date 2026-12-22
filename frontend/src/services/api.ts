import axios from 'axios';
import type {
  AuthResponse,
  BenchmarkResult,
  DashboardSummary,
  Dataset,
  DatasetPreview,
  EvaluationResult,
  GenerationJob,
  HistoryItem,
  PrivacyReport,
  ProfileData,
  SampleDatasetInfo,
  User,
} from '../types';

const TOKEN_KEY = 'febrica_token';
const LEGACY_TOKEN_KEY = 'synthforge_token';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 120000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY) || localStorage.getItem(LEGACY_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err?.response?.status === 401 && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/register')) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(LEGACY_TOKEN_KEY);
      localStorage.removeItem('synthforge_user');
    }
    return Promise.reject(err);
  }
);

export function saveAuthToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) || localStorage.getItem(LEGACY_TOKEN_KEY);
}

async function downloadBlob(url: string, fallbackFilename: string) {
  const res = await api.get(url, { responseType: 'blob' });
  const disposition = res.headers['content-disposition'] as string | undefined;
  let filename = fallbackFilename;
  if (disposition) {
    const match = disposition.match(/filename="?([^"]+)"?/i);
    if (match?.[1]) filename = match[1];
  }
  const blobUrl = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(blobUrl);
}

export const authApi = {
  register: (payload: { email: string; full_name: string; password: string }) =>
    api.post<AuthResponse>('/auth/register', payload).then((r) => r.data),
  login: (payload: { email: string; password: string }) =>
    api.post<AuthResponse>('/auth/login', payload).then((r) => r.data),
  me: () => api.get<User>('/auth/me').then((r) => r.data),
  updateMe: (payload: { full_name?: string; current_password?: string; new_password?: string }) =>
    api.patch<User>('/auth/me', payload).then((r) => r.data),
};

export const dashboardApi = {
  summary: () => api.get<DashboardSummary>('/dashboard/summary').then((r) => r.data),
};

export const datasetsApi = {
  list: () => api.get<Dataset[]>('/datasets').then((r) => r.data),
  samples: () => api.get<SampleDatasetInfo[]>('/datasets/samples').then((r) => r.data),
  importSample: (key: string) => api.post<Dataset>(`/datasets/samples/${key}`).then((r) => r.data),
  upload: (
    file: File,
    name?: string,
    description?: string,
    onUploadProgress?: (pct: number) => void
  ) => {
    const fd = new FormData();
    fd.append('file', file);
    if (name) fd.append('name', name);
    if (description) fd.append('description', description);
    return api
      .post<Dataset>('/datasets/upload', fd, {
        onUploadProgress: (evt) => {
          if (onUploadProgress && evt.total) {
            onUploadProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      })
      .then((r) => r.data);
  },
  get: (id: string) => api.get<Dataset & { profile_data?: ProfileData | null }>(`/datasets/${id}`).then((r) => r.data),
  preview: (id: string, offset = 0, limit = 50) =>
    api.get<DatasetPreview>(`/datasets/${id}/preview`, { params: { offset, limit } }).then((r) => r.data),
  download: (id: string, filename: string) => downloadBlob(`/datasets/${id}/download`, filename),
  remove: (id: string) => api.delete(`/datasets/${id}`),
};

export const profilingApi = {
  get: (datasetId: string) =>
    api.get<{ dataset_id: string; dataset_name: string; profile: ProfileData }>(`/profiling/${datasetId}`).then((r) => r.data),
  run: (datasetId: string) =>
    api.post<{ dataset_id: string; dataset_name: string; profile: ProfileData }>(`/profiling/${datasetId}`).then((r) => r.data),
};

export const syntheticApi = {
  generate: (payload: {
    dataset_id: string;
    job_name: string;
    algorithm: string;
    num_rows: number;
    random_seed: number;
    selected_columns?: string[];
    missing_value_strategy: 'impute' | 'drop' | 'keep';
    target_column?: string | null;
    auto_evaluate: boolean;
    parameters: Record<string, unknown>;
  }) => api.post<GenerationJob>('/synthetic/generate', payload).then((r) => r.data),
  listJobs: () => api.get<GenerationJob[]>('/synthetic/jobs').then((r) => r.data),
  getJob: (jobId: string) => api.get<GenerationJob>(`/synthetic/jobs/${jobId}`).then((r) => r.data),
  preview: (jobId: string, limit = 40) =>
    api.get<{ job_id: string; columns: string[]; rows: Record<string, unknown>[]; total_rows: number; preview_rows: number }>(
      `/synthetic/jobs/${jobId}/preview`,
      { params: { limit } }
    ).then((r) => r.data),
  download: (jobId: string, name: string) => downloadBlob(`/synthetic/jobs/${jobId}/download`, `${name}.csv`),
  remove: (jobId: string) => api.delete(`/synthetic/jobs/${jobId}`),
};

export const evaluationApi = {
  run: (payload: { job_id: string; target_column?: string | null; run_ml_utility?: boolean; test_size?: number }) =>
    api.post<EvaluationResult>('/evaluation/run', payload).then((r) => r.data),
  get: (jobId: string) => api.get<EvaluationResult>(`/evaluation/${jobId}`).then((r) => r.data),
};

export const privacyApi = {
  analyze: (payload: { job_id: string; quasi_identifiers?: string[]; sensitive_column?: string | null }) =>
    api.post<PrivacyReport>('/privacy/analyze', payload).then((r) => r.data),
  get: (jobId: string) => api.get<PrivacyReport>(`/privacy/${jobId}`).then((r) => r.data),
};

export const benchmarkApi = {
  run: (payload: {
    dataset_id: string;
    name: string;
    algorithms: string[];
    num_rows: number;
    target_column?: string | null;
    epochs: number;
    random_seed: number;
  }) => api.post<BenchmarkResult>('/benchmark/run', payload).then((r) => r.data),
  list: () => api.get<BenchmarkResult[]>('/benchmark').then((r) => r.data),
  get: (id: string) => api.get<BenchmarkResult>(`/benchmark/${id}`).then((r) => r.data),
};

export const historyApi = {
  list: (params?: { algorithm?: string; status?: string }) =>
    api.get<HistoryItem[]>('/history', { params }).then((r) => r.data),
};

export const reportsApi = {
  get: (jobId: string) => api.get(`/reports/${jobId}`).then((r) => r.data),
  downloadJson: (jobId: string, name: string) => downloadBlob(`/reports/${jobId}/json`, `${name}.json`),
  downloadPdf: (jobId: string, name: string) => downloadBlob(`/reports/${jobId}/pdf`, `${name}.pdf`),
};
