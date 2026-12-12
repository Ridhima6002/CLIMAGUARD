/**
 * CLIMAGUARD API Client
 *
 * Base URL resolution:
 *   - VITE_API_BASE_URL unset (local dev): RELATIVE '/api/v1', so requests go through
 *     the Vite dev-server proxy to http://localhost:8001 (see vite.config.ts) and CORS
 *     is never involved.
 *   - VITE_API_BASE_URL set (e.g. Vercel): '<origin>/api/v1' on that backend, which
 *     must allow this site's origin via its CORS_ORIGINS setting.
 *
 * VITE_API_BASE_URL is the backend ORIGIN only, e.g. https://climaguard-99fk.onrender.com
 * (a trailing slash or a trailing /api or /api/v1 is tolerated). Vite inlines it at
 * BUILD time, so changing it requires a rebuild/redeploy.
 */
import axios from 'axios'

const API_PATH = '/api/v1'

/** Turn a configured backend origin into the full API base URL. Exported for tests/other callers. */
export function resolveApiBaseUrl(raw: string | undefined): string {
  const value = (raw ?? '').trim()
  if (!value) return API_PATH
  if (!/^https?:\/\/[^/]+/i.test(value)) {
    // Without a scheme axios would treat it as a relative path and silently call the wrong host.
    console.error(
      `[CLIMAGUARD] VITE_API_BASE_URL="${value}" is not an absolute http(s) URL; ` +
      `falling back to the relative "${API_PATH}". Example: https://climaguard-99fk.onrender.com`,
    )
    return API_PATH
  }
  const origin = value.replace(/\/+$/, '').replace(/\/api(\/v1)?$/i, '')
  return `${origin}${API_PATH}`
}

/** Full API base, e.g. 'https://climaguard-99fk.onrender.com/api/v1' or '/api/v1'. */
export const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL)

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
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
// body (or there is no response at all, e.g. a CORS or network failure) — report that
// clearly so pages can show a recoverable "backend unavailable" state instead of a
// cryptic status code.
const BACKEND_LOCATION = API_BASE_URL.startsWith('http') ? new URL(API_BASE_URL).host : 'port 8001'
export const BACKEND_UNAVAILABLE_MESSAGE =
  `Cannot reach the CLIMAGUARD backend (expected at ${BACKEND_LOCATION}). Check that it is running, then retry.`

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
