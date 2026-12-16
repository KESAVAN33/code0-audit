import { API_BASE_URL, API_BASE_URL_MISSING } from '../config/api'

const TOKEN_KEY = 'authToken'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || ''
}

export class ApiError extends Error {
  constructor(message, { status, data } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
    this.retryAfterSeconds = Number(data?.retryAfterSeconds || 0) || undefined
  }
}

export function getRetryAfterSeconds(response, data = {}) {
  const bodySeconds = Number(data?.retryAfterSeconds)
  if (Number.isFinite(bodySeconds) && bodySeconds > 0) return Math.ceil(bodySeconds)

  const header = response?.headers?.get('Retry-After')
  if (!header) return 0
  const seconds = Number(header)
  if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds)

  const retryAt = Date.parse(header)
  return Number.isNaN(retryAt) ? 0 : Math.max(1, Math.ceil((retryAt - Date.now()) / 1000))
}

export function formatRetryAfter(seconds) {
  const s = Math.max(1, Math.ceil(Number(seconds) || 0))
  if (s < 60) return `${s} second${s === 1 ? '' : 's'}`
  const m = Math.floor(s / 60)
  const rem = s % 60
  return rem ? `${m} minute${m === 1 ? '' : 's'} ${rem} second${rem === 1 ? '' : 's'}` : `${m} minute${m === 1 ? '' : 's'}`
}

// Maps raw thrown errors to a message a normal user can act on. Network
// failures surface in browsers as TypeError("Failed to fetch"), which must
// never reach the UI verbatim.
export function friendlyErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback
  // Errors thrown by api() already carry a server-curated message + HTTP
  // status; never rewrite "Failed to fetch users" (a 500 text) as if the
  // network were down.
  if (error instanceof ApiError && error.status) return error.message || fallback
  if (error instanceof TypeError) return 'Cannot reach the server. Please check your connection and try again.'
  const msg = typeof error === 'string' ? error : error.message
  // Exact browser network failure texts only — anchoring avoids matching
  // server messages like "Upload failed" or "Failed to fetch villas".
  if (msg && /^(failed to fetch|load failed|failed to load resource: net::err_[a-z_]+\.?|networkerror( when attempting to fetch resource)?\.?|network request failed)$/i.test(msg.trim())) {
    return 'Cannot reach the server. Please check your connection and try again.'
  }
  return msg || fallback
}

export function getRateLimitMessage(response, data = {}, fallback = 'Too many attempts. Please try again later.') {
  if (response?.status !== 429) return data?.error || data?.message || fallback
  const seconds = getRetryAfterSeconds(response, data)
  if (!seconds) return 'Too many attempts. Please try again later.'
  return `Too many attempts. Please try again in ${formatRetryAfter(seconds)}.`
}

// The Go backend serialises primary keys as `id`; large parts of this codebase
// were written against an older API that used `_id`. Aliasing both here keeps
// every existing reader working (including `._id.substring(...)`, which threw on
// undefined) while letting new code standardise on `.id`.
function normalise(value) {
  if (Array.isArray(value)) return value.map(normalise)

  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, item] of Object.entries(value)) out[key] = normalise(item)

    const identifier = out.id ?? out._id
    if (identifier !== undefined && identifier !== null) {
      out.id = String(identifier)
      out._id = String(identifier)
    }

    // Go reports failures as { "error": "..." }; most callers read `.message`.
    if (out.message === undefined && typeof out.error === 'string') out.message = out.error

    return out
  }

  return value
}

export function readError(error, fallback = 'Something went wrong') {
  if (!error) return fallback
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string') return error
  return error.error || error.message || fallback
}

// A 200 carrying { success: false } is not a success. Treating it as one is how
// an unverified payment was reported as confirmed.
export function isOk(data, response) {
  return Boolean(response?.ok) && data?.success !== false
}

let unauthorizedHandler = null

// Registered by AuthContext so a stale token clears the session and redirects,
// instead of every admin page showing "Failed to fetch".
export function onUnauthorized(handler) {
  unauthorizedHandler = handler
}

async function parseBody(response) {
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) return response.json().catch(() => null)
  const text = await response.text()
  return text ? { text } : null
}

export async function api(path, options = {}) {
  const {
    method = 'GET',
    body,
    auth = true,
    headers = {},
    signal,
  } = options

  if (API_BASE_URL_MISSING) {
    throw new ApiError('The server address is not configured for this deployment')
  }

  const requestHeaders = { ...headers }
  const sendBody = body !== undefined && method !== 'GET'

  if (sendBody && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json'
  }

  if (auth) {
    const token = getToken()
    if (!token) throw new ApiError('You are not signed in', { status: 401 })
    requestHeaders.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: requestHeaders,
      body: sendBody ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal,
    })
  } catch (networkError) {
    if (networkError.name === 'AbortError') throw networkError
    throw new ApiError('Cannot reach the server. Check your connection and try again.')
  }

  const data = normalise(await parseBody(response))

  if (response.status === 401 && auth && unauthorizedHandler) unauthorizedHandler()

  if (!response.ok) {
    throw new ApiError(getRateLimitMessage(response, data, `Request failed (${response.status})`), {
      status: response.status,
      data,
    })
  }

  return data
}

// True only when the backend is reachable AND its database is connected.
// `GET /` always returns 200 and `/api/health` returns 200 with
// database:"disconnected" — probing only for HTTP 200 made the app clear the
// outage banner while every API call still failed with 503, so pages stayed
// broken even though the "server" looked up. Both callers (global status
// poller + AuthGuard) use this single truthful check.
export async function checkApiHealth({ timeoutMs = 5000 } = {}) {
  if (API_BASE_URL_MISSING) return false
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const doFetch = (typeof window !== 'undefined' && window.__luxorRawFetch) || fetch
    const res = await doFetch(`${API_BASE_URL}/api/health`, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res || !res.ok) return false
    const data = await res.json().catch(() => null)
    return Boolean(data && data.status === 'ok' && data.database === 'connected')
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

// Shared, deduped public villas fetch for home sections (FeaturedDestination,
// VillaSwiper, Footer each fired their own identical request). Deduped while
// in flight and reused for 30s; cleared on failure so a retry can run, and
// force=true (server-recovery refetches) bypasses the TTL entirely.
let villasCache = null; // { at: number, promise: Promise }
const VILLAS_CACHE_TTL_MS = 30000;
export function fetchVillasCached(force = false) {
  if (force || !villasCache || Date.now() - villasCache.at > VILLAS_CACHE_TTL_MS) {
    const promise = fetch(`${API_BASE_URL}/api/villas`)
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load villas (${r.status})`);
        return r.json();
      })
      .catch((e) => {
        if (villasCache && villasCache.promise === promise) villasCache = null;
        throw e;
      });
    villasCache = { at: Date.now(), promise };
  }
  return villasCache.promise;
}

// Fetch every page of a paginated admin list endpoint (page/pageSize +
// pagination{hasMore,total}). Use where the UI genuinely needs the complete
// dataset (dashboard aggregates, client-side search over all rows); for
// paged tables prefer server pagination with PaginationControls instead.
// Capped at 50 pages (5000 rows at pageSize=100) as a safety valve.
export async function fetchAllPages(endpoint, key, token, pageSize = 100) {
  const all = []
  let page = 1
  let hasMore = true
  while (hasMore && page <= 50) {
    const sep = endpoint.includes('?') ? '&' : '?'
    const res = await fetch(`${API_BASE_URL}${endpoint}${sep}page=${page}&pageSize=${pageSize}`, {
      headers: {
        Authorization: `Bearer ${token || getToken()}`,
        'Content-Type': 'application/json',
      },
    })
    if (!res.ok) throw new Error(`Request failed (${res.status})`)
    const data = await res.json().catch(() => ({}))
    const rows = Array.isArray(data) ? data : (data[key] || data.data || data.villas || [])
    all.push(...rows)
    hasMore = data.pagination ? Boolean(data.pagination.hasMore) : false
    page += 1
  }
  return all
}
