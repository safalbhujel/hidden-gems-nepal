'use client'

import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useActionFeedback } from '@/components/layout/action-feedback'
import { siteOrigin } from '@/lib/site-origin'

export function CopyPlaceLink({ path }: { path: string }) {
  const report = useActionFeedback()
  const [state, setState] = useState<'idle' | 'pending' | 'copied'>('idle')

  useEffect(() => {
    if (state !== 'copied') return
    const timeout = window.setTimeout(() => setState('idle'), 2600)
    return () => window.clearTimeout(timeout)
  }, [state])

  async function copy() {
    setState('pending')
    try {
      await navigator.clipboard.writeText(new URL(path, siteOrigin).href)
      setState('copied')
      report('success', 'Place link copied.')
    } catch {
      setState('idle')
      report('error', 'The link could not be copied. You can copy it from your address bar.')
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="col-span-2 min-h-11 data-[copied]:border-primary/35 data-[copied]:bg-primary/10 data-[copied]:text-primary-ink"
      data-copied={state === 'copied' || undefined}
      aria-busy={state === 'pending'}
      disabled={state === 'pending'}
      onClick={copy}
    >
      <span aria-hidden="true" className={state === 'copied' ? 'site-icon-switch action-confirm-pulse' : 'site-icon-switch'} data-switched={state === 'copied'}>
        <Copy className="size-4" /><Check className="size-4" />
      </span>
      {state === 'copied' ? 'Link copied' : state === 'pending' ? 'Copying link…' : 'Copy place link'}
    </Button>
  )
}
