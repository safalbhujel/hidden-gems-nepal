'use client'

import Link from 'next/link'
import { AlertCircle, RotateCcw } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'

export default function PageError({ reset, unstable_retry }: { reset: () => void; unstable_retry?: () => void }) {
  return (
    <section className="site-shell grid min-h-[58svh] place-items-center py-12 text-center">
      <div className="max-w-md">
        <AlertCircle aria-hidden="true" className="mx-auto mb-4 size-9 text-destructive" />
        <div role="alert">
          <h1 className="trail-heading">This page couldn’t load</h1>
          <p className="mt-3 text-muted-foreground">Try loading it again, or return to the homepage.</p>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button type="button" onClick={unstable_retry ?? reset} className="h-11 gap-2 px-4">
            <RotateCcw aria-hidden="true" /> Try again
          </Button>
          <Link href="/" className={buttonVariants({ variant: 'outline', className: 'h-11 px-4' })}>Home</Link>
        </div>
      </div>
    </section>
  )
}
