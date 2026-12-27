import Link from 'next/link';
import { ArrowRight, FilePenLine } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { PlaceResearchPrompt } from '@/components/places/PlaceResearchPrompt';

export function SubmissionOptions({ formHref }: { formHref: string }) {
  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-4">
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground sm:p-5">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <FilePenLine aria-hidden="true" className="size-5 shrink-0 text-primary-ink" />
            Fill out the form yourself
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Tell us what makes the place special, how to get there, and add a photo. You can also pin the location and share a tip for visitors.
          </p>
        </div>
        <Link href={formHref} className={buttonVariants({ className: 'mt-auto min-h-11 w-fit gap-2 px-3' })}>
          Go to the form <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
        </Link>
      </div>
      <span className="self-center justify-self-center text-sm font-medium">or</span>
      <PlaceResearchPrompt />
    </div>
  );
}
