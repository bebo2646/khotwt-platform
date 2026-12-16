import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios'
import { useModalStore } from '../store/modalStore'
import { useAuthStore } from '../store/authStore'
import { generateIdempotencyKey } from '../hooks/useSubmitGuard'

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api',
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
})

// Endpoints that create records or charge balances and must carry an Idempotency-Key
const IDEMPOTENT_POST_PATTERNS = [
  /\/login$/i,
  /\/register$/i,
  /\/subscribe$/i,
  /\/purchase$/i,
  /\/wallet\/redeem$/i,
  /\/teacher\/subscription\/pay$/i,
  /\/teacher\/subscription\/upgrade-request$/i,
  /\/payments$/i,
  /\/payouts$/i,
  /\/refund$/i,
  /\/adjust$/i,
]

function shouldAttachIdempotencyKey(url?: string, method?: string): boolean {
  if (!url || (method || '').toLowerCase() !== 'post') return false
  return IDEMPOTENT_POST_PATTERNS.some((pattern) => pattern.test(url))
}

function getRequestSignature(config: AxiosRequestConfig): string {
  const method = (config.method || 'get').toUpperCase()
  const url = config.url || ''
  let paramsStr = ''
  if (config.params) {
    try {
      paramsStr = JSON.stringify(config.params)
    } catch {
      paramsStr = String(config.params)
    }
  }
  let dataStr = ''
  if (config.data && !(config.data instanceof FormData)) {
    try {
      dataStr = typeof config.data === 'string' ? config.data : JSON.stringify(config.data)
    } catch {
      dataStr = ''
    }
  }
  return `${method}::${url}::${paramsStr}::${dataStr}`
}

// In-flight request deduplication map (method + url + params + body)
const inFlightRequests = new Map<string, Promise<AxiosResponse<any>>>()

const originalRequest = API.request.bind(API)

function dedupedRequest<T = any, R = AxiosResponse<T>, D = any>(config: AxiosRequestConfig<D>): Promise<R> {
  // Never dedupe FormData uploads or requests explicitly opting out
  if (config.data instanceof FormData || (config.headers as any)?.['X-Skip-Dedupe']) {
    return originalRequest<T, R, D>(config)
  }

  const sig = getRequestSignature(config)
  const existing = inFlightRequests.get(sig)
  if (existing) {
    return existing as Promise<R>
  }

  const promise = originalRequest<T, R, D>(config).finally(() => {
    inFlightRequests.delete(sig)
  })

  inFlightRequests.set(sig, promise as Promise<AxiosResponse<any>>)
  return promise
}

// Override axios methods to route through in-flight deduplication
;(API as any).request = dedupedRequest
;(API as any).get = (url: string, config?: AxiosRequestConfig) =>
  dedupedRequest({ ...config, method: 'get', url })
;(API as any).post = (url: string, data?: any, config?: AxiosRequestConfig) =>
  dedupedRequest({ ...config, method: 'post', url, data })
;(API as any).put = (url: string, data?: any, config?: AxiosRequestConfig) =>
  dedupedRequest({ ...config, method: 'put', url, data })
;(API as any).patch = (url: string, data?: any, config?: AxiosRequestConfig) =>
  dedupedRequest({ ...config, method: 'patch', url, data })
;(API as any).delete = (url: string, config?: AxiosRequestConfig) =>
  dedupedRequest({ ...config, method: 'delete', url })

// Attach Bearer token, X-Session-Token, and Idempotency-Key on mutating create/charge POSTs
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token') || localStorage.getItem('elm_token')
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`
  }
  const sessionToken = localStorage.getItem('session_token') || localStorage.getItem('elm_session_token')
  if (sessionToken && config.headers) {
    config.headers['X-Session-Token'] = sessionToken
  }
  if (
    config.headers &&
    shouldAttachIdempotencyKey(config.url, config.method) &&
    !config.headers['Idempotency-Key'] &&
    !config.headers['idempotency-key']
  ) {
    config.headers['Idempotency-Key'] = generateIdempotencyKey('api')
  }
  return config
}, (error) => {
  return Promise.reject(error)
})

// Debounced session invalidation dispatcher to prevent repeated cascades on concurrent requests
let isSessionInvalidating = false
const dispatchSessionInvalidOnce = (reason: 'other_device' | 'expired' = 'expired') => {
  if (isSessionInvalidating) return
  isSessionInvalidating = true
  setTimeout(() => {
    isSessionInvalidating = false
  }, 3000)
  window.dispatchEvent(new CustomEvent('elm_session_invalid', { detail: { reason } }))
}

// Global response interceptor for handling safe retries, validation/server errors, 401/409/403/503 sessions
API.interceptors.response.use(
  (response) => {
    const resData = response.data
    if (resData && typeof resData === 'object' && 'success' in resData && 'data' in resData) {
      response.data = resData.data
    }
    return response
  },
  async (error) => {
    const config = error.config

    // 1. Safe automatic retry ONLY for idempotent GET/HEAD/OPTIONS requests,
    // OR POST requests carrying an explicit Idempotency-Key on 502-504/network cold start.
    // Never auto-retry non-idempotent POSTs without an Idempotency-Key!
    const method = (config?.method || 'get').toLowerCase()
    const isSafeMethod = method === 'get' || method === 'head' || method === 'options'
    const hasIdempotencyKey = Boolean(
      config?.headers?.['Idempotency-Key'] || config?.headers?.['idempotency-key']
    )
    const status = error.response?.status
    const isTransient = !error.response || (status >= 502 && status <= 504) || (isSafeMethod && status >= 500 && status <= 504)
    const isRetryable = Boolean(config && isTransient && (isSafeMethod || hasIdempotencyKey))

    if (isRetryable) {
      config.__retryCount = config.__retryCount || 0
      if (config.__retryCount < 3) {
        config.__retryCount += 1
        console.warn(`[API Retry] Request to ${config.url} failed. Retrying (${config.__retryCount}/3) in 2 seconds...`)
        await new Promise((resolve) => setTimeout(resolve, 2000))
        return originalRequest(config)
      }
    }

    // 2. Assign actual Laravel validation or backend exception messages to error.message
    if (error.response) {
      const { status: resStatus, data } = error.response

      if (data && typeof data === 'object') {
        let msg = data.message
        if (data.errors && typeof data.errors === 'object') {
          const valMsgs = Object.values(data.errors).flat().join('\n')
          if (valMsgs) {
            msg = valMsgs
          }
        }
        if (msg) {
          error.message = msg
        }
      }
      
      if (resStatus === 401) {
        // Guard against any external/upstream provider 401 errors being mistaken for user auth token expiration
        if (data && (data.error_code?.includes('BUNNY') || data.bunny_error)) {
          return Promise.reject(error)
        }

        // Clear auth tokens specifically instead of destructive localStorage.clear()
        const hadToken = !!(localStorage.getItem('auth_token') || localStorage.getItem('elm_token'))
        localStorage.removeItem('auth_token')
        localStorage.removeItem('elm_token')
        localStorage.removeItem('session_token')
        localStorage.removeItem('elm_session_token')
        localStorage.removeItem('elm_user')
        
        if (data && (data.code === 'SESSION_EXPIRED' || data.code === 'SESSION_INVALID')) {
          useModalStore.getState().showToast('تم تسجيل الدخول من جهاز آخر.', 'error')
          dispatchSessionInvalidOnce('other_device')
        } else if (hadToken) {
          const isAuthPage = window.location.pathname === '/login' || window.location.pathname === '/register'
          if (!isAuthPage) {
            useModalStore.getState().showToast(data?.message || 'انتهت الجلسة، يرجى تسجيل الدخول مجدداً.', 'warning')
            dispatchSessionInvalidOnce('expired')
          }
        }
      }

      if (resStatus === 409 && data.session_invalid) {
        localStorage.removeItem('auth_token')
        localStorage.removeItem('elm_token')
        localStorage.removeItem('session_token')
        localStorage.removeItem('elm_session_token')
        localStorage.removeItem('elm_user')
        dispatchSessionInvalidOnce('other_device')
      }

      if (resStatus === 403 && data.must_change_password) {
        if (window.location.pathname !== '/change-password') {
          window.dispatchEvent(new CustomEvent('elm_must_change_password'))
        }
      }

      if (resStatus === 503 && data && data.maintenance) {
        sessionStorage.setItem('maintenance_message', data.message || '')
        sessionStorage.setItem('maintenance_eta', data.eta || '')
        
        const authStore = useAuthStore.getState()
        authStore.logout()

        if (window.location.pathname !== '/maintenance') {
          window.location.href = '/maintenance'
        }
      }
    }
    return Promise.reject(error)
  }
)

export default API
