create function public.edit_place_submission(
  p_place_id uuid,
  p_owner uuid,
  p_updated_at timestamptz,
  p_status text,
  p_photo_ids uuid[],
  p_fields jsonb,
  p_photos jsonb
)
returns setof public.places
language plpgsql
security invoker
set search_path = ''
as $$
declare
  edited public.places;
  fields public.places;
  photo jsonb;
  photo_id uuid;
  position integer := 0;
begin
  select * into edited from public.places
  where id = p_place_id and submitted_by = p_owner and deleted_at is null
  for update;
  if not found or edited.updated_at is distinct from p_updated_at or edited.status::text is distinct from p_status then
    return;
  end if;

  perform id from public.place_images where place_id = p_place_id order by id for update;
  if p_photo_ids is distinct from array(
    select id from public.place_images where place_id = p_place_id order by sort_order nulls last, id
  ) then
    return;
  end if;

  if p_photos is null or jsonb_array_length(p_photos) not between 1 and 12 or exists (
    select 1 from jsonb_array_elements(p_photos) item
    where coalesce(item->>'image_url', '') !~* '^https?://[^[:space:]]+$'
  ) or exists (
    select 1 from jsonb_array_elements(p_photos) item
    where item->>'id' is not null
    group by item->>'id' having count(*) > 1
  ) then
    raise exception using errcode = '22023', message = 'Use between 1 and 12 valid photos.';
  end if;

  fields := jsonb_populate_record(null::public.places, p_fields);
  update public.places set
    name = fields.name, description = fields.description,
    category_id = fields.category_id, district_id = fields.district_id,
    why_special = coalesce(fields.why_special, edited.why_special),
    best_season = fields.best_season, budget = fields.budget, travel_tips = fields.travel_tips,
    map_url = fields.map_url, location = fields.location, hidden_score = fields.hidden_score,
    video_url = fields.video_url, status = 'PENDING', updated_at = clock_timestamp()
  where id = p_place_id returning * into edited;

  delete from public.place_images where place_id = p_place_id and id not in (
    select (item->>'id')::uuid from jsonb_array_elements(p_photos) item where item->>'id' is not null
  );
  for photo in select value from jsonb_array_elements(p_photos) loop
    position := position + 1;
    photo_id := (photo->>'id')::uuid;
    if photo_id is null then
      insert into public.place_images (place_id, image_url, sort_order)
      values (p_place_id, photo->>'image_url', position);
    else
      update public.place_images set sort_order = position
      where id = photo_id and place_id = p_place_id and image_url = photo->>'image_url';
      if not found then raise exception 'A saved photo has changed.'; end if;
    end if;
  end loop;
  return next edited;
end;
$$;

revoke execute on function public.edit_place_submission(uuid, uuid, timestamptz, text, uuid[], jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.edit_place_submission(uuid, uuid, timestamptz, text, uuid[], jsonb, jsonb) to service_role;
