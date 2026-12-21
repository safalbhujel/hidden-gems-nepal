'use client'

import { AlertDialog } from '@base-ui/react/alert-dialog'
import { Button } from './button'

interface ConfirmationDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmationDialog({ open, title, description, confirmLabel, onCancel, onConfirm }: ConfirmationDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => { if (!next) onCancel() }}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="site-dialog-backdrop" />
        <AlertDialog.Popup className="nav-surface site-confirmation-popup space-y-4">
          <AlertDialog.Title className="text-lg font-semibold tracking-tight">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-sm leading-relaxed text-muted-foreground wrap-anywhere">{description}</AlertDialog.Description>
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialog.Close render={<Button type="button" variant="outline" className="min-h-11" />}>Cancel</AlertDialog.Close>
            <Button type="button" variant="destructive" className="min-h-11" onClick={onConfirm}>{confirmLabel}</Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
