'use client'

// Adapted from Cnippet UI's Accordion (MIT).
import { Accordion as Primitive } from '@base-ui/react/accordion'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Accordion = Primitive.Root
export const AccordionItem = Primitive.Item

export function AccordionTrigger({ children, className, ...props }: Primitive.Trigger.Props) {
  return (
    <Primitive.Header className="flex">
      <Primitive.Trigger className={cn('faq-accordion-trigger', className)} {...props}>
        {children}
        <Plus aria-hidden="true" className="faq-accordion-icon size-5 shrink-0" />
      </Primitive.Trigger>
    </Primitive.Header>
  )
}

export function AccordionPanel({ children, className, ...props }: Primitive.Panel.Props) {
  return (
    <Primitive.Panel className={cn('faq-accordion-panel', className)} {...props}>
      <div className="max-w-prose px-4 pb-5 text-sm leading-relaxed text-muted-foreground sm:px-5 sm:text-base">
        {children}
      </div>
    </Primitive.Panel>
  )
}
