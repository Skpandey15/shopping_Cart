import api from './axios'
import type { AuthResponse, User } from '../types'

// Thin fetch-based POST — used as a fallback when the Axios/XHR path gets
// ERR_INCOMPLETE_CHUNKED_ENCODING (browser extension interference).
// fetch() uses a different code path and is not intercepted by most extensions.
async function fetchPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text()
    throw Object.assign(new Error(text), {
      response: { status: res.status, data: JSON.parse(text || '{}') },
    })
  }
  return res.json() as Promise<T>
}

export const authApi = {
  register: (email: string, password: string, fullName: string) =>
    api.post<AuthResponse>('/auth/register', { email, password, fullName }).then((r) => r.data),

  // Login tries XHR first; if the response body is truncated (no err.response)
  // it falls back to fetch, which bypasses the extension's XHR hook.
  login: async (email: string, password: string): Promise<AuthResponse> => {
    try {
      return await api.post<AuthResponse>('/auth/login', { email, password }).then((r) => r.data)
    } catch (err: any) {
      if (!err.response) {
        // Network-level failure — try fetch fallback
        return fetchPost<AuthResponse>('/auth/login', { email, password })
      }
      throw err
    }
  },

  logout: () => api.post('/auth/logout'),

  me: () => api.get<User>('/auth/me').then((r) => r.data),
}
