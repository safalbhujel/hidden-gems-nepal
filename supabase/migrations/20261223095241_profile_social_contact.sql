begin;

set local lock_timeout = '3s';
set local statement_timeout = '15s';

alter table public.profiles
  add column instagram_username text
    check (instagram_username ~ '^[a-z0-9_]([a-z0-9_.]{0,28}[a-z0-9_])?$' and strpos(instagram_username, '..') = 0),
  add column facebook_url text
    check (
      char_length(facebook_url) <= 125
      and facebook_url ~ '^https://www[.]facebook[.]com/([a-zA-Z0-9]+([.][a-zA-Z0-9]+)*|profile[.]php[?]id=[0-9]{1,30})$'
      and facebook_url !~* '[.]php$'
    ),
  add column whatsapp_number text
    check (whatsapp_number ~ '^[+][1-9][0-9]{6,14}$');

-- Members can see shared contact details. The existing owner-only RLS policies govern writes.
grant select (instagram_username, facebook_url, whatsapp_number),
  insert (instagram_username, facebook_url, whatsapp_number),
  update (instagram_username, facebook_url, whatsapp_number)
  on public.profiles to authenticated;

commit;
