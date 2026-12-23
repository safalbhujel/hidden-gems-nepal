import type { ReactNode } from 'react'
import { MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'

interface PlaceCardFrameProps {
  media: ReactNode
  location?: ReactNode
  title: ReactNode
  status?: ReactNode
  bookmark?: ReactNode
  summary?: ReactNode
  category?: ReactNode
  score?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  className?: string
  placeholder?: boolean
}

export function PlaceCardLocation({ district }: { district?: string | null }) {
  if (!district) return null

  return (
    <>
      <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-primary-ink" />
      <span className="truncate">{district}</span>
    </>
  )
}

export function PlaceCardFrame({
  media, location, title, status, bookmark, summary, category, score, actions, footer, className, placeholder,
}: PlaceCardFrameProps) {
  return (
    <article
      aria-hidden={placeholder || undefined}
      className={cn('gem-card group min-w-0 overflow-hidden rounded-xl border bg-card', className)}
    >
      <div className="gem-card-media">{media}</div>
      <div className="gem-card-body">
        <div className="gem-card-heading">
          <div className="gem-card-location">{location}</div>
          {bookmark && <div className="gem-card-bookmark">{bookmark}</div>}
          <h3 className="gem-card-title"><span className="line-clamp-2">{title}</span></h3>
          <div className="gem-card-status">{status}</div>
        </div>
        <div className="gem-card-summary"><div className="line-clamp-2">{summary}</div></div>
        <div className="gem-card-meta">
          <div className="min-w-0">{category}</div>
          {score}
        </div>
        <div className="gem-card-actions">{actions}</div>
      </div>
      <div className="gem-card-footer">{footer}</div>
    </article>
  )
}
