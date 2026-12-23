begin;

set local lock_timeout = '3s';
set local statement_timeout = '15s';

create table public.account_closure_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now()
);

alter table public.account_closure_requests enable row level security;
revoke all on public.account_closure_requests from public, anon, authenticated;
grant select, delete on public.account_closure_requests to authenticated;
grant insert (user_id) on public.account_closure_requests to authenticated;

create policy own_or_staff_closure_read on public.account_closure_requests
  for select to authenticated using (
    (user_id = (select auth.uid()) and (select public.ops_active_session()))
    or (select public.ops_admin_access())
  );

create policy own_closure_request on public.account_closure_requests
  for insert to authenticated with check (
    user_id = (select auth.uid()) and (select public.ops_active_session())
  );

create policy own_closure_cancel on public.account_closure_requests
  for delete to authenticated using (
    user_id = (select auth.uid()) and (select public.ops_active_session())
  );

commit;
