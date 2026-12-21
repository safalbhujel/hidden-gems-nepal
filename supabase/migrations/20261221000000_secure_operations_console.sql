begin;

create schema if not exists hgn_private;
revoke all on schema hgn_private from public, anon;

create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  changed_at timestamptz not null default now()
);
create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  action text not null,
  resource text not null,
  target_ids uuid[] not null default '{}',
  changed_fields text[] not null default '{}',
  request_id bigint unique references public.admin_audit_logs(id),
  created_at timestamptz not null default now()
);
create index admin_audit_logs_time on public.admin_audit_logs (created_at desc, id desc);
create table hgn_private.admin_attempts (
  scope text not null,
  subject text not null,
  window_start timestamptz not null,
  attempts integer not null default 1,
  primary key (scope, subject)
);
create index admin_attempts_window on hgn_private.admin_attempts(window_start);
create table hgn_private.removed_place_comments (
  place_id uuid not null references public.places(id) on delete cascade,
  comment_id uuid not null,
  primary key (place_id, comment_id)
);
alter table hgn_private.admin_attempts enable row level security;
alter table hgn_private.removed_place_comments enable row level security;
alter table public.admin_users enable row level security;
alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_users, public.admin_audit_logs from public, anon, authenticated, service_role;
grant select on public.admin_audit_logs to authenticated;
create function hgn_private.reject_audit_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Staff audit records are append-only' using errcode = '42501';
end;
$$;
create trigger admin_audit_append_only
  before update or delete or truncate on public.admin_audit_logs
  for each statement execute function hgn_private.reject_audit_change();

-- Use the provider's live session and factor records to reject stale or revoked sessions.
create function public.ops_active_session() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    join auth.users u on u.id = s.user_id
    where u.id = (select auth.uid()) and s.id::text = (select auth.jwt()->>'session_id')
      and (s.not_after is null or s.not_after > now())
      and (u.banned_until is null or u.banned_until <= now())
  );
$$;
revoke all on function public.ops_active_session() from public, anon;
grant execute on function public.ops_active_session() to authenticated;

create function public.ops_admin_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.ops_active_session() and exists (
    select 1 from public.admin_users where user_id = (select auth.uid()) and active
  );
$$;

create function public.ops_admin_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()->>'aal') = 'aal2', false)
    and public.ops_admin_member()
    and exists (
      select 1 from auth.sessions s
      join auth.mfa_factors f on f.id = s.factor_id and f.user_id = s.user_id
      where s.user_id = (select auth.uid()) and s.id::text = (select auth.jwt()->>'session_id')
        and s.aal::text = 'aal2' and f.factor_type::text = 'totp' and f.status::text = 'verified'
    );
$$;
revoke all on function public.ops_admin_member(), public.ops_admin_access() from public, anon;
grant execute on function public.ops_admin_member(), public.ops_admin_access() to authenticated;
create policy admin_audit_read on public.admin_audit_logs for select to authenticated
  using ((select public.ops_admin_access()));

create function public.ops_remove_comment(p_place uuid, p_comment uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_place is null or p_comment is null then raise exception 'Select a place and comment' using errcode = '22023'; end if;
  insert into hgn_private.removed_place_comments(place_id, comment_id) values (p_place, p_comment) on conflict do nothing;
  if not found then return false; end if;
  insert into public.admin_audit_logs(actor_id, action, resource, target_ids)
    values (auth.uid(), 'delete', 'comments', array[p_comment, p_place]);
  return true;
end;
$$;
revoke all on function public.ops_remove_comment(uuid, uuid) from public, anon;
grant execute on function public.ops_remove_comment(uuid, uuid) to authenticated;

create function public.ops_removed_comment_ids(p_place uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(comment_id), '{}') from hgn_private.removed_place_comments where place_id = p_place;
$$;
create function public.ops_removed_comment_counts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(place_id, total), '{}')
  from (select place_id, count(*) as total from hgn_private.removed_place_comments group by place_id) counts;
$$;
revoke all on function public.ops_removed_comment_ids(uuid), public.ops_removed_comment_counts() from public, anon, authenticated;
grant execute on function public.ops_removed_comment_ids(uuid), public.ops_removed_comment_counts() to service_role;

-- Throttle across server instances, with an allowlist of limits controlled by the database.
create function public.ops_take_attempt(p_scope text, p_subject text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  v_limit integer;
  v_now timestamptz := statement_timestamp();
begin
  v_limit := case p_scope when 'login-account' then 8 when 'login-network' then 40
    when 'mfa' then 10 when 'enroll' then 4 else 0 end;
  if v_limit = 0 or p_subject is null or length(p_subject) not between 1 and 320 then return false; end if;
  delete from hgn_private.admin_attempts where window_start < v_now - interval '24 hours';
  insert into hgn_private.admin_attempts as a (scope, subject, window_start)
    values (p_scope, p_subject, v_now)
  on conflict (scope, subject) do update set
    attempts = case when a.window_start <= v_now - interval '15 minutes' then 1 else least(a.attempts + 1, 1000) end,
    window_start = case when a.window_start <= v_now - interval '15 minutes' then v_now else a.window_start end
  returning attempts into v_count;
  return v_count <= v_limit;
end;
$$;
revoke all on function public.ops_take_attempt(text, text) from public, anon, authenticated;
grant execute on function public.ops_take_attempt(text, text) to service_role;

-- Reset app-table policies as a unit. Old permissive policies otherwise combine with new policies.
do $$
declare t text; p record; columns text;
begin
  foreach t in array array['provinces','districts','categories','tags','profiles','places','place_images','place_tags','reviews','saved_places'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    select string_agg(quote_ident(column_name), ', ') into columns
      from information_schema.columns where table_schema = 'public' and table_name = t;
    execute format('revoke all (%s) on public.%I from public, anon, authenticated', columns, t);
    for p in select policyname from pg_catalog.pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

grant select on public.provinces, public.districts, public.categories, public.tags,
  public.places, public.place_images, public.place_tags, public.reviews to anon, authenticated;
grant select (id, username, full_name, avatar_url, created_at, updated_at) on public.profiles to anon, authenticated;
grant insert (id, username, full_name, avatar_url, bio, updated_at),
  update (id, username, full_name, avatar_url, bio, updated_at) on public.profiles to authenticated;
grant select on public.saved_places to authenticated;

create policy public_provinces on public.provinces for select to anon, authenticated using (true);
create policy public_districts on public.districts for select to anon, authenticated using (true);
create policy public_categories on public.categories for select to anon, authenticated using (is_active);
create policy public_tags on public.tags for select to anon, authenticated using (is_active);
create policy public_profiles on public.profiles for select to anon, authenticated using (true);
create policy public_places on public.places for select to anon, authenticated using (status = 'APPROVED');
create policy public_place_images on public.place_images for select to anon, authenticated using (
  exists (select 1 from public.places p where p.id = place_id and p.status = 'APPROVED')
);
create policy public_place_tags on public.place_tags for select to anon, authenticated using (
  exists (select 1 from public.places p where p.id = place_id and p.status = 'APPROVED')
);
create policy public_reviews on public.reviews for select to anon, authenticated using (
  exists (select 1 from public.places p where p.id = place_id and p.status = 'APPROVED')
);
create policy own_places on public.places for select to authenticated using (
  submitted_by = (select auth.uid()) and (select public.ops_active_session())
);
create policy own_place_images on public.place_images for select to authenticated using (
  (select public.ops_active_session()) and exists (
    select 1 from public.places p where p.id = place_id and p.submitted_by = (select auth.uid())
  )
);
create policy own_saved on public.saved_places for select to authenticated using (
  user_id = (select auth.uid()) and (select public.ops_active_session())
);
create policy own_reviews on public.reviews for select to authenticated using (
  user_id = (select auth.uid()) and (select public.ops_active_session())
);
create policy own_profile_insert on public.profiles for insert to authenticated with check (
  id = (select auth.uid()) and (select public.ops_active_session())
);
create policy own_profile_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select public.ops_active_session()))
  with check (id = (select auth.uid()) and (select public.ops_active_session()));

do $$
declare t text;
begin
  foreach t in array array['provinces','districts','categories','tags','places','place_images','place_tags','reviews','saved_places'] loop
    execute format('create policy operations_read on public.%I for select to authenticated using ((select public.ops_admin_access()))', t);
  end loop;
end $$;

-- Keep originals private even when a path has already been shared. Avatar images remain public.
insert into storage.buckets (id, name, public) values
  ('place-images','place-images',false), ('place-videos','place-videos',false), ('profile-avatars','profile-avatars',true)
on conflict (id) do update set public = excluded.public;
update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'],
  file_size_limit = least(coalesce(file_size_limit, 8388608), 8388608)
  where id = 'profile-avatars';
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_class
    where oid in ('storage.buckets'::regclass, 'storage.objects'::regclass) and not relrowsecurity
  ) then
    raise exception 'Enable RLS on the managed Supabase Storage tables before applying this migration';
  end if;
end $$;
create policy operations_protect_bucket_update on storage.buckets as restrictive for update to anon, authenticated
  using (id not in ('place-images', 'place-videos', 'profile-avatars'))
  with check (id not in ('place-images', 'place-videos', 'profile-avatars'));
create policy operations_protect_bucket_delete on storage.buckets as restrictive for delete to anon, authenticated
  using (id not in ('place-images', 'place-videos', 'profile-avatars'));
create policy operations_protect_bucket_insert on storage.buckets as restrictive for insert to anon, authenticated
  with check (id not in ('place-images', 'place-videos', 'profile-avatars'));
create policy operations_storage_scope_anon on storage.objects as restrictive for all to anon
  using (bucket_id not in ('place-images', 'place-videos', 'profile-avatars'))
  with check (bucket_id not in ('place-images', 'place-videos', 'profile-avatars'));
create policy operations_storage_scope on storage.objects as restrictive for all to authenticated
  using (bucket_id not in ('place-images', 'place-videos', 'profile-avatars')
    or (bucket_id = 'profile-avatars' and (select public.ops_active_session())
      and (storage.foldername(name))[1] = (select auth.uid())::text))
  with check (bucket_id not in ('place-images', 'place-videos', 'profile-avatars')
    or (bucket_id = 'profile-avatars' and (select public.ops_active_session())
      and (storage.foldername(name))[1] = (select auth.uid())::text));
create policy operations_own_avatars on storage.objects for all to authenticated
  using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create function public.ops_user_directory(p_search text, p_offset integer)
returns table (id uuid, email text, username text, full_name text, created_at timestamptz, banned_until timestamptz, admin boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if length(coalesce(p_search, '')) > 100 or coalesce(p_offset, -1) not between 0 and 100000 then
    raise exception 'Invalid directory filter' using errcode = '22023';
  end if;
  return query select u.id, u.email::text, p.username, p.full_name, u.created_at, u.banned_until, coalesce(a.active, false)
    from auth.users u left join public.profiles p on p.id = u.id left join public.admin_users a on a.user_id = u.id
    where coalesce(p_search, '') = '' or strpos(lower(coalesce(u.email, '')), lower(p_search)) > 0
      or strpos(lower(coalesce(p.username, '')), lower(p_search)) > 0
    order by u.created_at desc, u.id desc limit 26 offset p_offset;
end;
$$;
revoke all on function public.ops_user_directory(text, integer) from public, anon;
grant execute on function public.ops_user_directory(text, integer) to authenticated;

create function public.ops_profile_directory(p_search text, p_offset integer, p_id uuid default null)
returns table (id uuid, username text, full_name text, bio text, avatar_url text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if length(coalesce(p_search, '')) > 100 or coalesce(p_offset, -1) not between 0 and 100000 then
    raise exception 'Invalid profile filter' using errcode = '22023';
  end if;
  return query select p.id, p.username, p.full_name, p.bio, p.avatar_url, p.created_at
    from public.profiles p
    where (p_id is null or p.id = p_id)
      and (coalesce(p_search, '') = '' or strpos(lower(coalesce(p.username, '')), lower(p_search)) > 0)
    order by p.id limit 26 offset p_offset;
end;
$$;
revoke all on function public.ops_profile_directory(text, integer, uuid) from public, anon;
grant execute on function public.ops_profile_directory(text, integer, uuid) to authenticated;

-- Audit before calling external services. SQL mutations below append their audit in the write transaction.
create function public.ops_external_audit(p_event text, p_target uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_target is null or p_event is null or p_event not in ('suspend.requested', 'restore.requested', 'asset.delete.requested', 'asset.upload.requested') then
    raise exception 'Invalid audit event' using errcode = '22023';
  end if;
  -- Accounts with administrator membership are managed through the membership RPC first.
  if p_event in ('suspend.requested', 'restore.requested') and exists
    (select 1 from public.admin_users where user_id = p_target and active) then
    raise exception 'Change administrator membership first' using errcode = '22023';
  end if;
  insert into public.admin_audit_logs(actor_id, action, resource, target_ids)
  values (auth.uid(), p_event, case when p_event like 'asset.%' then 'storage' else 'users' end, array[p_target])
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.ops_external_audit(text, uuid) from public, anon;
grant execute on function public.ops_external_audit(text, uuid) to authenticated;

create function public.ops_finish_external(p_request bigint, p_success boolean) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit_logs(actor_id, action, resource, target_ids, request_id)
  select actor_id, regexp_replace(action, '[.]requested$', case when p_success then '.succeeded' else '.failed' end),
    resource, target_ids, id
  from public.admin_audit_logs where id = p_request and action like '%.requested'
  on conflict (request_id) do nothing;
$$;
revoke all on function public.ops_finish_external(bigint, boolean) from public, anon, authenticated;
grant execute on function public.ops_finish_external(bigint, boolean) to service_role;

create function hgn_private.managed_asset(p_bucket text, p_name text) returns boolean
language sql immutable set search_path = '' as $$
  select p_bucket in ('place-images', 'place-videos', 'profile-avatars') and
    p_name ~ '^[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}/[a-zA-Z0-9._/-]+$' and
    not exists (select 1 from unnest(string_to_array(p_name, '/')) as segment(name) where name in ('', '.', '..'));
$$;

create function hgn_private.asset_referenced(p_bucket text, p_name text) returns boolean
language sql stable set search_path = '' as $$
  select case p_bucket
    when 'place-images' then exists (
      select 1 from public.place_images where strpos(image_url, '/place-images/' || p_name) > 0
    )
    when 'place-videos' then exists (
      select 1 from public.places where strpos(video_url, '/place-videos/' || p_name) > 0
    )
    when 'profile-avatars' then exists (
      select 1 from public.profiles where strpos(avatar_url, '/profile-avatars/' || p_name) > 0
    )
    else true
  end;
$$;

create function public.ops_storage_directory(p_bucket text, p_search text, p_offset integer)
returns table(id uuid, name text, created_at timestamptz, referenced boolean, removable boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_bucket is null or p_bucket not in ('place-images', 'place-videos', 'profile-avatars')
    or length(coalesce(p_search, '')) > 100 or coalesce(p_offset, -1) not between 0 and 100000 then
    raise exception 'Invalid storage filter' using errcode = '22023';
  end if;
  return query select x.id, x.name, x.created_at, check_ref.referenced,
    (not check_ref.referenced and x.created_at < now() - interval '1 hour')
  from (
    select o.id, o.name, o.created_at from storage.objects o
    where o.bucket_id = p_bucket and hgn_private.managed_asset(o.bucket_id, o.name)
      and (coalesce(p_search, '') = '' or strpos(lower(o.name), lower(p_search)) > 0)
    order by o.created_at desc, o.id desc limit 26 offset p_offset
  ) x cross join lateral (select hgn_private.asset_referenced(p_bucket, x.name) as referenced) check_ref;
end;
$$;
revoke all on function public.ops_storage_directory(text, text, integer) from public, anon;
grant execute on function public.ops_storage_directory(text, text, integer) to authenticated;

create function public.ops_begin_asset_delete(p_id uuid)
returns table(bucket text, object_path text, audit_id bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_bucket text;
  v_name text;
begin
  if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  select o.bucket_id, o.name into v_bucket, v_name from storage.objects o
    where o.id = p_id and o.created_at < now() - interval '1 hour'
      and hgn_private.managed_asset(o.bucket_id, o.name);
  if not found or hgn_private.asset_referenced(v_bucket, v_name) then
    raise exception 'Only eligible unreferenced uploads can be removed' using errcode = '22023';
  end if;
  return query select v_bucket, v_name, public.ops_external_audit('asset.delete.requested', p_id);
end;
$$;
revoke all on function public.ops_begin_asset_delete(uuid) from public, anon;
grant execute on function public.ops_begin_asset_delete(uuid) to authenticated;

create function public.ops_mutate(p_resource text, p_action text, p_ids uuid[], p_fields jsonb default '{}') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_allowed text[];
  v_fields text[];
  v_columns text;
  v_values text;
  v_assign text;
  v_changed uuid[];
  v_actor uuid := auth.uid();
begin
  if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_action is null or p_resource is null or p_ids is null or cardinality(p_ids) > 50 or array_position(p_ids, null) is not null
    or jsonb_typeof(p_fields) is distinct from 'object' or length(p_fields::text) > 24000 then
    raise exception 'Invalid operation input' using errcode = '22023';
  end if;

  if p_resource = 'users' then
    if p_action not in ('grant', 'revoke') or cardinality(p_ids) <> 1 or p_ids[1] = v_actor then
      raise exception 'Cannot change this administrator membership' using errcode = '22023';
    end if;
    lock table public.admin_users in share row exclusive mode;
    if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;
    if p_action = 'grant' and not exists (select 1 from auth.users where id = p_ids[1] and (banned_until is null or banned_until <= now())) then
      raise exception 'Account is unavailable for administrator access' using errcode = '22023';
    end if;
    insert into public.admin_users (user_id, active) values (p_ids[1], p_action = 'grant')
      on conflict (user_id) do update set active = excluded.active, changed_at = now();
    v_changed := p_ids;
  elsif p_resource = 'places' and p_action = 'moderate' then
    if cardinality(p_ids) = 0 or p_fields->>'status' not in ('APPROVED','PENDING','REJECTED','DRAFT','ARCHIVED') or p_fields->>'status' is null then
      raise exception 'Invalid moderation status' using errcode = '22023';
    end if;
    if jsonb_typeof(p_fields->'revisions') is distinct from 'object' then
      raise exception 'Moderation requires the reviewed revision' using errcode = '22023';
    end if;
    perform id from public.places where id = any(p_ids) order by id for update;
    if exists (
      select 1 from unnest(p_ids) as requested(id) left join public.places p using (id)
      where p.id is null or coalesce(p.updated_at, p.created_at, 'epoch'::timestamptz)
        is distinct from (p_fields->'revisions'->>p.id::text)::timestamptz
    ) then raise exception 'A place changed after review' using errcode = '40001'; end if;
    with changed as (
      update public.places set status = (jsonb_populate_record(null::public.places, p_fields)).status, updated_at = now()
      where id = any(p_ids) and status::text is distinct from p_fields->>'status' returning id
    ) select array_agg(id) into v_changed from changed;
  elsif p_resource = 'place_tags' then
    if p_action not in ('attach','detach') or cardinality(p_ids) <> 2 then
      raise exception 'Invalid place tag operation' using errcode = '22023';
    end if;
    if p_action = 'attach' then
      insert into public.place_tags (place_id, tag_id) values (p_ids[1], p_ids[2]) on conflict do nothing;
    else
      delete from public.place_tags where place_id = p_ids[1] and tag_id = p_ids[2];
    end if;
    v_changed := p_ids;
  elsif p_resource = 'reviews' and p_action = 'delete' then
    if cardinality(p_ids) <> 1 then raise exception 'Select one review' using errcode = '22023'; end if;
    with changed as (delete from public.reviews where id = p_ids[1] returning id, place_id),
      refreshed as (
        update public.places p set
          average_rating = coalesce((select round(avg(r.rating), 2) from public.reviews r where r.place_id = p.id and r.id <> p_ids[1]), 0),
          review_count = (select count(*) from public.reviews r where r.place_id = p.id and r.id <> p_ids[1])
        where p.id in (select place_id from changed) returning p.id
      ) select array_agg(id) into v_changed from changed;
  else
    v_allowed := case p_resource
      when 'places' then array['name','slug','description','why_special','category_id','district_id','difficulty','budget','best_time','best_season','travel_tips','map_url','video_url','hidden_score','location']
      when 'categories' then array['name','slug','description','icon','is_active']
      when 'tags' then array['name','slug','is_active']
      when 'provinces' then array['name','slug']
      when 'districts' then array['name','slug','province_id']
      when 'place_images' then array['place_id','image_url','sort_order']
      when 'profiles' then array['username','full_name','bio','avatar_url']
    end;
    if v_allowed is null then raise exception 'Unknown operation' using errcode = '22023'; end if;
    if p_action = 'delete' and p_resource <> 'profiles' then
      if cardinality(p_ids) <> 1 then raise exception 'Select one record' using errcode = '22023'; end if;
      execute format('with changed as (delete from public.%I where id = $1 returning id) select array_agg(id) from changed', p_resource)
        into v_changed using p_ids[1];
    elsif (p_action = 'update' and cardinality(p_ids) = 1) or
          (p_action = 'create' and cardinality(p_ids) = 0 and p_resource <> 'profiles') then
      select array_agg(k order by k) into v_fields from jsonb_object_keys(p_fields) as keys(k);
      if v_fields is null or not (v_fields <@ v_allowed) then raise exception 'Invalid fields' using errcode = '22023'; end if;
      if exists (select 1 from jsonb_each(p_fields) as e(k, v) where jsonb_typeof(v) not in ('null','string','number','boolean') or length(v::text) > 8000) then
        raise exception 'Invalid field value' using errcode = '22023';
      end if;
      if p_action = 'create' then
        if p_resource = 'places' then
          p_fields := p_fields || jsonb_build_object('status', 'PENDING', 'submitted_by', v_actor);
          v_fields := v_fields || array['status','submitted_by'];
        end if;
        select string_agg(format('%I', k), ', '), string_agg(format('(jsonb_populate_record(null::public.%I, $1)).%I', p_resource, k), ', ')
          into v_columns, v_values from unnest(v_fields) as keys(k);
        execute format('with changed as (insert into public.%I (%s) values (%s) returning id) select array_agg(id) from changed', p_resource, v_columns, v_values)
          into v_changed using p_fields;
      else
        select string_agg(format('%1$I = (jsonb_populate_record(null::public.%2$I, $1)).%1$I', k, p_resource), ', ')
          into v_assign from unnest(v_fields) as keys(k);
        if p_resource <> 'place_images' then v_assign := v_assign || ', updated_at = now()'; end if;
        execute format('with changed as (update public.%I set %s where id = $2 returning id) select array_agg(id) from changed', p_resource, v_assign)
          into v_changed using p_fields, p_ids[1];
      end if;
    else
      raise exception 'Invalid operation' using errcode = '22023';
    end if;
  end if;

  if coalesce(cardinality(v_changed), 0) <> 0 then
    insert into public.admin_audit_logs(actor_id, action, resource, target_ids, changed_fields)
    values (v_actor, p_action, p_resource, v_changed, array(select jsonb_object_keys(p_fields)));
  end if;
  return coalesce(cardinality(v_changed), 0);
end;
$$;
revoke all on function public.ops_mutate(text, text, uuid[], jsonb) from public, anon;
grant execute on function public.ops_mutate(text, text, uuid[], jsonb) to authenticated;

commit;
