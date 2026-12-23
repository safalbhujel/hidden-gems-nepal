begin;

set local lock_timeout = '3s';

-- Earlier submissions were made with private photos and directions until approval.
alter table public.places add column show_pending_details boolean not null default false;

notify pgrst, 'reload schema';

commit;
