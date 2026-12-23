begin;

set local lock_timeout = '3s';
set local statement_timeout = '30s';
set local search_path = public, extensions, pg_catalog;

create extension if not exists pg_trgm with schema extensions;

-- Catalog feeds filter by publication status, then take the first page in rank order.
create index places_approved_recent_idx on public.places (created_at desc, id desc) where status = 'APPROVED';
create index places_approved_rating_idx on public.places (average_rating desc, id desc) where status = 'APPROVED';
create index places_approved_hidden_idx on public.places (hidden_score desc, id desc) where status = 'APPROVED';
create index places_approved_search_idx on public.places
  using gin (name gin_trgm_ops, description gin_trgm_ops) where status = 'APPROVED';

-- Support reverse foreign-key lookups and user-owned collections.
create index places_submitter_recent_idx on public.places (submitted_by, created_at desc);
create index reviews_author_idx on public.reviews (user_id);
create index saved_places_destination_idx on public.saved_places (place_id);
create index place_tags_tag_idx on public.place_tags (tag_id);

-- The original admin_attempts_window already covers the same cleanup predicate.
drop index hgn_private.admin_attempts_window_start_idx;

-- Return the union of three bounded index scans. A composite return type lets
-- PostgREST embed the destination relationships in the same request.
create function public.home_place_candidates()
returns setof public.places language sql stable security invoker set search_path = '' as $$
  select place.* from public.places place
  join (
    (select id from public.places where status = 'APPROVED' order by created_at desc, id desc limit 24)
    union
    (select id from public.places where status = 'APPROVED' order by average_rating desc, id desc limit 6)
    union
    (select id from public.places where status = 'APPROVED' order by hidden_score desc, id desc limit 6)
  ) as candidates on candidates.id = place.id;
$$;

revoke execute on function public.home_place_candidates() from public;
grant execute on function public.home_place_candidates() to anon, authenticated;

-- Pass IDs in a POST body so even a large review history uses a single lookup.
create function public.place_contributor_contacts(p_ids uuid[])
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, jsonb_build_object(
    'username', p.username,
    'full_name', p.full_name,
    'instagram_username', p.instagram_username,
    'facebook_url', p.facebook_url,
    'whatsapp_number', p.whatsapp_number
  )), '{}'::jsonb)
  from public.profiles p
  where (select public.ops_active_session()) and p.id = any(p_ids)
    and (p.instagram_username is not null or p.facebook_url is not null or p.whatsapp_number is not null);
$$;

revoke execute on function public.place_contributor_contacts(uuid[]) from public, anon;
grant execute on function public.place_contributor_contacts(uuid[]) to authenticated;

-- Use the member identity verified by the server action, and accept retries of
-- the same desired state without toggling it back.
create function public.set_place_bookmark(p_place uuid, p_user uuid, p_saved boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_saved then
    perform 1 from public.places where id = p_place and status = 'APPROVED' for share;
    if not found then return null; end if;

    insert into public.saved_places (place_id, user_id) values (p_place, p_user)
      on conflict (user_id, place_id) do nothing;
  else
    delete from public.saved_places where place_id = p_place and user_id = p_user;
  end if;

  return p_saved;
end;
$$;

revoke execute on function public.set_place_bookmark(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_place_bookmark(uuid, uuid, boolean) to service_role;

commit;
