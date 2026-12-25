begin;

set local lock_timeout = '3s';

alter table public.places add column deleted_at timestamptz;
create index places_deleted_at_idx on public.places (deleted_at desc, id)
  where deleted_at is not null;

-- Staff still use operations_read to find trashed places. The public and the
-- original submitter lose access until a staff member restores the place.
alter policy public_places on public.places using (deleted_at is null and status = 'APPROVED');
alter policy own_places on public.places using (
  deleted_at is null and submitted_by = (select auth.uid()) and (select public.ops_active_session())
);

-- Preserve own-review and bookmark reads for live places of any status.
create function hgn_private.place_is_live(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.places where id = p_place and deleted_at is null);
$$;
revoke all on function hgn_private.place_is_live(uuid) from public, anon, authenticated, service_role;
grant execute on function hgn_private.place_is_live(uuid) to authenticated;
create policy live_place_bookmarks on public.saved_places as restrictive for select to authenticated
  using (hgn_private.place_is_live(place_id));
create policy live_place_reviews on public.reviews as restrictive for select to authenticated
  using (hgn_private.place_is_live(place_id));

create or replace view public.home_place_feed with (security_invoker = true) as
select place.* from public.places place
where place.id in (
  (select id from public.places where status = 'APPROVED' and deleted_at is null order by created_at desc, id desc limit 24)
  union
  (select id from public.places where status = 'APPROVED' and deleted_at is null order by average_rating desc, id desc limit 6)
  union
  (select id from public.places where status = 'APPROVED' and deleted_at is null order by hidden_score desc, id desc limit 6)
);

create or replace function public.ops_mutate(p_resource text, p_action text, p_ids uuid[], p_fields jsonb default '{}') returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_changed uuid;
begin
  if p_resource = 'users' then
    raise exception 'Administrator membership is managed by the database owner' using errcode = '42501';
  end if;
  if p_resource = 'places' and p_action in ('delete', 'restore', 'update', 'moderate') then
    if not public.ops_admin_access() then raise exception 'Administrator access required' using errcode = '42501'; end if;

    if p_action in ('delete', 'restore') then
      if cardinality(p_ids) is distinct from 1 or p_ids[1] is null then
        raise exception 'Select one place' using errcode = '22023';
      end if;
      if p_action = 'delete' and p_fields = '{}'::jsonb then
        update public.places set deleted_at = now(), updated_at = now()
          where id = p_ids[1] and deleted_at is null returning id into v_changed;
      elsif p_action = 'restore'
        and jsonb_typeof(p_fields->'deleted_at') = 'string'
        and p_fields = jsonb_build_object('deleted_at', p_fields->'deleted_at') then
        update public.places set deleted_at = null, updated_at = now()
          where id = p_ids[1] and deleted_at = (p_fields->>'deleted_at')::timestamptz returning id into v_changed;
      else
        raise exception 'Invalid place bin operation' using errcode = '22023';
      end if;
      if v_changed is null then return 0; end if;
      insert into public.admin_audit_logs(actor_id, action, resource, target_ids, changed_fields)
        values (auth.uid(), p_action, p_resource, array[v_changed], array['deleted_at']);
      return 1;
    end if;

    if cardinality(p_ids) between 1 and 50 then
      perform id from public.places where id = any(p_ids) order by id for update;
      if exists (select 1 from public.places where id = any(p_ids) and deleted_at is not null) then
        raise exception 'Restore this place before editing it' using errcode = '40001';
      end if;
    end if;
  end if;
  if p_resource = 'place_images' and p_action = 'set-cover' then
    if cardinality(p_ids) is distinct from 2 or p_ids[1] is null or p_ids[2] is null or p_fields is distinct from '{}'::jsonb then
      raise exception 'A place and an attached photo are required' using errcode = '22023';
    end if;
    return case when hgn_private.ops_set_place_cover(p_ids[1], p_ids[2]) then 1 else 0 end;
  end if;
  return hgn_private.ops_mutate(p_resource, p_action, p_ids, p_fields);
end;
$$;

create or replace function public.set_place_bookmark(p_place uuid, p_user uuid, p_saved boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_saved then
    perform 1 from public.places where id = p_place and status = 'APPROVED' and deleted_at is null for share;
    if not found then return null; end if;

    insert into public.saved_places (place_id, user_id) values (p_place, p_user)
      on conflict (user_id, place_id) do nothing;
  else
    delete from public.saved_places where place_id = p_place and user_id = p_user;
  end if;

  return p_saved;
end;
$$;

create or replace function hgn_private.refresh_place_rating_totals() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  previous_place uuid;
  current_place uuid;
  target record;
begin
  if tg_op in ('UPDATE', 'DELETE') then previous_place := old.place_id; end if;
  if tg_op in ('INSERT', 'UPDATE') then current_place := new.place_id; end if;

  for target in
    select p.id, p.status, p.deleted_at from public.places p
    where p.id in (previous_place, current_place)
    order by p.id
    for no key update
  loop
    if target.id = current_place and (target.status <> 'APPROVED' or target.deleted_at is not null) then
      raise exception 'Only available verified places can be rated' using errcode = '23514';
    end if;

    update public.places p
    set average_rating = totals.average_rating, review_count = totals.review_count
    from (
      select coalesce(round(avg(r.rating), 2), 0) as average_rating, count(*) as review_count
      from public.reviews r
      where r.place_id = target.id and r.rating between 1 and 5
    ) totals
    where p.id = target.id;
  end loop;
  return null;
end;
$$;

notify pgrst, 'reload schema';

commit;
