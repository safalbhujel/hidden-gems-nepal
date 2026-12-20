import Link from 'next/link'
import { Compass, House } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'

export function NotFoundContent({ title, message }: { title: string; message: string }) {
  return (
    <section className="site-shell grid min-h-[58svh] place-items-center py-12 text-center">
      <div className="max-w-lg">
        <Compass aria-hidden="true" className="mx-auto mb-5 size-12 text-primary-ink" strokeWidth={1.5} />
        <p className="mb-2 text-sm font-semibold text-primary-ink">404</p>
        <h1 className="trail-heading">{title}</h1>
        <p className="mt-3 text-muted-foreground">{message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link href="/explore" className={buttonVariants({ className: 'h-11 gap-2 px-4' })}>
            <Compass aria-hidden="true" /> Explore places
          </Link>
          <Link href="/" className={buttonVariants({ variant: 'outline', className: 'h-11 gap-2 px-4' })}>
            <House aria-hidden="true" /> Home
          </Link>
        </div>
      </div>
    </section>
  )
}
