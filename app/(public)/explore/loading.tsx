import { Skeleton } from '@/components/ui/skeleton'

export default function ExploreLoading() {
  return (
    <div className="site-shell py-8 sm:py-12" role="status">
      <span className="sr-only">Loading places</span>
      <div aria-hidden="true" className="grid gap-6">
        <Skeleton className="h-9 w-3/4 max-w-md motion-reduce:animate-none" />
        <Skeleton className="h-4 w-1/2 max-w-68 motion-reduce:animate-none" />
        <Skeleton className="h-[clamp(13rem,36vw,30rem)] w-full rounded-xl motion-reduce:animate-none" />
      </div>
    </div>
  )
}
