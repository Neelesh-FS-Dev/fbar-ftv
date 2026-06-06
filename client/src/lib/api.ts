import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

const TOKEN_KEY = 'fbar_token';

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    // Try a silent refresh once on 401.
    if (error.response?.status === 401 && !error.config?._retry) {
      error.config._retry = true;
      try {
        const { data } = await axios.post('/api/auth/refresh', {}, { withCredentials: true });
        setToken(data.accessToken);
        error.config.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(error.config);
      } catch {
        setToken(null);
      }
    }
    return Promise.reject(error);
  }
);

export function apiError(e: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(e)) return e.response?.data?.error ?? e.message ?? fallback;
  return fallback;
}
