'use client';

import { useId, useState, useTransition } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { LoaderCircle, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useActionFeedback } from '@/components/layout/action-feedback';
import { HiddenScoreField, VisitSeasonField } from '@/components/places/PlaceVisitFields';
import { updatePlaceAction } from '@/app/places/actions';
import type { Category, District, PlaceCardData, Place } from '@/lib/types/places';

interface EditPlaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  place: PlaceCardData | Place;
  categories?: Category[];
  districts?: District[];
  isAdmin?: boolean;
}

const inputClass = 'min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm font-normal transition-colors focus:border-ring';
const fieldClass = 'block min-w-0 space-y-2 text-sm font-medium';

export function EditPlaceModal(props: EditPlaceModalProps) {
  return props.isOpen ? <OpenPlaceEditor key={props.place.id} {...props} /> : null;
}

function OpenPlaceEditor({ onClose, place, categories = [], districts = [], isAdmin = false }: EditPlaceModalProps) {
  const router = useRouter();
  const report = useActionFeedback();
  const editorId = useId();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const categoryId = place.category_id ?? place.categories?.id ?? '';
  const districtId = place.district_id ?? place.districts?.id ?? '';

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    const data = new FormData(event.currentTarget);

    startTransition(async () => {
      try {
        const result = await updatePlaceAction(data);
        if (result.success) {
          report('success', 'Place changes saved.');
          onClose();
          router.refresh();
        } else {
          setError(result.error ?? 'Failed to save your changes.');
        }
      } catch {
        setError('Could not save your changes. Please try again.');
      }
    });
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/55" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto overscroll-contain rounded-xl border bg-card p-5 text-foreground shadow-xl motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 duration-200 ease-ui-out sm:p-6">
          <div className="flex items-start justify-between gap-4 border-b pb-4">
            <div className="min-w-0">
              <Dialog.Title className="text-xl font-semibold tracking-tight">Edit place</Dialog.Title>
              <Dialog.Description className="mt-1 break-words text-sm text-muted-foreground">{place.name}</Dialog.Description>
            </div>
            <Dialog.Close disabled={pending} aria-label="Close edit place" render={<Button variant="ghost" size="icon-lg" />}>
              <X aria-hidden="true" />
            </Dialog.Close>
          </div>

          {error && <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm">{error}</p>}

          <form onSubmit={save} aria-busy={pending}>
            <fieldset disabled={pending} className="min-w-0 space-y-5">
              <input type="hidden" name="placeId" value={place.id} />
              {isAdmin && (
                <label className={fieldClass}>
                  Moderation status
                  <select name="status" defaultValue={place.status ?? 'PENDING'} className={inputClass}>
                    <option value="PENDING">Pending</option>
                    <option value="APPROVED">Approved</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </label>
              )}
              <label className={fieldClass}>
                Place name
                <input name="name" required defaultValue={place.name} className={inputClass} />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className={fieldClass}>
                  Category
                  <select name="category_id" defaultValue={categoryId} className={inputClass}>
                    <option value="">Select a category</option>
                    {categoryId && !categories.some(({ id }) => id === categoryId) && (
                      <option value={categoryId}>{place.categories?.name ?? 'Saved category'}</option>
                    )}
                    {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </label>
                <label className={fieldClass}>
                  District
                  <select name="district_id" defaultValue={districtId} className={inputClass}>
                    <option value="">Select a district</option>
                    {districtId && !districts.some(({ id }) => id === districtId) && (
                      <option value={districtId}>{place.districts?.name ?? 'Saved district'}</option>
                    )}
                    {districts.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </label>
              </div>

              <div className={fieldClass}>
                <label htmlFor={editorId + '-description'}>Description</label>
                <textarea id={editorId + '-description'} name="description" required defaultValue={place.description ?? ''} rows={3} className={inputClass} />
              </div>
              <div className={fieldClass}>
                <label htmlFor={editorId + '-highlight'}>What makes it special?</label>
                <textarea id={editorId + '-highlight'} name="why_special" defaultValue={place.why_special ?? ''} rows={2} className={inputClass} />
              </div>

              <div className="space-y-4 border-t pt-5">
                <label className={fieldClass}>
                  Landmark or local area
                  <input name="map_url" defaultValue={place.map_url ?? ''} className={inputClass} />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={fieldClass}>
                    Latitude
                    <input type="number" step="any" name="latitude" defaultValue={place.latitude ?? ''} className={inputClass} />
                  </label>
                  <label className={fieldClass}>
                    Longitude
                    <input type="number" step="any" name="longitude" defaultValue={place.longitude ?? ''} className={inputClass} />
                  </label>
                </div>
              </div>

              <div className="space-y-4 border-t pt-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <VisitSeasonField initialSeason={place.best_season} />
                  <label className={fieldClass}>
                    Estimated cost
                    <input name="budget" defaultValue={place.budget ?? ''} className={inputClass} />
                  </label>
                </div>
                <div className={fieldClass}>
                  <label htmlFor={editorId + '-tips'}>Tips for visitors</label>
                  <textarea id={editorId + '-tips'} name="travel_tips" defaultValue={place.travel_tips ?? ''} rows={2} className={inputClass} />
                </div>
                <HiddenScoreField initialScore={place.hidden_score} />
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                <Dialog.Close render={<Button variant="outline" className="h-10 px-4" />}>Cancel</Dialog.Close>
                <Button type="submit" className="h-10 gap-2 px-5">
                  {pending && <LoaderCircle aria-hidden="true" className="animate-spin" />}
                  {pending ? 'Saving changes…' : 'Save changes'}
                </Button>
              </div>
            </fieldset>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
