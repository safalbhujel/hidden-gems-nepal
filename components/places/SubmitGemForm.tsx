'use client';

import { useCallback, useEffect, useState, useRef, type DragEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Send,
  UploadCloud,
  Link2,
  Plus,
  Trash2,
  Star,
  Film,
  ExternalLink,
  Video,
} from 'lucide-react';
import { SocialPlatformIcon } from '@/components/ui/social-platform-icon';
import type { Category, District, PlaceCardData } from '@/lib/types/places';
import { LocationPickerMap, type Coordinates, type LocationDetails } from '@/components/maps/LocationPickerMap';
import { submitPlace } from '@/app/submit/actions';
import { updatePlaceAction, type EditablePlace, type UpdatedPlace } from '@/app/places/actions';
import { PlaceCard } from '@/components/places/PlaceCard';
import { PlaceSocialMediaSources } from '@/components/places/PlaceSocialMediaSources';
import { PlaceVideo } from '@/components/places/PlaceVideo';
import { PlaceEditTrigger } from '@/components/places/PlaceEditTrigger';
import { SubmissionOptions } from '@/components/places/SubmissionOptions';
import { VerificationBadge } from '@/components/places/PlaceVerification';
import { HiddenScoreField, VisitSeasonField } from '@/components/places/PlaceVisitFields';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label, RequiredMark } from '@/components/ui/label';
import { preparePlacePhotos } from '@/lib/utils/prepare-place-photos';
import { isHttpUrl } from '@/lib/utils/geo';
import {
  detectPlatform,
  getPlatformLabel,
  type MediaSource,
  type SocialPlatform,
} from '@/lib/utils/media';

interface SubmitGemFormProps {
  mapboxToken?: string;
  categories: Category[];
  districts: District[];
  edit?: {
    place: EditablePlace;
    onSaved: (place: UpdatedPlace, message: string) => void;
    onSavingChange: (saving: boolean) => void;
    onCancel: () => void;
  };
}

const submissionLabels = {
  idle: 'Submit place',
  preparing: 'Preparing photos…',
  sending: 'Submitting place…',
  saved: 'Place submitted',
};

const photoTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

interface ImageItem {
  id: string;
  file?: File;
  previewUrl: string;
  sourceType: 'upload' | 'url';
  savedId?: string;
}

interface MediaSourceItem {
  id: string;
  url: string;
  platform: SocialPlatform;
  title?: string;
  author?: string;
  file?: File;
  savedIndex?: number;
}

export function SubmitGemForm({ categories, districts, mapboxToken, edit }: SubmitGemFormProps) {
  const initial = edit?.place;
  const [coords, setCoords] = useState<Coordinates | undefined>(initial?.coordinates ?? undefined);
  const [address, setAddress] = useState(initial?.map_url ?? '');
  const [selectedDistrictId, setSelectedDistrictId] = useState(initial?.district_id ?? '');
  const [submitStage, setSubmitStage] = useState<keyof typeof submissionLabels>('idle');
  const submissionLocked = useRef(false);
  const isSubmitting = submitStage !== 'idle';
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [submittedPlace, setSubmittedPlace] = useState<PlaceCardData | null>(null);
  const [submittedMedia, setSubmittedMedia] = useState<MediaSource[]>([]);
  const [uploadWarning, setUploadWarning] = useState<string | null>(null);

  // ── Images State ──────────────────────────────────────────────────────────
  const [images, setImages] = useState<ImageItem[]>(() => initial?.photos.map(({ id, url }) => ({
    id, savedId: id, previewUrl: url, sourceType: 'url',
  })) ?? []);
  const [pastedImageUrl, setPastedImageUrl] = useState('');
  const [photoError, setPhotoError] = useState<string>();
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const uploadPreviewUrls = useRef(new Set<string>());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoUploadButton = useRef<HTMLButtonElement>(null);

  // ── Videos & Social Links State ───────────────────────────────────────────
  const [mediaSources, setMediaSources] = useState<MediaSourceItem[]>(() => initial?.media.map((source, index) => ({
    ...source, id: `saved-media-${index}`, savedIndex: index,
  })) ?? []);
  const [socialLinkInput, setSocialLinkInput] = useState('');
  const [socialTitleInput, setSocialTitleInput] = useState('');
  const [socialAuthorInput, setSocialAuthorInput] = useState('');
  const [linkError, setLinkError] = useState<string>();
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (isSuccess) resultRef.current?.focus();
  }, [isSuccess]);

  const addPhotoFiles = useCallback((files: FileList | File[]) => {
    if (submissionLocked.current || files.length === 0) return;

    const newItems: ImageItem[] = [];
    for (const file of Array.from(files)) {
      if (!photoTypes.includes(file.type) || file.size === 0) continue;
      const previewUrl = URL.createObjectURL(file);
      uploadPreviewUrls.current.add(previewUrl);
      newItems.push({ id: previewUrl, file, previewUrl, sourceType: 'upload' });
    }

    if (newItems.length) setImages((prev) => [...prev, ...newItems]);
    setPhotoError(newItems.length === files.length ? undefined : 'Use JPG, PNG or WebP photo files that are not empty.');
  }, []);

  useEffect(() => {
    const urls = uploadPreviewUrls.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (isSuccess) return;

    function handlePhotoPaste(event: ClipboardEvent) {
      const clipboard = event.clipboardData;
      if (!clipboard || event.defaultPrevented || submissionLocked.current) return;

      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable ||
        (target.closest('input, textarea, select') && clipboard.getData('text/plain')))) return;

      const files = Array.from(clipboard.files);
      if (files.length === 0) {
        for (const item of Array.from(clipboard.items)) {
          const file = item.kind === 'file' ? item.getAsFile() : null;
          if (file) files.push(file);
        }
      }
      const photoFiles = files.filter((file) => file.type.startsWith('image/'));
      if (!photoFiles.length) return;

      event.preventDefault();
      addPhotoFiles(photoFiles);
    }

    document.addEventListener('paste', handlePhotoPaste);
    return () => document.removeEventListener('paste', handlePhotoPaste);
  }, [addPhotoFiles, isSuccess]);

  // Auto-fill address and attempt district match from reverse geocoding
  const handleLocationDetails = (details: LocationDetails) => {
    setAddress(details.address);

    if (details.district) {
      const match = districts.find(
        (d) =>
          d.name.toLowerCase().includes(details.district!.toLowerCase()) ||
          details.district!.toLowerCase().includes(d.name.toLowerCase())
      );
      if (match) {
        setSelectedDistrictId(match.id);
      }
    }
  };

  // ── Image Handlers ────────────────────────────────────────────────────────
  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { files } = e.currentTarget;
    if (files) addPhotoFiles(files);
    e.currentTarget.value = '';
  };

  const handlePhotoDragOver = (event: DragEvent<HTMLButtonElement>) => {
    if (submissionLocked.current || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setIsDraggingPhoto(true);
  };

  const handlePhotoDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setIsDraggingPhoto(false);
    addPhotoFiles(event.dataTransfer.files);
  };

  const handleAddImageUrl = () => {
    const url = pastedImageUrl.trim();
    if (!url) return;

    if (!isHttpUrl(url)) {
      setPhotoError('Enter a valid photo link.');
      return;
    }

    setImages((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substring(2, 9),
        previewUrl: url,
        sourceType: 'url',
      },
    ]);
    setPastedImageUrl('');
    setPhotoError(undefined);
  };

  const handleRemoveImage = (id: string) => {
    if (uploadPreviewUrls.current.delete(id)) URL.revokeObjectURL(id);
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleSetCoverImage = (index: number) => {
    if (index === 0) return;
    setImages((prev) => {
      const copy = [...prev];
      const [selected] = copy.splice(index, 1);
      return [selected, ...copy];
    });
  };

  // ── Video & Social Link Handlers ──────────────────────────────────────────
  const detectedInputPlatform = detectPlatform(socialLinkInput);

  const handleAddSocialLink = () => {
    const url = socialLinkInput.trim();
    if (!url) return;

    if (!isHttpUrl(url)) {
      setLinkError('Enter a valid video or post link.');
      return;
    }

    const platform = detectPlatform(url);
    const newItem: MediaSourceItem = {
      id: Math.random().toString(36).substring(2, 9),
      url,
      platform,
      title: socialTitleInput.trim() || undefined,
      author: socialAuthorInput.trim() || undefined,
    };

    setMediaSources((prev) => [...prev, newItem]);
    setSocialLinkInput('');
    setLinkError(undefined);
    setSocialTitleInput('');
    setSocialAuthorInput('');
  };

  const handleAddVideoFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { files } = e.currentTarget;
    if (submissionLocked.current || !files?.length) return;

    const newVideos: MediaSourceItem[] = Array.from(files).map((file) => {
      const url = URL.createObjectURL(file);
      uploadPreviewUrls.current.add(url);
      return { id: url, url, platform: 'video', title: file.name.replace(/\.[^/.]+$/, ''), file };
    });

    setMediaSources((prev) => [...prev, ...newVideos]);
    e.currentTarget.value = '';
  };

  const handleRemoveMediaSource = (id: string) => {
    if (uploadPreviewUrls.current.delete(id)) URL.revokeObjectURL(id);
    setMediaSources((prev) => prev.filter((s) => s.id !== id));
  };

  // ── Form Submit Handler ───────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submissionLocked.current) return;
    setErrorMessage(null);
    if (!images.length) {
      setPhotoError('Add at least one place photo.');
      photoUploadButton.current?.focus();
      return;
    }
    submissionLocked.current = true;
    edit?.onSavingChange(true);

    const formData = new FormData(e.currentTarget);
    if (coords) {
      formData.set('latitude', String(coords.lat));
      formData.set('longitude', String(coords.lng));
    }
    formData.set('address', address);
    setSubmitStage(images.some((image) => image.file) ? 'preparing' : 'sending');

    try {
      const videoBytes = mediaSources.reduce((total, source) => total + (source.file?.size ?? 0), 0);
      const photos = await preparePlacePhotos(images.map((image) => (
        image.savedId ? `saved-photo:${image.savedId}` : image.file ?? image.previewUrl
      )), videoBytes);
      for (const photo of photos) formData.append('photos', photo);

      const linkSources: Array<{ url: string; platform: SocialPlatform; title?: string; author?: string }> = [];
      for (const source of mediaSources) {
        if (source.savedIndex !== undefined) {
          formData.append('saved_media', String(source.savedIndex));
        } else if (source.file) {
          formData.append('video_files', source.file);
        } else {
          linkSources.push({
            url: source.url,
            platform: source.platform,
            title: source.title,
            author: source.author,
          });
        }
      }
      formData.set('media_sources_json', JSON.stringify(linkSources));

      setSubmitStage('sending');
      if (edit) {
        formData.set('placeId', edit.place.id);
        formData.set('revision', edit.place.revision);
        formData.set('map_url', address);
        const result = await updatePlaceAction(formData);
        if (result.success) edit.onSaved(result.place, result.message);
        else setErrorMessage(result.error);
        return;
      }
      const res = await submitPlace(formData);
      if (res.error) {
        setErrorMessage(res.error);
      } else if (res.success) {
        setSubmittedPlace(res.submittedPlace ?? null);
        setSubmittedMedia(res.submittedMedia ?? []);
        setUploadWarning(res.warning ?? null);
        for (const url of uploadPreviewUrls.current) URL.revokeObjectURL(url);
        uploadPreviewUrls.current.clear();
        setImages([]);
        setMediaSources([]);
        setSubmitStage('saved');
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 240));
        }
        setIsSuccess(true);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The submission could not be sent. Please try again.');
    } finally {
      submissionLocked.current = false;
      edit?.onSavingChange(false);
      setSubmitStage('idle');
    }
  };

  if (isSuccess) {
    return (
      <div className="space-y-8">
        <section aria-labelledby="submission-thanks" className="submission-receipt rounded-3xl border border-primary/25 bg-linear-to-br from-primary/12 via-card to-card px-5 py-8 text-center sm:px-10 sm:py-12">
          <div className="mx-auto mb-5 grid size-16 place-items-center rounded-2xl bg-primary/14 text-primary-ink ring-1 ring-primary/25">
            <CheckCircle2 aria-hidden="true" className="size-9" />
          </div>
          <h2 id="submission-thanks" ref={resultRef} tabIndex={-1} className="scroll-mt-24 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Thanks for sharing a place!
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
            {submittedPlace ? <><strong className="font-semibold text-foreground">{submittedPlace.name}</strong> is now in the homepage feed and Explore.</> : 'Your place is now in the homepage feed and Explore.'}
            {' '}Travelers can see the details while our team checks them.
          </p>
          <div className="mt-4"><VerificationBadge pending /></div>
          {uploadWarning && <p role="status" className="mt-3 text-sm font-medium text-primary-ink">{uploadWarning}</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {submittedPlace && (
              <>
                <Link href={`/places/${encodeURIComponent(submittedPlace.slug)}`} className={buttonVariants({ className: 'min-h-11 gap-2 px-4 font-semibold' })}>
                  View your place <ArrowUpRight aria-hidden="true" />
                </Link>
                <PlaceEditTrigger
                  place={submittedPlace}
                  categories={categories}
                  districts={districts}
                  onSaved={(place) => setSubmittedPlace((current) => current && { ...current, ...place })}
                />
              </>
            )}
            <Link href="/profile" className={buttonVariants({ variant: 'outline', className: 'min-h-11 px-4' })}>
              Track in My places
            </Link>
            <Button
              type="button"
              onClick={() => {
                setCoords(undefined);
                setAddress('');
                setSelectedDistrictId('');
                setPastedImageUrl('');
                setSocialLinkInput('');
                setSocialTitleInput('');
                setSocialAuthorInput('');
                setIsSuccess(false);
                setSubmittedPlace(null);
                setSubmittedMedia([]);
              }}
              variant="ghost"
              className="min-h-11"
            >
              Share another place
            </Button>
          </div>
        </section>

        {submittedPlace && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Place preview</h3>
            <div className="max-w-md mx-auto">
              <PlaceCard place={submittedPlace} defaultExpanded />
            </div>
          </div>
        )}
        {submittedMedia.length > 0 && (
          <div className="mx-auto w-full max-w-2xl">
            <PlaceSocialMediaSources sources={submittedMedia} placeName={submittedPlace?.name ?? 'Submitted place'} />
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} data-submitting={isSubmitting} className="space-y-8 data-[submitting=true]:cursor-progress">
      {!edit && <section inert={isSubmitting} aria-labelledby="submission-options-heading" className="space-y-3">
        <h2 id="submission-options-heading" className="text-lg font-bold">How would you like to start?</h2>
        <SubmissionOptions formHref="#place-details" />
      </section>}

      {errorMessage && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          <AlertCircle aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span className="min-w-0 wrap-anywhere">{errorMessage}</span>
        </div>
      )}

      {/* ── Section 1: Location Identity ─────────────────────────────────── */}
      <div inert={isSubmitting} className="rounded-xl border bg-card p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="place-details" tabIndex={-1} className="text-lg font-bold text-foreground">Place details</h2>
          <p className="text-xs text-muted-foreground">Fields marked with an asterisk are required.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="name">Place Name <RequiredMark /></Label>
            <Input
              id="name"
              name="name"
              defaultValue={initial?.name}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="category_id">Category {(!edit || initial?.category_id) && <RequiredMark />}</Label>
            <select
              id="category_id"
              name="category_id"
              defaultValue={initial?.category_id ?? ''}
              required={!edit || Boolean(initial?.category_id)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select category</option>
              {initial?.category_id && !categories.some(({ id }) => id === initial.category_id) && (
                <option value={initial.category_id}>Saved category</option>
              )}
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="why_special">What makes this place special? {(!edit || initial?.why_special) && <RequiredMark />}</Label>
          <Input
            id="why_special"
            name="why_special"
              defaultValue={initial?.why_special ?? ''}
              required={!edit || Boolean(initial?.why_special)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Description & How to get there <RequiredMark /></Label>
          <textarea
            id="description"
            name="description"
            defaultValue={initial?.description ?? ''}
            required
            rows={4}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      {/* ── Section 2: Interactive Location Picker ──────────────────────────── */}
      <div inert={isSubmitting}>
        <LocationPickerMap
          mapboxToken={mapboxToken}
          value={coords}
          geocodeInitialValue={!edit}
          onChange={(pin) => {
            setCoords(pin);
            if (!pin) setAddress('');
          }}
          onLocationDetails={handleLocationDetails}
        />
      </div>

      {/* Detected Address & District Selection Card */}
      <div inert={isSubmitting} className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="address">Detected Address / Landmark</Label>
            <Input
              id="address"
              name="address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Auto-detected from map or enter manually"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="district_id">District {(!edit || initial?.district_id) && <RequiredMark />}</Label>
            <select
              id="district_id"
              name="district_id"
              value={selectedDistrictId}
              onChange={(e) => setSelectedDistrictId(e.target.value)}
              required={!edit || Boolean(initial?.district_id)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select District</option>
              {initial?.district_id && !districts.some(({ id }) => id === initial.district_id) && (
                <option value={initial.district_id}>Saved district</option>
              )}
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ── Section 3: Visual Documentation & Media Sources ─────────────── */}
      <div inert={isSubmitting} className="rounded-xl border bg-card p-4 sm:p-6 space-y-6">
        {/* ── Subsection A: Photos (Upload & URL) ───────────────────────────── */}
        <div className="space-y-4 rounded-xl border border-border/70 bg-background/50 p-4">
          <div>
            <h3 className="text-lg font-bold text-foreground">Photos <RequiredMark /></h3>
            <p id="place-photo-hint" className="mt-1 text-sm text-muted-foreground">Add at least one photo.</p>
          </div>
          {photoError && <p id="place-photo-error" role="alert" className="text-sm text-destructive">{photoError}</p>}

          {/* Action Row: File Upload Dropzone + URL Input */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* File Upload Button / Area */}
            <button
              ref={photoUploadButton}
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={handlePhotoDragOver}
              onDragLeave={() => setIsDraggingPhoto(false)}
              onDrop={handlePhotoDrop}
              data-dragging-photo={isDraggingPhoto}
              aria-labelledby="place-photo-upload-label"
              aria-describedby={photoError ? 'place-photo-methods place-photo-error' : 'place-photo-methods place-photo-hint'}
              className="flex scroll-mt-28 flex-col items-center justify-center rounded-xl border-2 border-dashed border-border/80 p-4 text-center transition-colors hover:border-primary/50 hover:bg-primary/5 data-[dragging-photo=true]:border-primary data-[dragging-photo=true]:bg-primary/10"
            >
              <UploadCloud aria-hidden="true" className="pointer-events-none mb-1 size-6 text-primary-ink" />
              <span id="place-photo-upload-label" className="pointer-events-none text-sm font-semibold text-foreground">Upload photos</span>
              <span id="place-photo-methods" className="pointer-events-none mt-1 text-xs text-muted-foreground">
                Drop JPG, PNG or WebP files here, or paste with Ctrl+V / ⌘V.
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={photoTypes.join(',')}
              onChange={handleAddFiles}
              hidden
            />

            {/* Paste Image URL Input */}
            <div className="flex flex-col justify-center border border-border/80 rounded-xl p-4 bg-card/60 space-y-2">
              <Label htmlFor="place-photo-link" className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                <Link2 className="h-3 w-3" />
                <span>Or paste an image web link</span>
              </Label>
              <div className="flex gap-2">
                <Input
                  id="place-photo-link"
                  value={pastedImageUrl}
                  onChange={(e) => setPastedImageUrl(e.target.value)}
                  className="text-xs h-9"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImageUrl();
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleAddImageUrl}
                  className="shrink-0 h-9 px-3 gap-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </Button>
              </div>
            </div>
          </div>

          {/* Photos Preview Grid */}
          {images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2">
              {images.map((item, index) => (
                <div
                  key={item.id}
                  className={`group relative aspect-square rounded-xl overflow-hidden border bg-black/10 transition-all ${
                    index === 0 ? 'border-primary ring-2 ring-primary/30' : 'border-border'
                  }`}
                >
                  <Image
                    src={item.previewUrl}
                    loading="lazy"
                    decoding="async"
                    alt={`Preview ${index + 1}`}
                    fill
                    unoptimized
                    className="object-cover"
                  />

                  {/* Cover Badge */}
                  {index === 0 && (
                    <div className="absolute top-1.5 left-1.5 z-10 flex items-center gap-1 bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded-full shadow-md">
                      <Star className="h-2.5 w-2.5 fill-current" />
                      <span>Cover</span>
                    </div>
                  )}

                  {/* Source indicator */}
                  <div className="absolute bottom-1.5 left-1.5 z-10 bg-black/70 backdrop-blur-xs text-white text-[9px] font-medium px-1.5 py-0.5 rounded">
                    {item.savedId ? 'Saved' : item.sourceType === 'upload' ? 'Upload' : 'URL'}
                  </div>

                  {/* Actions overlay */}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity flex items-center justify-center gap-1.5 z-20">
                    {index !== 0 && (
                      <button
                        type="button"
                        onClick={() => handleSetCoverImage(index)}
                        title="Set as Cover Photo"
                        className="p-1.5 rounded-lg bg-background/90 text-foreground hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(item.id)}
                      title="Remove Photo"
                      className="p-1.5 rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Subsection B: Videos & Social Media Post Redirecters ──────────── */}
        <div className="space-y-4 rounded-xl border border-border/70 bg-background/50 p-4">
          <h3 className="flex items-center gap-1.5 text-lg font-bold text-foreground">
            <Film aria-hidden="true" className="h-4 w-4 text-primary" />
            Videos and links <span className="text-xs font-medium text-muted-foreground">(optional)</span>
          </h3>

          {/* Social Link Input Box */}
          <div className="rounded-xl border border-border/80 bg-card/60 p-4 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="social_url" className="text-xs font-semibold text-foreground">
                  Video or post link
                </Label>
                {socialLinkInput && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                    <SocialPlatformIcon platform={detectedInputPlatform} />
                    <span>{getPlatformLabel(detectedInputPlatform)}</span>
                  </span>
                )}
              </div>
              <Input
                id="social_url"
                value={socialLinkInput}
                onChange={(e) => {
                  setSocialLinkInput(e.target.value);
                  setLinkError(undefined);
                }}
                aria-invalid={Boolean(linkError)}
                aria-describedby={linkError ? 'place-video-link-error' : undefined}
                className="text-xs h-9"
              />
              {linkError && <p id="place-video-link-error" role="alert" className="text-sm text-destructive">{linkError}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="social_title" className="text-[11px] text-muted-foreground">
                  Title or Caption (Optional)
                </Label>
                <Input
                  id="social_title"
                  value={socialTitleInput}
                  onChange={(e) => setSocialTitleInput(e.target.value)}
                  className="text-xs h-8"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="social_author" className="text-[11px] text-muted-foreground">
                  Creator Credit / Handle (Optional)
                </Label>
                <Input
                  id="social_author"
                  value={socialAuthorInput}
                  onChange={(e) => setSocialAuthorInput(e.target.value)}
                  className="text-xs h-8"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {/* Optional Video Upload trigger */}
              <div className="flex items-center gap-2">
                <input
                  ref={videoFileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleAddVideoFiles}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => videoFileInputRef.current?.click()}
                  className="h-8 text-xs gap-1.5"
                >
                  <Video className="h-3.5 w-3.5 text-primary" />
                  <span>Upload video</span>
                </Button>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleAddSocialLink}
                disabled={!socialLinkInput.trim()}
                className="h-8 text-xs gap-1.5 px-4"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add link</span>
              </Button>
            </div>
          </div>

          {/* Media Sources Attached List */}
          {mediaSources.length > 0 && (
            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-semibold text-muted-foreground">
                Attached media ({mediaSources.length})
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {mediaSources.map((item) => (
                  <div
                    key={item.id}
                    className="self-start overflow-hidden rounded-xl border border-border/80 bg-card"
                  >
                    {item.platform === 'video' && <PlaceVideo src={item.url} title={item.title || 'Video preview'} />}
                    <div className="flex items-center justify-between gap-3 p-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                          <SocialPlatformIcon platform={item.platform} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {item.title || getPlatformLabel(item.platform)}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {item.file ? `${(item.file.size / 1_000_000).toFixed(2)} MB` : item.platform !== 'video' && (
                              <>{item.author ? `by ${item.author} · ` : ''}{item.url}</>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {!item.file && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Open original link"
                            className="grid size-11 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            <ExternalLink aria-hidden="true" className="size-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveMediaSource(item.id)}
                          aria-label={item.platform === 'video' ? 'Remove video' : 'Remove link'}
                          className="grid size-11 place-items-center rounded-lg text-destructive transition-colors hover:bg-destructive/10"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Section 4: Travel Tips & Costs ─────────────────────────── */}
      <div inert={isSubmitting} className="rounded-xl border bg-card p-4 sm:p-6 space-y-4">
          <h3 className="text-lg font-bold text-foreground">Travel tips and costs</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="budget">Estimated Cost</Label>
            <Input id="budget" name="budget" defaultValue={initial?.budget ?? ''} />
          </div>

          <VisitSeasonField initialSeason={initial?.best_season} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="travel_tips">Tips for Visitors</Label>
          <textarea
            id="travel_tips"
            name="travel_tips"
            defaultValue={initial?.travel_tips ?? ''}
            rows={2}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <HiddenScoreField initialScore={initial?.hidden_score} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-lg text-sm text-muted-foreground">{edit
          ? initial?.status === 'APPROVED'
            ? 'Saving changes sends this verified place back for review.'
            : 'Your edits will be included in the next review.'
          : 'Your place details, photos, and directions are public as soon as you submit. The place is marked Pending verification while we review it.'}</p>
        {edit && <Button type="button" variant="outline" disabled={isSubmitting} onClick={edit.onCancel}>Cancel</Button>}
        <div data-stage={submitStage} className="place-submit-action w-full sm:w-auto">
          <Button type="submit" size="lg" disabled={isSubmitting} className="relative min-h-12 w-full min-w-44 gap-2 overflow-hidden px-6 shadow-sm disabled:opacity-100">
            <span aria-hidden="true" className="place-submit-fill" />
            <span className="relative inline-flex items-center justify-center gap-2">
              {submitStage === 'saved' ? <CheckCircle2 aria-hidden="true" /> : <Send aria-hidden="true" />}
              {edit ? submitStage === 'idle' ? 'Save changes' : 'Saving changes…' : submissionLabels[submitStage]}
            </span>
          </Button>
        </div>
        <span role="status" className="sr-only">{isSubmitting ? edit ? 'Saving changes…' : submissionLabels[submitStage] : ''}</span>
      </div>
    </form>
  );
}
