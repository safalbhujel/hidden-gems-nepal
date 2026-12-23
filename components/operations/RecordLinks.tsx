import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'

export function AdminPreviewLink({ href, children, className = 'ops-link' }: { href: string; children: React.ReactNode; className?: string }) {
  return <Link href={href} target="_blank" rel="noopener noreferrer" prefetch={false} className={className}>
    {children}<ArrowUpRight size={15} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
  </Link>
}
