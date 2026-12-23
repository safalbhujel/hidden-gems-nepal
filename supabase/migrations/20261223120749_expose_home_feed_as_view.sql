begin;

set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- PostgREST supports filters on embedded reviews and bookmarks through a view.
-- Keep the base table's row policies, including for the embedded bookmark rows.
create view public.home_place_feed with (security_invoker = true) as
select place.* from public.places place
where place.id in (
  (select id from public.places where status = 'APPROVED' order by created_at desc, id desc limit 24)
  union
  (select id from public.places where status = 'APPROVED' order by average_rating desc, id desc limit 6)
  union
  (select id from public.places where status = 'APPROVED' order by hidden_score desc, id desc limit 6)
);

revoke all on public.home_place_feed from public, anon, authenticated;
grant select on public.home_place_feed to anon, authenticated;

drop function public.home_place_candidates();

commit;
