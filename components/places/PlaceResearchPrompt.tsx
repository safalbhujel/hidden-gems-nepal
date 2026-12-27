'use client';

import { useId, useState } from 'react';
import { Check, Copy, MessageSquareText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PLACE_RESEARCH_PROMPT } from '@/lib/constants/place-research-prompt';

export function PlaceResearchPrompt() {
  const hintId = useId();
  const previewId = useId();
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [showPrompt, setShowPrompt] = useState(false);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(PLACE_RESEARCH_PROMPT);
      setStatus('copied');
    } catch {
      setStatus('error');
      setShowPrompt(true);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground sm:p-5">
      <div>
        <h3 className="flex items-center gap-2 font-semibold">
          <MessageSquareText aria-hidden="true" className="size-5 shrink-0 text-primary-ink" />
          Use the submission prompt
        </h3>
        <p id={hintId} className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Only have the place name? Paste the prompt into your AI chat and tell it the name. Add a nearby village or district if you know it.
          Check the draft description, directions, and travel tips, then paste them into the form.
        </p>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="button" variant="outline" className="min-h-11 gap-2 px-3" aria-describedby={hintId} onClick={copyPrompt}>
          {status === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {status === 'copied' ? 'Prompt copied' : 'Copy submission prompt'}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11 px-3" aria-expanded={showPrompt} aria-controls={previewId} onClick={() => setShowPrompt(!showPrompt)}>
          {showPrompt ? 'Hide prompt' : 'Preview prompt'}
        </Button>
      </div>
      <p role="status" className={status === 'error' ? 'text-sm text-muted-foreground' : 'sr-only'}>
        {status === 'copied' && 'Submission prompt copied to clipboard.'}
        {status === 'error' && (showPrompt ? 'Clipboard access is unavailable. Select and copy the prompt below.' : 'Clipboard access is unavailable. Open the preview to copy the prompt.')}
      </p>
      <div id={previewId} hidden={!showPrompt}>
        {showPrompt && (
          <textarea
            aria-label="Submission prompt text"
            readOnly
            rows={8}
            value={PLACE_RESEARCH_PROMPT}
            onFocus={(event) => event.currentTarget.select()}
            className="block w-full rounded-md border border-input bg-background p-3 text-sm"
          />
        )}
      </div>
    </div>
  );
}
