'use client'

import { useActionState } from 'react'
import { useReducedMotion, motion } from 'motion/react'
import { operate } from '@/lib/operations/actions'
import type { Section } from '@/lib/operations/catalog'

export function OperationForm({ section, operation, id, children, label, confirm, className, formId, returnToList }: {
  section: Section; operation?: string; id?: string; children?: React.ReactNode; label: string; confirm?: boolean; className?: string; formId?: string; returnToList?: boolean
}) {
  const [state, action, pending] = useActionState(operate, {})
  const reduceMotion = useReducedMotion()
  const feedback = state.error ?? state.success

  return <form action={action} id={formId} className={className ?? 'ops-form'}>
    <input type="hidden" name="section" value={section} />
    {operation && <input type="hidden" name="operation" value={operation} />}
    {id && <input type="hidden" name="id" value={id} />}
    {returnToList && <input type="hidden" name="return_to_list" value="true" />}
    {children}
    {confirm && <label className="ops-check"><input type="checkbox" name="confirm" required /> Confirm this change</label>}
    <button className={confirm ? 'ops-button ops-danger' : 'ops-button'} type="submit" disabled={pending}>{pending ? 'Saving…' : label}</button>
    {feedback && <motion.p initial={reduceMotion ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
      className={state.error ? 'ops-error' : 'ops-success'} role={state.error ? 'alert' : 'status'}>{feedback}</motion.p>}
  </form>
}
