import axios from 'axios'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store/authStore'

const api = axios.create({ baseURL: '/' })

// Attach Bearer token to every request
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let refreshing = false
let queue: Array<() => void> = []

// Auto-refresh on 401 + single automatic retry on network errors
// (ERR_INCOMPLETE_CHUNKED_ENCODING / stale-keepalive drops return no response object)
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config

    // ── Network-error retry ────────────────────────────────────────────────
    // Only retry SAFE / IDEMPOTENT methods (GET, HEAD, OPTIONS).
    // Never retry POST/PUT/PATCH — the server may have already applied the
    // mutation (e.g. user was created with 201) and a retry would cause a
    // duplicate-key 409.
    const method = (original.method || 'get').toUpperCase()
    const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(method)
    if (!error.response && !original._networkRetry && safeMethod) {
      original._networkRetry = true
      await new Promise((r) => setTimeout(r, 350))
      return api(original)
    }

    // ── 401 → token refresh ────────────────────────────────────────────────
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true
      const { refreshToken, setTokens, logout } = useAuthStore.getState()
      if (!refreshToken) { logout(); return Promise.reject(error) }

      if (refreshing) {
        return new Promise((resolve) => {
          queue.push(() => resolve(api(original)))
        })
      }

      refreshing = true
      try {
        const { data } = await axios.post('/auth/refresh', { refreshToken })
        setTokens(data.accessToken, data.refreshToken)
        queue.forEach((fn) => fn())
        queue = []
        return api(original)
      } catch {
        logout()
        toast.error('Session expired. Please log in again.')
        return Promise.reject(error)
      } finally {
        refreshing = false
      }
    }
    return Promise.reject(error)
  }
)

export default api
