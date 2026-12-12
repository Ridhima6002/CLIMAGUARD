/**
 * CLIMAGUARD API Client
 *
 * Uses RELATIVE paths (/api/v1/...) so all requests go through the
 * Vite dev-server proxy to http://localhost:8001 (see vite.config.ts).
 * This avoids CORS issues entirely during development.
 *
 * In production, nginx handles the same proxy role.
 */
import axios from 'axios'

// In development: Vite proxies /api -> http://localhost:8001
// In production:  nginx proxies /api -> backend container
// Never use an absolute URL here — that bypasses the proxy and causes CORS errors.
export const apiClient = axios.create({
  baseURL: '/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

// Inject JWT token from localStorage on every request
apiClient.interceptors.request.use((config) => {
  const token = getAuthToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Normalise error responses to a plain Error with a readable message.
// When the backend is down, the Vite proxy answers 500/502/503/504 with an empty
// body (or there is no response at all) — report that clearly so pages can show
// a recoverable "backend unavailable" state instead of a cryptic status code.
export const BACKEND_UNAVAILABLE_MESSAGE =
  'Cannot reach the CLIMAGUARD backend (expected on port 8001). Check that it is running, then retry.'

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const res = error.response
    const status: number | undefined = res?.status
    const hasBody = res?.data !== undefined && res?.data !== null && res?.data !== ''
    const backendUnreachable =
      !res || status === 502 || status === 503 || status === 504 || (status === 500 && !hasBody)

    const detail = res?.data?.detail
    // FastAPI validation errors return an array
    const message = backendUnreachable && !detail
      ? BACKEND_UNAVAILABLE_MESSAGE
      : Array.isArray(detail)
        ? detail.map((d: { msg: string }) => d.msg).join(', ')
        : detail ?? res?.data?.message ?? error.message ?? 'Request failed'
    const normalised = new Error(typeof message === 'string' ? message : JSON.stringify(message))
    ;(normalised as Error & { status?: number }).status = status
    return Promise.reject(normalised)
  }
)

// Auth token helpers.
// localStorage can throw (privacy mode, disabled storage, quota). These helpers
// run during module initialisation, so a throw here would blank the whole app.
const TOKEN_KEY = 'cg_access_token'

export function setAuthToken(token: string): void {
  try { localStorage.setItem(TOKEN_KEY, token) } catch (e) { console.warn('[CLIMAGUARD] Could not persist auth token:', e) }
}

export function clearAuthToken(): void {
  try { localStorage.removeItem(TOKEN_KEY) } catch { /* storage unavailable — nothing to clear */ }
}

export function getAuthToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
}
