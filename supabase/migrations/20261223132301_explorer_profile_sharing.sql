begin;

set local lock_timeout = '3s';
set local statement_timeout = '15s';

-- Biographies previously appeared only on the account owner's dashboard.
alter table public.profiles
  add column show_bio boolean not null default false,
  add column instagram_url text check (
    char_length(instagram_url) <= 250 and instagram_url ~* '^https://(www[.])?instagram[.]com/[^[:space:]]+$'
  ),
  add column facebook_profile_url text check (
    char_length(facebook_profile_url) <= 250 and facebook_profile_url ~* '^https://((www|m)[.])?facebook[.]com/[^[:space:]]+$'
  ),
  add column whatsapp_url text check (
    char_length(whatsapp_url) <= 250 and whatsapp_url ~* '^https://(wa[.]me|api[.]whatsapp[.]com)/[^[:space:]]+$'
  );

grant select (instagram_url, facebook_profile_url, whatsapp_url),
  insert (instagram_url, facebook_profile_url, whatsapp_url),
  update (show_bio, instagram_url, facebook_profile_url, whatsapp_url)
  on public.profiles to authenticated;

-- Older comments live in Storage instead of having a relational author embed.
create function public.explorer_identities(p_ids uuid[])
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, jsonb_build_object(
    'username', p.username,
    'full_name', p.full_name,
    'avatar_url', p.avatar_url
  )), '{}'::jsonb)
  from public.profiles p
  where p.id = any(p_ids);
$$;

revoke execute on function public.explorer_identities(uuid[]) from public;
grant execute on function public.explorer_identities(uuid[]) to anon, authenticated;

create or replace function public.place_contributor_contacts(p_ids uuid[])
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, jsonb_build_object(
    'username', p.username,
    'full_name', p.full_name,
    'instagram_username', p.instagram_username,
    'facebook_url', p.facebook_url,
    'whatsapp_number', p.whatsapp_number,
    'instagram_url', p.instagram_url,
    'facebook_profile_url', p.facebook_profile_url,
    'whatsapp_url', p.whatsapp_url
  )), '{}'::jsonb)
  from public.profiles p
  where (select public.ops_active_session()) and p.id = any(p_ids)
    and (p.instagram_username is not null or p.facebook_url is not null or p.whatsapp_number is not null);
$$;

notify pgrst, 'reload schema';

commit;
