import { Skeleton } from '@/components/ui/skeleton'

export default function PlaceLoading() {
  return (
    <div className="site-shell py-8" role="status">
      <span className="sr-only">Loading place details…</span>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]" aria-hidden="true">
        <div className="space-y-5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-12 w-4/5 max-w-xl" />
          <Skeleton className="aspect-video w-full rounded-xl" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <Skeleton className="hidden h-60 rounded-xl lg:block" />
      </div>
    </div>
  )
}
