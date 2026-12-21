'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, X } from 'lucide-react'

type FeedbackTone = 'success' | 'error'
const ActionFeedback = createContext<(tone: FeedbackTone, message: string) => void>(() => {})

export function useActionFeedback() {
  return useContext(ActionFeedback)
}

export function ActionFeedbackProvider({ children }: { children: ReactNode }) {
  const [feedback, setFeedback] = useState<{ tone: FeedbackTone; message: string } | null>(null)
  const report = useCallback((tone: FeedbackTone, message: string) => setFeedback({ tone, message }), [])

  useEffect(() => {
    if (feedback?.tone !== 'success') return
    const timer = window.setTimeout(() => setFeedback(null), 5000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  function renderMessage(tone: FeedbackTone) {
    if (feedback?.tone !== tone) return null
    const Icon = tone === 'error' ? AlertCircle : CheckCircle2
    return (
      <div className="pointer-events-auto flex w-fit max-w-96 items-center gap-3 rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg">
        <Icon aria-hidden="true" className={tone === 'error' ? 'size-5 shrink-0 text-destructive' : 'size-5 shrink-0 text-emerald-600 dark:text-emerald-400'} />
        <p className="min-w-0 wrap-anywhere">{feedback.message}</p>
        <button type="button" aria-label="Dismiss message" onClick={() => setFeedback(null)} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <ActionFeedback.Provider value={report}>
      {children}
      <div data-print-hide className="site-action-feedback pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-70 grid justify-items-end">
        <div role="status">{renderMessage('success')}</div>
        <div role="alert">{renderMessage('error')}</div>
      </div>
    </ActionFeedback.Provider>
  )
}
