alter table public.profiles add column profile_setup_completed_at timestamptz;

update public.profiles as profile
set profile_setup_completed_at = coalesce(account.email_confirmed_at, account.last_sign_in_at)
from auth.users as account
where profile.id = account.id
  and (account.email_confirmed_at is not null or account.last_sign_in_at is not null);

create function public.create_place_submission(p_place jsonb, p_photos text[])
returns setof public.places
language plpgsql
security invoker
set search_path = ''
as $$
declare
  submitted public.places;
begin
  if coalesce(cardinality(p_photos), 0) not between 1 and 12 or exists (
    select 1 from unnest(p_photos) as photo(url)
    where url is null or url !~* '^https?://[^[:space:]]+$'
  ) then
    raise exception using errcode = '22023', message = 'Use between 1 and 12 valid photo URLs.';
  end if;

  insert into public.places (
    id, name, slug, description, why_special, category_id, district_id, submitted_by,
    location, map_url, video_url, budget, best_season, travel_tips, hidden_score, status, show_pending_details
  )
  select
    id, name, slug, description, why_special, category_id, district_id, submitted_by,
    location, map_url, video_url, budget, best_season, travel_tips, hidden_score, 'PENDING', true
  from jsonb_populate_record(null::public.places, p_place)
  returning * into submitted;

  insert into public.place_images (place_id, image_url, sort_order)
  select submitted.id, photo.url, photo.position::integer
  from unnest(p_photos) with ordinality as photo(url, position);

  return next submitted;
end;
$$;

revoke execute on function public.create_place_submission(jsonb, text[]) from public, anon, authenticated;
grant execute on function public.create_place_submission(jsonb, text[]) to service_role;
