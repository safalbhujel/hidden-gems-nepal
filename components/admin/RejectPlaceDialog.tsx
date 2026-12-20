'use client'

import { useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { rejectGemAction } from '@/lib/admin/actions'
import type { AdminPlace } from '@/lib/admin/types'
import { Button } from '@/components/ui/button'
import { useActionFeedback } from '@/components/layout/action-feedback'

export function RejectPlaceDialog({ place, onClose, onSuccess }: {
  place: AdminPlace | null
  onClose: () => void
  onSuccess: (id: string) => void
}) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string>()
  const report = useActionFeedback()

  function close() {
    if (isSubmitting) return
    setError(undefined)
    onClose()
  }

  async function reject() {
    if (!place || isSubmitting) return
    setIsSubmitting(true)
    setError(undefined)
    const result = await rejectGemAction(place.id).catch(() => null)
    setIsSubmitting(false)
    if (!result?.success) {
      setError(result?.error || 'The place could not be rejected. Please try again.')
      return
    }
    report('success', result.message || 'Place rejected.')
    onSuccess(place.id)
    onClose()
  }

  return (
    <Dialog.Root open={Boolean(place)} onOpenChange={(open) => { if (!open) close() }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-60 bg-black/50" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-60 w-[min(26rem,calc(100%_-_2rem))] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl border bg-popover p-5 text-popover-foreground shadow-xl">
          <Dialog.Title className="text-lg font-semibold">Reject this place?</Dialog.Title>
          <Dialog.Description className="text-sm text-muted-foreground wrap-anywhere">
            {place?.name} will be removed from public listings and kept in the admin records.
          </Dialog.Description>
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Dialog.Close render={<Button variant="outline" disabled={isSubmitting} className="h-11" />}>Cancel</Dialog.Close>
            <Button type="button" variant="destructive" disabled={isSubmitting} onClick={reject} className="h-11">
              {isSubmitting ? 'Rejecting…' : 'Reject place'}
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
