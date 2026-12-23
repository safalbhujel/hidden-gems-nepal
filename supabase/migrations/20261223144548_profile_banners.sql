begin;

set local lock_timeout = '3s';

alter table public.profiles add column profile_banner text not null default 'sunrise'
  check (profile_banner in ('sunrise', 'cloudbank', 'pine-lines', 'glacier', 'alpenglow', 'summit-night'));

create function hgn_private.check_profile_banner_unlock() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  required_places integer;
begin
  if new.profile_banner is not distinct from old.profile_banner then
    return new;
  end if;

  required_places := case new.profile_banner
    when 'glacier' then 3
    when 'alpenglow' then 5
    when 'summit-night' then 7
    else 0
  end;

  if required_places > 0 and (
    select count(*) from (
      select 1 from public.places p
      where p.submitted_by = new.id
        and (p.status = 'APPROVED' or (p.status = 'PENDING' and p.show_pending_details))
      limit required_places
    ) shared_places
  ) < required_places then
    raise exception 'Share more places to unlock this banner' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function hgn_private.check_profile_banner_unlock() from public, anon, authenticated, service_role;

create trigger profiles_check_banner_unlock
  before update of profile_banner on public.profiles
  for each row execute function hgn_private.check_profile_banner_unlock();

grant select (profile_banner), update (profile_banner) on public.profiles to authenticated;

notify pgrst, 'reload schema';
commit;
