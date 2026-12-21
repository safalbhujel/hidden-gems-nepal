import type { Metadata } from 'next'
import './operations.css'

export const metadata: Metadata = { title: 'Staff console', robots: { index: false, follow: false } }

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="ops-root">{children}</div>
}
