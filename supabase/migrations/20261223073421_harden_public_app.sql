begin;

set local lock_timeout = '3s';
set local statement_timeout = '15s';

alter function public.handle_updated_at() set search_path = '';
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url) values (
    new.id,
    left(new.raw_user_meta_data->>'full_name', 150),
    case when length(new.raw_user_meta_data->>'avatar_url') <= 2048 then new.raw_user_meta_data->>'avatar_url' end
  );
  return new;
end;
$$;
revoke execute on function public.handle_updated_at(), public.handle_new_user() from public, anon, authenticated;

create index if not exists admin_attempts_window_start_idx on hgn_private.admin_attempts (window_start);

create or replace function public.ops_take_attempt(p_scope text, p_subject text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_window interval := interval '1 minute';
  v_count integer;
  v_limit integer;
begin
  v_limit := case p_scope
    when 'login-account' then 8
    when 'login-network' then 40
    when 'mfa' then 10
    when 'enroll' then 4
    when 'email-send' then 5
    when 'email-verify' then 10
    when 'auth-network' then 60
    when 'profile-write' then 12
    when 'place-submit' then 6
    when 'place-write' then 30
    when 'campaign' then 20
    when 'suggestions' then 60
    when 'featured-photos' then 60
    when 'media' then 240
    else 0
  end;
  if v_limit = 0 or p_subject is null or length(p_subject) not between 1 and 320 then
    return false;
  end if;

  if p_scope in ('login-account', 'login-network', 'mfa', 'enroll', 'email-send', 'email-verify', 'auth-network', 'profile-write', 'place-submit') then
    v_window := interval '15 minutes';
  end if;

  insert into hgn_private.admin_attempts as attempts (scope, subject, window_start)
    values (p_scope, p_subject, v_now)
  on conflict (scope, subject) do update set
    attempts = case when attempts.window_start <= v_now - v_window then 1 else least(attempts.attempts + 1, v_limit + 1) end,
    window_start = case when attempts.window_start <= v_now - v_window then v_now else attempts.window_start end
  returning attempts.attempts into v_count;

  -- Clear expired counters in small batches without waiting on concurrent requests.
  delete from hgn_private.admin_attempts as live
  using (
    select scope, subject from hgn_private.admin_attempts
    where window_start < v_now - interval '24 hours'
    order by window_start
    limit 8 for update skip locked
  ) as expired
  where live.scope = expired.scope and live.subject = expired.subject;
  return v_count <= v_limit;
end;
$$;
revoke all on function public.ops_take_attempt(text, text) from public, anon, authenticated;
grant execute on function public.ops_take_attempt(text, text) to service_role;

-- Keep text and identifiers within app limits for clients using the Data API directly.
alter table public.profiles
  add constraint profiles_full_name_length check (char_length(full_name) <= 150) not valid,
  add constraint profiles_bio_length check (char_length(bio) <= 1500) not valid,
  add constraint profiles_avatar_length check (char_length(avatar_url) <= 2048) not valid;

commit;
