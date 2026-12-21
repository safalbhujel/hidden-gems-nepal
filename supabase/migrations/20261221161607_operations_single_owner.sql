begin;

create table hgn_private.admin_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table hgn_private.admin_owner enable row level security;
revoke all on hgn_private.admin_owner from public, anon, authenticated, service_role;

-- Pin the verified account by its Auth UUID. Projects without this account stay closed.
insert into hgn_private.admin_owner (user_id)
select id from auth.users
where id = 'f1697ce5-5bb4-4e50-99bf-1d0408fbc4bb'::uuid and email_confirmed_at is not null;

update public.admin_users set active = false, changed_at = now()
where active and user_id not in (select user_id from hgn_private.admin_owner);

insert into public.admin_users (user_id, active)
select user_id, true from hgn_private.admin_owner
on conflict (user_id) do update set active = true, changed_at = now();

create function hgn_private.enforce_admin_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.active and not exists (select 1 from hgn_private.admin_owner where user_id = new.user_id) then
    raise exception 'Only the configured owner may have active administrator membership' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function hgn_private.enforce_admin_owner() from public, anon, authenticated, service_role;
create trigger operations_owner_only_membership
  before insert or update of active, user_id on public.admin_users
  for each row execute function hgn_private.enforce_admin_owner();

create function public.ops_owner_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.ops_active_session() and exists (
    select 1 from hgn_private.admin_owner o
    join public.admin_users a using (user_id)
    join auth.users u on u.id = o.user_id
    where o.user_id = (select auth.uid()) and a.active and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.ops_owner_member() from public, anon, authenticated, service_role;
grant execute on function public.ops_owner_member() to authenticated;

-- Existing audit, moderation, directory and storage policies all use this guard.
create or replace function public.ops_admin_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.ops_owner_member();
$$;

alter function public.ops_mutate(text, text, uuid[], jsonb) set schema hgn_private;
revoke all on function hgn_private.ops_mutate(text, text, uuid[], jsonb) from public, anon, authenticated, service_role;

create function public.ops_mutate(p_resource text, p_action text, p_ids uuid[], p_fields jsonb default '{}') returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if p_resource = 'users' then
    raise exception 'Administrator membership is managed by the database owner' using errcode = '42501';
  end if;
  return hgn_private.ops_mutate(p_resource, p_action, p_ids, p_fields);
end;
$$;
revoke all on function public.ops_mutate(text, text, uuid[], jsonb) from public, anon, authenticated, service_role;
grant execute on function public.ops_mutate(text, text, uuid[], jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
