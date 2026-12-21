// components/admin/GemsManagementClient.tsx

'use client';

import { useState, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Search,
  Download,
  Trash2,
  CheckCircle,
  XCircle,
  Eye,
  Star,
  MapPin,
  X,
  Check,
  Plus,
} from 'lucide-react';
import type { AdminPlace, GemStatus } from '@/lib/admin/types';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { canOptimizePlaceImage } from '@/lib/utils/media';
import { useActionFeedback } from '@/components/layout/action-feedback';
import { downloadCsv } from '@/lib/utils/download-csv';
import { CategoryIcon } from '@/components/icons/CategoryIcon';
import { GemDetailDrawer } from './GemDetailDrawer';
import { RejectPlaceDialog } from './RejectPlaceDialog';
import {
  approveGemAction,
  bulkApproveGemsAction,
  bulkRejectGemsAction,
  deleteGemAction,
} from '@/lib/admin/actions';
import { useRouter } from 'next/navigation';

interface GemsManagementClientProps {
  initialPlaces: AdminPlace[];
  districtSlug?: string;
}

export function GemsManagementClient({ initialPlaces, districtSlug }: GemsManagementClientProps) {
  const router = useRouter();
  const report = useActionFeedback();
  const [places, setPlaces] = useState<AdminPlace[]>(initialPlaces);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<GemStatus | 'ALL'>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<AdminPlace | null>(null);
  const [rejectPlace, setRejectPlace] = useState<AdminPlace | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [deletePlace, setDeletePlace] = useState<AdminPlace | null>(null);
  const [confirmBulkRejection, setConfirmBulkRejection] = useState(false);

  // Filtered places matching active filters
  const filteredPlaces = useMemo(() => {
    return places.filter((p) => {
      const matchSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.district?.name.toLowerCase().includes(search.toLowerCase()) ||
        p.submitter?.username?.toLowerCase().includes(search.toLowerCase());

      const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
      const matchDistrict = !districtSlug || p.district?.slug === districtSlug;

      return matchSearch && matchStatus && matchDistrict;
    });
  }, [places, search, statusFilter, districtSlug]);

  // Bulk selection handlers
  const allSelected =
    filteredPlaces.length > 0 && filteredPlaces.every(({ id }) => selectedIds.includes(id));

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredPlaces.map((p) => p.id));
    }
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  // Quick action: approve
  async function handleApprove(id: string) {
    setIsProcessing(true);
    const result = await approveGemAction(id).catch(() => null);
    setIsProcessing(false);
    if (!result?.success) {
      report('error', result?.error || 'The place could not be approved.');
      return;
    }
    setPlaces((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: 'APPROVED' } : p))
    );
    report('success', result.message || 'Place approved.');
    router.refresh();
  }

  // Quick action: delete
  async function handleDelete(id: string) {
    setDeletePlace(null);
    setIsProcessing(true);
    const result = await deleteGemAction(id).catch(() => null);
    setIsProcessing(false);
    if (!result?.success) {
      report('error', result?.error || 'The place could not be deleted.');
      return;
    }
    setPlaces((prev) => prev.filter((p) => p.id !== id));
    setSelectedIds((prev) => prev.filter((item) => item !== id));
    report('success', result.message || 'Place deleted.');
    router.refresh();
  }

  // Bulk actions
  async function handleBulkUpdate(status: 'APPROVED' | 'REJECTED') {
    if (selectedIds.length === 0 || isProcessing) return;
    setConfirmBulkRejection(false);
    setIsProcessing(true);
    const update = status === 'APPROVED' ? bulkApproveGemsAction : bulkRejectGemsAction;
    const result = await update(selectedIds).catch(() => null);
    setIsProcessing(false);
    if (!result?.success) {
      report('error', result?.error || 'The selected places could not be updated.');
      return;
    }
    const updated = new Set(result.updatedIds);
    setPlaces((prev) =>
      prev.map((p) => (updated.has(p.id) ? { ...p, status } : p))
    );
    setSelectedIds((previous) => previous.filter((id) => !updated.has(id)));
    report('success', result.message || 'Places updated.');
    router.refresh();
  }

  // Export to CSV
  function handleExportCSV() {
    const rows = [
      ['ID', 'Name', 'District', 'Status', 'Rating', 'Hidden Score', 'Submitted By'],
      ...filteredPlaces.map((p) => [
        p.id,
        p.name,
        p.district?.name || 'Nepal',
        p.status,
        p.average_rating,
        p.hidden_score,
        p.submitter?.username || 'anonymous',
      ]),
    ];
    downloadCsv(`hiddengems_nepal_export_${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  return (
    <div className="space-y-6">
      {/* ── Page Header & Top Bar ───────────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground mb-1">
            <Link href="/admin" className="hover:text-foreground">Admin</Link>
            <span>/</span>
            <span className="text-foreground">Gems Management</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Destinations & Gems
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Full inventory management, geocoding validation, and moderation for {places.length} destinations.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="gap-1.5 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>
          <Link href="/submit" target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: 'sm', className: 'gap-1.5 text-xs' })}>
            <Plus aria-hidden="true" className="size-3.5" />
            <span>Share a Place</span>
          </Link>
        </div>
      </div>

      {districtSlug && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="min-w-0 wrap-anywhere">District filter: {places.find((place) => place.district?.slug === districtSlug)?.district?.name || districtSlug}</span>
          <Link href="/admin/gems" className="font-medium text-primary-ink underline underline-offset-4">Clear district filter</Link>
        </div>
      )}

      {/* ── Filter Bar ──────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-3 shadow-2xs">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by gem name, submitter, or location..."
            className="w-full rounded-xl border border-border/80 bg-background/80 pl-9 pr-8 py-1.5 text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Status Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
              className={`rounded-xl px-3 py-1.5 font-semibold transition-colors shrink-0 ${
                statusFilter === status
                  ? 'bg-foreground text-background shadow-xs'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
              }`}
            >
              <span>{status}</span>
              <span className="ml-1.5 text-[10px] opacity-75">
                ({status === 'ALL' ? places.length : places.filter((p) => p.status === status).length})
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Bulk Actions Floating Toolbar (When rows selected) ───────── */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 px-4 motion-safe:animate-in motion-safe:fade-in">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <span className="rounded-md bg-primary text-white px-2 py-0.5 text-[11px]">
              {selectedIds.length}
            </span>
            <span>items selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => handleBulkUpdate('APPROVED')}
              disabled={isProcessing}
              className="h-8 gap-1 text-xs font-bold bg-[#2D8659] hover:bg-[#236b46] text-white"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              <span>Bulk Approve</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmBulkRejection(true)}
              disabled={isProcessing}
              className="h-8 gap-1 text-xs font-bold text-destructive hover:bg-destructive/10 border-destructive/30"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Bulk Reject</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds([])}
              className="h-8 text-xs text-muted-foreground"
            >
              Clear Selection
            </Button>
          </div>
        </div>
      )}

      {/* ── Rich Data Table ─────────────────────────────────────────── */}
      <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs">
          <table className="admin-places-table w-full table-fixed text-left text-xs">
            {/* Table Header */}
            <thead className="border-b border-border/80 bg-muted/40 font-bold uppercase tracking-wider text-muted-foreground text-[10px]">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all destinations in the list"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <span className="ml-2 xl:hidden">Select all</span>
                </th>
                <th className="w-1/5 px-4 py-3">Destination Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">District</th>
                <th className="px-4 py-3">Submitted By</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Hidden Score</th>
                <th className="px-4 py-3">Rating</th>
                <th className="w-36 px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-border/60">
              {filteredPlaces.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted-foreground">
                    No destinations match the active search or status criteria.
                  </td>
                </tr>
              ) : (
                filteredPlaces.map((place) => {
                  const isChecked = selectedIds.includes(place.id);

                  return (
                    <tr
                      key={place.id}
                      className={`admin-place-row group transition-colors ${
                        isChecked
                          ? 'bg-primary/5'
                          : 'hover:bg-muted/40'
                      }`}
                    >
                      <td className="admin-place-checkbox px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${place.name}`}
                          checked={isChecked}
                          onChange={() => toggleSelectRow(place.id)}
                          className="rounded border-border text-primary focus:ring-primary"
                        />
                      </td>

                      {/* Gem Name + Thumbnail */}
                      <td className="admin-place-name px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedPlace(place)}
                          className="flex min-h-10 w-full items-center gap-2 text-left cursor-pointer"
                        >
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-muted border border-border/60">
                            {place.cover_image_url ? (
                              <Image
                                src={place.cover_image_url}
                                alt=""
                                fill
                                unoptimized={!canOptimizePlaceImage(place.cover_image_url)}
                                className="object-cover"
                                sizes="36px"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-primary">
                                <CategoryIcon slug={place.category?.slug} name={place.category?.name} icon={place.category?.icon} className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-foreground group-hover:text-primary transition-colors line-clamp-1">
                              {place.name}
                            </p>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {place.id.slice(0, 8)}
                            </span>
                          </div>
                        </button>
                      </td>

                      {/* Category */}
                      <td data-label="Category" className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
                          <CategoryIcon slug={place.category?.slug} name={place.category?.name} icon={place.category?.icon} className="h-3 w-3 text-primary" />
                          <span>{place.category?.name || 'General'}</span>
                        </span>
                      </td>

                      {/* District */}
                      <td data-label="District" className="px-4 py-3">
                        <div className="flex items-center gap-1 text-foreground/90">
                          <MapPin className="h-3 w-3 text-primary" />
                          <span>{place.district?.name || 'Nepal'}</span>
                        </div>
                      </td>

                      {/* Submitter */}
                      <td data-label="Submitted by" className="px-4 py-3 text-muted-foreground wrap-anywhere">
                        {place.submitter?.username ? '@' + place.submitter.username : 'Unknown'}
                      </td>

                      {/* Status */}
                      <td data-label="Status" className="px-4 py-3">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            place.status === 'APPROVED'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : place.status === 'PENDING'
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              : 'bg-red-500/10 text-red-600 dark:text-red-400'
                          }`}
                        >
                          {place.status}
                        </span>
                      </td>

                      {/* Hidden Score */}
                      <td data-label="Hidden score" className="px-4 py-3 font-mono font-bold text-primary-ink">
                        {place.hidden_score}
                      </td>

                      {/* Rating */}
                      <td data-label="Rating" className="px-4 py-3">
                        <div className="flex items-center gap-1 text-amber-500 font-semibold">
                          <Star className="h-3 w-3 fill-amber-500" />
                          <span>{place.average_rating > 0 ? place.average_rating.toFixed(1) : '—'}</span>
                        </div>
                      </td>

                      {/* Row Actions */}
                      <td className="admin-place-actions px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setSelectedPlace(place)}
                            className="size-11 text-muted-foreground hover:text-foreground xl:size-8"
                            aria-label={`View ${place.name}`}
                            title="View details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>

                          {place.status === 'PENDING' && (
                            <Button
                              type="button"
                              size="icon"
                              onClick={() => handleApprove(place.id)}
                              disabled={isProcessing}
                              className="size-11 bg-[#2D8659] hover:bg-[#236b46] text-white xl:size-8"
                              aria-label={`Approve ${place.name}`}
                              title="Approve immediately"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                          )}

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletePlace(place)}
                            disabled={isProcessing}
                            className="size-11 text-muted-foreground hover:text-destructive hover:bg-destructive/10 xl:size-8"
                            aria-label={`Delete ${place.name}`}
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        {/* Table Footer */}
        <div className="flex items-center justify-between border-t border-border/80 bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
          <span>Showing {filteredPlaces.length} of {places.length} destinations</span>
        </div>
      </div>

      {/* ── Slide-Over Detail Drawer ─────────────────────────────────── */}
      <GemDetailDrawer
        place={selectedPlace}
        onClose={() => setSelectedPlace(null)}
        onStatusChanged={(id, newStatus) => {
          setPlaces((prev) =>
            prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p))
          );
        }}
        onOpenRejectModal={(place) => setRejectPlace(place)}
      />

      {/* ── Rejection Reason Modal ───────────────────────────────────── */}
      <RejectPlaceDialog
        place={rejectPlace}
        onClose={() => setRejectPlace(null)}
        onSuccess={(id) => {
          setPlaces((prev) =>
            prev.map((p) => (p.id === id ? { ...p, status: 'REJECTED' } : p))
          );
          setSelectedPlace(null);
        }}
      />
      <ConfirmationDialog
        open={Boolean(deletePlace)}
        title="Delete this place?"
        description={`${deletePlace?.name ?? 'This place'} will be permanently removed.`}
        confirmLabel="Delete place"
        onCancel={() => setDeletePlace(null)}
        onConfirm={() => { if (deletePlace) void handleDelete(deletePlace.id) }}
      />
      <ConfirmationDialog
        open={confirmBulkRejection}
        title="Reject selected places?"
        description={`${selectedIds.length} selected ${selectedIds.length === 1 ? 'place will' : 'places will'} be removed from public listings and kept in the admin records.`}
        confirmLabel="Reject selected places"
        onCancel={() => setConfirmBulkRejection(false)}
        onConfirm={() => void handleBulkUpdate('REJECTED')}
      />
    </div>
  );
}
