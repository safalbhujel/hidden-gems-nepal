begin;

set local lock_timeout = '3s';

-- New submissions are shared during review. Earlier submissions keep their existing visibility.
alter table public.places alter column show_pending_details set default true;

commit;
