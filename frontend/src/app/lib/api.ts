const fallbackApiUrl = 'http://127.0.0.1:8000';

export const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || fallbackApiUrl;

export const apiUrl = (path: string) =>
  `${apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;

const tokenKey = 'bolu-token';

export const getToken = () =>
  typeof window === 'undefined' ? null : window.localStorage.getItem(tokenKey);

export const setToken = (token: string | null) => {
  if (token) {
    window.localStorage.setItem(tokenKey, token);
  } else {
    window.localStorage.removeItem(tokenKey);
  }
};

// Called when the server says the sign-in is missing or expired.
let onUnauthorized: (() => void) | null = null;

export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
};

// fetch() for the Bolu API: adds the sign-in token, sends JSON, returns the
// parsed response. Error responses come back as { error } or { detail }.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- response shapes vary by endpoint
export async function api<T = any>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();

  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(apiUrl(path), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 401 && token) {
    setToken(null);
    onUnauthorized?.();
  }

  return response.json();
}

// Pull a readable message out of an error response, if there is one.
export const apiError = (data: unknown): string | null => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const { error, detail } = data as { error?: unknown; detail?: unknown };

  if (typeof error === 'string') return error;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return 'Please check the form and try again';
  return null;
};
