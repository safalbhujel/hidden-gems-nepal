// components/admin/DistrictsClient.tsx

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Map, ChevronDown, ChevronRight, Download, MapPin } from 'lucide-react';
import type { AdminProvinceGroup } from '@/lib/admin/types';
import { Button } from '@/components/ui/button';
import { downloadCsv } from '@/lib/utils/download-csv';

interface DistrictsClientProps {
  provinces: AdminProvinceGroup[];
}

export function DistrictsClient({ provinces }: DistrictsClientProps) {
  const [expandedProvinces, setExpandedProvinces] = useState<string[]>(
    provinces.slice(0, 3).map((p) => p.id)
  );

  function toggleProvince(id: string) {
    setExpandedProvinces((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  }

  function handleExportDistrictCSV() {
    const rows = [
      ['Province', 'District', 'Approved Places'],
      ...provinces.flatMap((province) =>
        province.districts.map((district) => [province.name, district.name, district.place_count])
      ),
    ];
    downloadCsv(`nepal_districts_${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  return (
    <div className="space-y-6">
      {/* ── Page Header ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground mb-1">
            <Link href="/admin" className="hover:text-foreground">Admin</Link>
            <span>/</span>
            <span className="text-foreground">Districts & Provinces</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Districts and Provinces
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Review approved places by district across Nepal’s seven provinces.
          </p>
        </div>

        <Button
          type="button"
          onClick={handleExportDistrictCSV}
          disabled={provinces.length === 0}
          variant="outline"
          size="sm"
          className="gap-1.5 text-xs font-semibold"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export District Stats</span>
        </Button>
      </div>

      {/* ── Province Accordions ─────────────────────────────────────── */}
      <div className="space-y-3">
        {provinces.map((prov) => {
          const isExpanded = expandedProvinces.includes(prov.id);

          return (
            <div
              key={prov.id}
              className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs transition-all"
            >
              {/* Province Header */}
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => toggleProvince(prov.id)}
                className="flex w-full items-center justify-between p-4 px-5 text-left hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Map className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      {prov.name} Province
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {prov.districts.length} Districts · {prov.place_count} total verified gems
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 text-muted-foreground">
                  <span className="hidden text-xs font-mono sm:inline">
                    {isExpanded ? 'Collapse' : 'Expand'}
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </div>
              </button>

              {/* Districts Sub-Grid */}
              {isExpanded && (
                <div className="border-t border-border/60 bg-muted/20 p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                    {prov.districts.map((dist) => (
                      <div
                        key={dist.id}
                        className="flex items-center justify-between rounded-xl border border-border/70 bg-background/90 p-3 text-xs shadow-2xs"
                      >
                        <div>
                          <p className="font-bold text-foreground">{dist.name}</p>
                          <span className="text-[10px] text-muted-foreground">
                            {dist.place_count} gems mapped
                          </span>
                        </div>

                        <Link
                          href={`/admin/gems?district=${encodeURIComponent(dist.slug)}`}
                          className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-primary-ink"
                          aria-label={`See places in ${dist.name}`}
                        >
                          <MapPin aria-hidden="true" className="size-4" />
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
