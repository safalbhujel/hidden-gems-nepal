'use client'

import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useActionFeedback } from '@/components/layout/action-feedback'

export function CopyPlaceLink({ path }: { path: string }) {
  const report = useActionFeedback()

  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href)
      report('success', 'Place link copied.')
    } catch {
      report('error', 'The link could not be copied. You can copy it from your address bar.')
    }
  }

  return <Button type="button" variant="outline" className="col-span-2 min-h-11" onClick={copy}><Copy aria-hidden="true" /> Copy place link</Button>
}
