import axios, { AxiosError } from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'https://happy-hub-1tzq.onrender.com/api',
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
});

function getDeviceId(): string {
  try {
    let id = localStorage.getItem('vh_device_id');
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem('vh_device_id', id);
    }
    return id;
  } catch {
    return 'dev_fallback';
  }
}

// Attach Bearer token and Device ID for cross-origin / multi-device concurrency control
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('vh_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['X-Device-Id'] = getDeviceId();
  return config;
});

/** Extract a human-readable message from any API error. */
export function errMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data: any = err.response?.data;
    if (typeof data === 'string' && data.length > 0 && !data.startsWith('<')) return data;
    if (data?.error) return data.error;
    if (data?.message) return data.message;
    if (err.response?.status === 409) return 'An account with this email already exists';
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export class ApiClientError extends Error {}

export function isAxiosError(err: unknown): err is AxiosError {
  return axios.isAxiosError(err);
}
