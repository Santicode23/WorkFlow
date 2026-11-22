import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
export const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? API_URL.replace(/\/api\/?$/, '');

const ACCESS = 'tm.access';
const REFRESH = 'tm.refresh';

export const tokens = {
  get access() {
    return typeof window === 'undefined' ? null : localStorage.getItem(ACCESS);
  },
  get refresh() {
    return typeof window === 'undefined' ? null : localStorage.getItem(REFRESH);
  },
  set(access: string, refresh: string) {
    localStorage.setItem(ACCESS, access);
    localStorage.setItem(REFRESH, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  },
};

export const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const t = tokens.access;
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

// Refresco automático del access token (una sola petición en vuelo)
let refreshing: Promise<string | null> | null = null;
async function refreshAccess(): Promise<string | null> {
  const rt = tokens.refresh;
  if (!rt) return null;
  try {
    const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken: rt });
    tokens.set(data.accessToken, data.refreshToken);
    return data.accessToken as string;
  } catch {
    tokens.clear();
    return null;
  }
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    if (error.response?.status === 401 && original && !original._retry && !original.url?.includes('/auth/')) {
      original._retry = true;
      refreshing ??= refreshAccess().finally(() => {
        setTimeout(() => (refreshing = null), 0);
      });
      const token = await refreshing;
      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
      if (typeof window !== 'undefined' && !location.pathname.startsWith('/login')) {
        location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
      }
    }
    return Promise.reject(error);
  },
);

/** Extrae un mensaje legible de un error del backend. */
export function errorMessage(e: unknown, fallback = 'Algo salió mal. Intenta de nuevo.') {
  const err = e as AxiosError<{ message?: string | string[] }>;
  if (!err?.response) return err?.message === 'Network Error' ? 'No hay conexión con el servidor' : fallback;
  const m = err.response.data?.message;
  if (Array.isArray(m)) return m[0] ?? fallback;
  return m ?? fallback;
}

export const get = <T,>(url: string, params?: Record<string, unknown>) =>
  api.get<T>(url, { params }).then((r) => r.data);
export const post = <T,>(url: string, body?: unknown) => api.post<T>(url, body).then((r) => r.data);
export const patch = <T,>(url: string, body?: unknown) => api.patch<T>(url, body).then((r) => r.data);
export const del = <T,>(url: string) => api.delete<T>(url).then((r) => r.data);
