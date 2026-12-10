'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { VISIT_SEASONS } from '@/lib/constants/visit-seasons';
import { DEFAULT_HIDDEN_SCORE, MAX_HIDDEN_SCORE, MIN_HIDDEN_SCORE } from '@/lib/utils/hidden-score';

export function VisitSeasonField({ initialSeason }: { initialSeason?: string | null }) {
  const id = useId();
  const [season, setSeason] = useState(initialSeason?.trim() ?? '');
  const selected = VISIT_SEASONS.find(({ value }) => value === season);
  const savedSeason = initialSeason?.trim();
  const isLegacySeason = savedSeason && !VISIT_SEASONS.some(({ value }) => value === savedSeason);

  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>Best time to visit</Label>
      <div className="relative">
        <select
          id={id}
          name="best_season"
          value={season}
          onChange={(event) => setSeason(event.target.value)}
          aria-describedby={id + '-calendar'}
          className="h-11 w-full min-w-0 appearance-none truncate rounded-lg border border-input bg-background px-3 pr-9 text-sm text-foreground transition-colors focus:border-ring"
        >
          <option value="">No season specified</option>
          {isLegacySeason && <option value={savedSeason}>Saved: {savedSeason}</option>}
          {VISIT_SEASONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>
      <p id={id + '-calendar'} className="text-xs text-muted-foreground">
        {selected?.nepali && <><span lang="ne">{selected.nepali}</span>{' · '}</>}
        Bikram Sambat calendar
      </p>
    </div>
  );
}

export function HiddenScoreField({ initialScore = DEFAULT_HIDDEN_SCORE }: { initialScore?: number }) {
  const id = useId();
  const [score, setScore] = useState(initialScore);

  return (
    <div className="space-y-2 rounded-xl border bg-muted/40 p-4">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor={id}>Hidden Score</Label>
        <span className="text-sm font-semibold text-primary-ink tabular-nums">{score}<span className="font-normal text-muted-foreground"> / 100</span></span>
      </div>
      <p id={id + '-hint'} className="text-xs text-muted-foreground">Estimate how well known this spot is.</p>
      <input
        id={id}
        type="range"
        name="hidden_score"
        min={MIN_HIDDEN_SCORE}
        max={MAX_HIDDEN_SCORE}
        step={1}
        value={score}
        onChange={(event) => setScore(event.target.valueAsNumber)}
        aria-describedby={id + '-hint'}
        className="hidden-score-slider"
        style={{ '--score-progress': score + '%' } as React.CSSProperties}
      />
      <div className="flex justify-between gap-4 text-xs text-muted-foreground">
        <span>Well known</span>
        <span>Little known</span>
      </div>
    </div>
  );
}
