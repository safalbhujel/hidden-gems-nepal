'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActionFeedback } from '@/components/layout/action-feedback';
import { getEditablePlace, type EditablePlace, type UpdatedPlace } from '@/app/places/actions';
import type { Category, District, PlaceCardData, Place } from '@/lib/types/places';

const PlaceForm = dynamic(
  () => import('@/components/places/SubmitGemForm').then((module) => module.SubmitGemForm),
  { loading: () => <p role="status" className="text-sm text-muted-foreground">Loading editor…</p> },
);

interface EditPlaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (place: UpdatedPlace) => void;
  place: PlaceCardData | Place;
  categories?: Category[];
  districts?: District[];
}

export function EditPlaceModal(props: EditPlaceModalProps) {
  return props.isOpen ? <OpenPlaceEditor key={props.place.id} {...props} /> : null;
}

function OpenPlaceEditor({ onClose, onSaved, place, categories = [], districts = [] }: EditPlaceModalProps) {
  const router = useRouter();
  const report = useActionFeedback();
  const [editable, setEditable] = useState<EditablePlace | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getEditablePlace(place.id).then((data) => {
      if (!active) return;
      if (data) setEditable(data);
      else setLoadFailed(true);
    }).catch(() => {
      if (active) setLoadFailed(true);
    });
    return () => { active = false; };
  }, [place.id]);

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/55" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(54rem,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto overscroll-contain rounded-xl border bg-card p-4 text-foreground shadow-xl sm:p-6">
          <div className="flex items-start justify-between gap-4 border-b pb-4">
            <div className="min-w-0">
              <Dialog.Title className="text-xl font-semibold tracking-tight">Edit place</Dialog.Title>
              <Dialog.Description className="mt-1 wrap-anywhere text-sm text-muted-foreground">{editable?.name ?? place.name}</Dialog.Description>
            </div>
            <Dialog.Close disabled={saving} aria-label="Close edit place" render={<Button variant="ghost" size="icon-lg" />}>
              <X aria-hidden="true" />
            </Dialog.Close>
          </div>

          {loadFailed && <p role="alert" className="text-sm text-destructive">Could not load this place. Close the editor and try again.</p>}
          {!editable && !loadFailed && <p role="status" className="text-sm text-muted-foreground">Loading place details…</p>}
          {editable && (
            <PlaceForm
              categories={categories}
              districts={districts}
              mapboxToken={editable.mapboxToken}
              edit={{
                place: editable,
                onSavingChange: setSaving,
                onCancel: onClose,
                onSaved: (updated, message) => {
                  onSaved?.(updated);
                  report('success', message);
                  onClose();
                  router.refresh();
                },
              }}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
