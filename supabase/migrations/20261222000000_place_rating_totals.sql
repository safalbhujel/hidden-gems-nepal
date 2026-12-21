begin;

create function hgn_private.refresh_place_rating_totals() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  previous_place uuid;
  current_place uuid;
  target record;
begin
  if tg_op in ('UPDATE', 'DELETE') then previous_place := old.place_id; end if;
  if tg_op in ('INSERT', 'UPDATE') then current_place := new.place_id; end if;

  -- Serialize recomputations while remaining compatible with the review foreign key lock.
  for target in
    select p.id, p.status from public.places p
    where p.id in (previous_place, current_place)
    order by p.id
    for no key update
  loop
    if target.id = current_place and target.status <> 'APPROVED' then
      raise exception 'Only verified places can be rated' using errcode = '23514';
    end if;

    update public.places p
    set average_rating = totals.average_rating, review_count = totals.review_count
    from (
      select coalesce(round(avg(r.rating), 2), 0) as average_rating, count(*) as review_count
      from public.reviews r
      where r.place_id = target.id and r.rating between 1 and 5
    ) totals
    where p.id = target.id;
  end loop;
  return null;
end;
$$;

revoke all on function hgn_private.refresh_place_rating_totals() from public, anon, authenticated, service_role;

create trigger refresh_place_rating_totals
after insert or update of rating, place_id or delete on public.reviews
for each row execute function hgn_private.refresh_place_rating_totals();

with totals as (
  select p.id, coalesce(round(avg(r.rating), 2), 0) as average_rating, count(r.rating) as review_count
  from public.places p
  left join public.reviews r on r.place_id = p.id and r.rating between 1 and 5
  group by p.id
)
update public.places p
set average_rating = totals.average_rating, review_count = totals.review_count
from totals
where p.id = totals.id
  and (p.average_rating, p.review_count) is distinct from (totals.average_rating, totals.review_count);

commit;
