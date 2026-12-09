import { useCallback, useRef, useState } from 'react'

/**
 * Generates a unique idempotency key for mutating POST requests.
 */
export function generateIdempotencyKey(prefix = 'req'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`
}

export interface SubmitGuardOptions {
  /** Optional prefix used when generating Idempotency-Key headers */
  keyPrefix?: string
}

/**
 * Synchronous ref-locked submit guard.
 * Prevents double-submits even when two clicks fire before React re-renders.
 * Automatically manages `submitting` state and resets in `finally`.
 */
export function useSubmitGuard(options: SubmitGuardOptions = {}) {
  const { keyPrefix = 'act' } = options
  const lockRef = useRef(false)
  const [submitting, setSubmitting] = useState(false)

  const run = useCallback(
    async <T,>(task: (idempotencyKey: string) => Promise<T>): Promise<T | undefined> => {
      if (lockRef.current) {
        return undefined
      }
      lockRef.current = true
      setSubmitting(true)
      const idempotencyKey = generateIdempotencyKey(keyPrefix)
      try {
        return await task(idempotencyKey)
      } finally {
        lockRef.current = false
        setSubmitting(false)
      }
    },
    [keyPrefix]
  )

  return {
    submitting,
    isLocked: () => lockRef.current,
    run,
    generateIdempotencyKey: () => generateIdempotencyKey(keyPrefix),
  }
}

export default useSubmitGuard
