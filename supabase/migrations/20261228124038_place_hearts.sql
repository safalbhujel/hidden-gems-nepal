create table hgn_private.place_hearts (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (place_id, user_id)
);

create index place_hearts_user_id_idx on hgn_private.place_hearts (user_id);

create table hgn_private.place_heart_import (
  singleton boolean primary key check (singleton),
  imported boolean not null default false
);

insert into hgn_private.place_heart_import (singleton) values (true);

alter table hgn_private.place_hearts enable row level security;
alter table hgn_private.place_heart_import enable row level security;
revoke all on hgn_private.place_hearts, hgn_private.place_heart_import from public, anon, authenticated;
grant usage on schema hgn_private to service_role;
grant select, insert, delete on hgn_private.place_hearts to service_role;
grant select on hgn_private.place_heart_import to service_role;

-- The one-time import checks Auth IDs without granting the API role access to auth.users.
create function hgn_private.import_place_hearts(p_hearts jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Only the first import may write rows. Later retries must preserve removals.
  perform 1 from hgn_private.place_heart_import where singleton and not imported for update;
  if not found then return; end if;

  insert into hgn_private.place_hearts (place_id, user_id)
  select p.id, u.id
  from jsonb_each(p_hearts) as legacy(place_id, users)
  cross join lateral jsonb_array_elements_text(legacy.users) as member(user_id)
  join public.places p on p.id = legacy.place_id::uuid
  join auth.users u on u.id = member.user_id::uuid
  on conflict (place_id, user_id) do nothing;

  update hgn_private.place_heart_import set imported = true where singleton;
end;
$$;

revoke all on function hgn_private.import_place_hearts(jsonb) from public, anon, authenticated;
grant execute on function hgn_private.import_place_hearts(jsonb) to service_role;

create function public.import_place_hearts(p_hearts jsonb)
returns void language sql security invoker set search_path = '' as $$
  select hgn_private.import_place_hearts(p_hearts);
$$;

create function public.get_place_hearts(p_places uuid[], p_user uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  -- NULL tells the app to finish the storage import before serving reactions.
  if not (select imported from hgn_private.place_heart_import where singleton) then return null; end if;

  return (
    select coalesce(jsonb_object_agg(place_id, jsonb_build_object('count', total, 'liked', liked)), '{}'::jsonb)
    from (
      select p.id as place_id, count(h.user_id) as total, coalesce(bool_or(h.user_id = p_user), false) as liked
      from public.places p
      left join hgn_private.place_hearts h on h.place_id = p.id
      where p.id = any(p_places) and p.status = 'APPROVED' and p.deleted_at is null
      group by p.id
    ) as reactions
  );
end;
$$;

create function public.set_place_heart(p_place uuid, p_user uuid, p_liked boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  if not (select imported from hgn_private.place_heart_import where singleton) then return null; end if;

  -- Serialize writes for this place so each response includes its committed count.
  perform 1 from public.places
  where id = p_place and status = 'APPROVED' and deleted_at is null
  for no key update;
  if not found then return jsonb_build_object('unavailable', true); end if;

  if p_liked then
    insert into hgn_private.place_hearts (place_id, user_id) values (p_place, p_user)
    on conflict (place_id, user_id) do nothing;
  else
    delete from hgn_private.place_hearts where place_id = p_place and user_id = p_user;
  end if;

  return (
    select jsonb_build_object('count', count(*), 'liked', p_liked)
    from hgn_private.place_hearts where place_id = p_place
  );
end;
$$;

revoke all on function public.import_place_hearts(jsonb), public.get_place_hearts(uuid[], uuid),
  public.set_place_heart(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.import_place_hearts(jsonb), public.get_place_hearts(uuid[], uuid),
  public.set_place_heart(uuid, uuid, boolean) to service_role;
