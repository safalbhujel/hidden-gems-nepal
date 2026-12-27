'use client';

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import type { UpdatedPlace } from '@/app/places/actions';
import { Button } from '@/components/ui/button';
import { EditPlaceModal } from '@/components/places/EditPlaceModal';
import type { Place, PlaceCardData, Category, District } from '@/lib/types/places';

interface PlaceEditTriggerProps {
  place: Place | PlaceCardData;
  categories?: Category[];
  districts?: District[];
  onSaved?: (place: UpdatedPlace) => void;
}

export function PlaceEditTrigger({
  place,
  categories = [],
  districts = [],
  onSaved,
}: PlaceEditTriggerProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className="min-h-11 gap-2 px-4"
      >
        <Pencil aria-hidden="true" />
        Edit place
      </Button>

      <EditPlaceModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSaved={onSaved}
        place={place}
        categories={categories}
        districts={districts}
      />
    </>
  );
}
