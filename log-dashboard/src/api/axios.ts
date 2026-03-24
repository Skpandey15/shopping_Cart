import axios, { AxiosError } from 'axios'
import toast from 'react-hot-toast'

// Use VITE_API_URL if set, otherwise route through Traefik /log-api (relative, works on any host)
const BASE_URL = import.meta.env.VITE_API_URL ?? '/log-api'

const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

apiClient.interceptors.request.use(
  (config) => {
    return config
  },
  (error: AxiosError) => {
    return Promise.reject(error)
  }
)

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status
    const message =
      (error.response?.data as { detail?: string })?.detail ??
      error.message ??
      'An unexpected error occurred'

    if (status === 404) {
      // Don't show toast for 404 - caller handles it
    } else if (status === 500) {
      toast.error(`Server error: ${message}`)
    } else if (status === 503) {
      toast.error('Service unavailable. Check backend connectivity.')
    } else if (!error.response) {
      toast.error('Network error. Backend may be unreachable.')
    }

    return Promise.reject(error)
  }
)

export default apiClient
