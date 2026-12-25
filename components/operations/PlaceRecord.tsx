import Link from 'next/link'
import { ArrowRight, Camera, MapPin, Plus, Video } from 'lucide-react'
import { AdminPhoto, type AdminGalleryPhoto } from './AdminPhoto'
import { OperationForm } from './OperationForm'
import { RecordEditor } from './RecordEditor'
import { AdminPreviewLink } from './RecordLinks'
import { statuses } from '@/lib/operations/catalog'
import { recordHref, recordValue, reviewRevision, type AdminOptions, type AdminRecord } from '@/lib/operations/records'
import { buildGoogleMapsDirectionsUrl, isHttpUrl, parsePostgisPoint } from '@/lib/utils/geo'
import { parseMediaSources } from '@/lib/utils/media'
import { placeMediaUrl } from '@/lib/utils/place-media'

export type PlaceAdminRecord = AdminRecord & {
  name: string; slug: string; status: string; show_pending_details: boolean; video_url?: string; deleted_at: string | null;
  categories?: { name: string }; districts?: { name: string; provinces?: { name: string } };
  publisher?: { id: string; full_name?: string; username?: string };
  place_images?: AdminGalleryPhoto[]; place_tags?: { tag_id: string; tags?: { name: string } }[];
}

export function PlaceRecord({ place, options }: { place: PlaceAdminRecord; options: AdminOptions }) {
  if (place.deleted_at) return <>
    <header className="ops-heading ops-record-heading">
      <div><h1>{place.name}</h1><p>Moved to the Deleted bin on {recordValue(place.deleted_at)}.</p></div>
    </header>
    <section className="ops-panel ops-record-section" aria-labelledby="place-restore">
      <h2 id="place-restore">Restore place</h2>
      <p>Restoring this place returns it to its previous publication status.</p>
      <OperationForm section="deleted-places" operation="restore-place" id={place.id} label="Restore place">
        <input type="hidden" name="deleted_at" value={place.deleted_at} />
      </OperationForm>
    </section>
  </>

  const photos = [...(place.place_images ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id.localeCompare(b.id))
  const videos = parseMediaSources(place.video_url)
  const coords = parsePostgisPoint(place.location)
  const location = [place.districts?.name, place.districts?.provinces?.name].filter(Boolean).join(', ')
  const isPublic = place.status === 'APPROVED' || (place.status === 'PENDING' && place.show_pending_details)
  const staffTags = place.place_tags ?? []
  const attached = new Set(staffTags.map(({ tag_id }) => tag_id))
  const availableTags = options.tag_id?.filter(({ id }) => !attached.has(id)) ?? []

  return <>
    <header className="ops-heading ops-record-heading">
      <div>
        <h1>{place.name}</h1>
        <p>{[location, place.categories?.name].filter(Boolean).join(' · ') || 'No district or category set'}</p>
      </div>
      <div className="ops-record-actions">
        <span className={`ops-status ${place.status.toLowerCase()}`}>{place.status === 'PENDING' ? 'Pending verification' : place.status}</span>
        {isPublic && <AdminPreviewLink href={`/places/${encodeURIComponent(place.slug)}`} className="ops-button ops-secondary">View on website</AdminPreviewLink>}
      </div>
    </header>

    <section className="ops-panel ops-place-facts" aria-label="Place information">
      <dl className="ops-facts">
        <div><dt>Submitted by</dt><dd>{place.publisher ? <Link href={recordHref('profiles', place.publisher.id)} prefetch={false} className="ops-link">{place.publisher.full_name || place.publisher.username || 'Open profile'}</Link> : '—'}</dd></div>
        <div><dt>Last updated</dt><dd>{recordValue(place.updated_at)}</dd></div>
        <div><dt>Submitted</dt><dd>{recordValue(place.created_at)}</dd></div>
        <div><dt>Public visibility</dt><dd>{isPublic ? 'Visible on website' : 'Hidden from visitors'}</dd></div>
        <div><dt>Rating</dt><dd>{recordValue(place.average_rating)} · {recordValue(place.review_count)} reviews</dd></div>
        <div><dt>Coordinates</dt><dd>{coords ? <AdminPreviewLink href={buildGoogleMapsDirectionsUrl(coords.lat, coords.lng)}>{coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}</AdminPreviewLink> : 'No map pin'}</dd></div>
        <div><dt>Place ID</dt><dd className="ops-record-id">{place.id}</dd></div>
        <div><dt>Address or map link</dt><dd>{typeof place.map_url === 'string' && isHttpUrl(place.map_url) ? <AdminPreviewLink href={place.map_url}><MapPin size={15} aria-hidden="true" />Open map link</AdminPreviewLink> : recordValue(place.map_url)}</dd></div>
      </dl>
      <div className="ops-record-actions">
        <Link className="ops-button ops-secondary" href={`/admin/reviews?place=${place.id}`} prefetch={false}>Review ratings and reviews <ArrowRight size={14} aria-hidden="true" /></Link>
        <Link className="ops-button ops-secondary" href={`/admin/comments?place=${place.id}`} prefetch={false}>Moderate comments <ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
    </section>

    <section className="ops-panel ops-record-section" aria-labelledby="place-photos">
      <div className="ops-panel-heading">
        <h2 id="place-photos"><Camera size={21} aria-hidden="true" /> Photos ({photos.length})</h2>
        <Link href={recordHref('media', 'new', { place: place.id })} className="ops-button ops-secondary"><Plus size={16} aria-hidden="true" /> Link a photo</Link>
      </div>
      {photos.length > 0 ? <ul className="ops-gallery">
        {photos.map((photo, index) => {
          const href = placeMediaUrl(place.id, photo.image_url)
          return <li key={photo.id} className="ops-photo-card">
            <Link href={recordHref('media', photo.id)} prefetch={false} className="ops-gallery-photo" aria-label={`Edit photo ${index + 1}`}>
              <AdminPhoto placeId={place.id} photos={[photo]} name={place.name} sizes="(max-width: 670px) 90vw, (max-width: 1070px) 45vw, 320px" />
              {index === 0 && <span className="ops-photo-cover">Cover</span>}
            </Link>
            <div className="ops-photo-card-body">
              <div className="ops-photo-details"><strong>Photo {index + 1}</strong><span>Order {photo.sort_order ?? 0}</span></div>
              <div className="ops-record-actions">
                <Link className="ops-link" href={recordHref('media', photo.id)} prefetch={false}>Edit photo</Link>
                {(isHttpUrl(href) || /^\/(?![/\\])/.test(href)) && <AdminPreviewLink href={href}>Open original</AdminPreviewLink>}
              </div>
              <OperationForm section="places" operation="set-cover" id={place.id} label="Set as cover" className={`ops-form ops-cover-form${index === 0 ? ' current-cover' : ''}`}>
                <input type="hidden" name="photo_id" value={photo.id} />
              </OperationForm>
            </div>
          </li>
        })}
      </ul> : <p>No gallery photos yet.</p>}
      <div className="ops-row-forms">
        <OperationForm section="places" id={place.id} label="Upload photo" operation="upload-photo">
          <label>Gallery photo (JPEG, PNG or WebP, up to 3.5 MB)<input name="upload" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
        </OperationForm>
      </div>
    </section>

    <section className="ops-panel ops-record-section" aria-labelledby="place-videos">
      <div className="ops-panel-heading"><h2 id="place-videos"><Video size={21} aria-hidden="true" /> Video and sources</h2></div>
      {videos.length ? <ul className="ops-related-list">
        {videos.map((video, index) => <li key={`${video.url}-${index}`}>
          <AdminPreviewLink href={placeMediaUrl(place.id, video.url)}>{video.title || 'Open video source'}</AdminPreviewLink>
          {video.author && <span>{video.author}</span>}
        </li>)}
      </ul> : <p>No video or source links added.</p>}
      <div className="ops-row-forms">
        <OperationForm section="places" id={place.id} label="Save replacement link" operation="video">
          <label>Replacement video URL<input name="video_url" type="url" maxLength={2048} required /></label>
        </OperationForm>
        <OperationForm section="places" id={place.id} label="Upload replacement video" operation="upload-video">
          <label>Replacement video (MP4 or WebM, up to 3.5 MB)<input name="upload" type="file" accept="video/mp4,video/webm" required /></label>
        </OperationForm>
        {videos.length > 0 && <OperationForm section="places" id={place.id} label="Clear video sources" operation="video" confirm />}
      </div>
    </section>

    <section className="ops-panel ops-record-section" aria-labelledby="place-details">
      <h2 id="place-details">Destination details</h2>
      <RecordEditor section="places" row={place} options={options} />
    </section>

    <div className="ops-detail-split">
      <section className="ops-panel ops-record-section" aria-labelledby="place-publication">
        <h2 id="place-publication">Publication</h2>
        <OperationForm section="places" id={place.id} label="Update publication status" operation="moderate">
          <input type="hidden" name="revision" value={reviewRevision(place)} />
          <label>Publication status<select name="status" defaultValue={place.status}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        </OperationForm>
      </section>
      <section className="ops-panel ops-record-section" aria-labelledby="place-tags">
        <h2 id="place-tags">Tags</h2>
        {staffTags.length > 0 ? <ul className="ops-related-list">{staffTags.map(({ tag_id, tags }) => <li key={tag_id}><Link href={recordHref('tags', tag_id)} className="ops-link" prefetch={false}>{tags?.name ?? tag_id}</Link></li>)}</ul> : <p>No tags attached.</p>}
        {availableTags.length > 0 && <OperationForm section="places" id={place.id} label="Attach tag" operation="attach">
          <label>Available tags<select name="tag_id" required defaultValue=""><option value="" disabled>Choose a tag</option>{availableTags.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        </OperationForm>}
        {staffTags.length > 0 && <OperationForm section="places" id={place.id} label="Detach tag" operation="detach">
          <label>Attached tags<select name="tag_id" required defaultValue=""><option value="" disabled>Choose a tag</option>{staffTags.map(({ tag_id, tags }) => <option key={tag_id} value={tag_id}>{tags?.name ?? tag_id}</option>)}</select></label>
        </OperationForm>}
      </section>
    </div>
    <section className="ops-panel ops-record-section ops-risk-section" aria-labelledby="place-remove">
      <h2 id="place-remove">Remove place</h2>
      <p>Move this place out of the catalog. You can restore it from the Deleted bin at any time.</p>
      <OperationForm section="places" id={place.id} label="Move to Deleted bin" operation="delete" confirm returnToList />
    </section>
  </>
}
