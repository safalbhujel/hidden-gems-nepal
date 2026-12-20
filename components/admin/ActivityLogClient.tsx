'use client';

import Link from 'next/link';
import { Download } from 'lucide-react';
import type { AdminActivityItem } from '@/lib/admin/types';
import { Button } from '@/components/ui/button';
import { downloadCsv } from '@/lib/utils/download-csv';

interface ActivityLogClientProps {
  initialActivity: AdminActivityItem[];
  unavailable?: boolean;
}

export function ActivityLogClient({ initialActivity, unavailable }: ActivityLogClientProps) {
  function exportActivity() {
    downloadCsv('hidden-gems-submissions.csv', [
      ['Submitted', 'Place', 'Current status'],
      ...initialActivity.map(({ timestamp, target, status }) => [timestamp, target, status]),
    ]);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm font-medium text-primary-ink hover:underline">Admin</Link>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Submission Activity</h1>
          <p className="mt-1 text-sm text-muted-foreground">Recent submissions and their current review status.</p>
        </div>
        <Button type="button" variant="outline" onClick={exportActivity} disabled={initialActivity.length === 0} className="h-11 gap-2">
          <Download aria-hidden="true" /> Export CSV
        </Button>
      </div>
      {unavailable ? (
        <p role="alert" className="rounded-xl border bg-card p-4 text-sm text-destructive">Submission activity couldn’t load. Refresh to try again.</p>
      ) : initialActivity.length === 0 ? (
        <p role="status" className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">No submissions yet.</p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {initialActivity.map(({ id, timestamp, target, status }) => (
            <li key={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 p-4">
              <p className="min-w-0 font-medium text-foreground wrap-anywhere">{target}</p>
              <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium capitalize">{status.toLowerCase()}</span>
              <p className="text-sm text-muted-foreground">{timestamp}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
