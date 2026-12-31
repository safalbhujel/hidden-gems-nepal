
const RETRYABLE_EDGE_STATUSES = new Set([502, 503, 520, 522, 524, 525])

export interface TimedFetchOptions {
  /** Timeout applied to Supabase `/auth/v1/` calls (ms). */
  authTimeoutMs?: number
  /** Timeout for Auth endpoints that send sign-in and registration emails. */
  authEmailTimeoutMs?: number
  /** Timeout applied to `GET`/`HEAD` requests (ms). */
  readTimeoutMs?: number
  /** Timeout applied to mutating requests (ms). */
  writeTimeoutMs?: number
  /** Retry a `GET`/`HEAD` request once after a transient Cloudflare/TLS failure or timeout. */
  retryTransientReads?: boolean
  /** Retry once when a `GET`/`HEAD` read hits the per-attempt timeout. */
  retryTimedOutReads?: boolean
  /** Delay before the single transient retry (ms). */
  retryDelayMs?: number
}

function resolveRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function resolveRequestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase()
  if (input instanceof Request) return input.method.toUpperCase()
  return 'GET'
}

async function fetchAttempt(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<{ response?: Response; error?: unknown; timedOut: boolean }> {
  const controller = new AbortController()
  let timedOut = false

  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  const callerSignal = init?.signal
  const onCallerAbort = () => controller.abort()

  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timeoutId)
      controller.abort()
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true })
    }
  }

  try {
    const response = await fetch(input, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    })
    return { response, timedOut }
  } catch (error) {
    return { error, timedOut }
  } finally {
    clearTimeout(timeoutId)
    callerSignal?.removeEventListener('abort', onCallerAbort)
  }
}

/**
 * Builds a timeout-guarded `fetch` wrapper for Supabase clients so transient
 * Cloudflare 525/522 stalls never hang Next.js middleware or SSR renders.
 */
export function createTimedSupabaseFetch(options: TimedFetchOptions = {}) {
  const {
    authTimeoutMs = 3500,
    authEmailTimeoutMs = authTimeoutMs,
    readTimeoutMs = 4500,
    writeTimeoutMs = 15000,
    retryTransientReads = false,
    retryTimedOutReads = false,
    retryDelayMs = 200,
  } = options

  return async function timedSupabaseFetch(
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    const urlStr = resolveRequestUrl(input)
    const method = resolveRequestMethod(input, init)
    const isRead = method === 'GET' || method === 'HEAD'

    const sendsAuthEmail = method === 'POST' && /\/auth\/v1\/(?:otp|signup|resend)(?:[?#]|$)/.test(urlStr)
    const timeoutMs = urlStr.includes('/auth/v1/')
      ? (sendsAuthEmail ? authEmailTimeoutMs : authTimeoutMs)
      : isRead
        ? readTimeoutMs
        : writeTimeoutMs

    const canRetry = retryTransientReads && isRead && !init?.signal?.aborted
    const firstInput = canRetry && input instanceof Request ? input.clone() : input

    const first = await fetchAttempt(firstInput, init, timeoutMs)
    if (first.response) {
      if (canRetry && RETRYABLE_EDGE_STATUSES.has(first.response.status)) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs))
        if (!init?.signal?.aborted) {
          void first.response.body?.cancel().catch(() => {})
          const retry = await fetchAttempt(input, init, timeoutMs)
          if (retry.response) return retry.response
          throw retry.error
        }
      }
      return first.response
    }

    if (canRetry && (!first.timedOut || retryTimedOutReads) && !init?.signal?.aborted) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs))
      if (!init?.signal?.aborted) {
        const retry = await fetchAttempt(input, init, timeoutMs)
        if (retry.response) return retry.response
        throw retry.error
      }
    }

    throw first.error
  }
}
