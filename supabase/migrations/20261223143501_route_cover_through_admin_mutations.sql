begin;

alter function public.ops_set_place_cover(uuid, uuid) set schema hgn_private;
revoke all on function hgn_private.ops_set_place_cover(uuid, uuid) from public, anon, authenticated, service_role;

create or replace function public.ops_mutate(p_resource text, p_action text, p_ids uuid[], p_fields jsonb default '{}') returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if p_resource = 'users' then
    raise exception 'Administrator membership is managed by the database owner' using errcode = '42501';
  end if;
  if p_resource = 'place_images' and p_action = 'set-cover' then
    if cardinality(p_ids) is distinct from 2 or p_ids[1] is null or p_ids[2] is null or p_fields is distinct from '{}'::jsonb then
      raise exception 'A place and an attached photo are required' using errcode = '22023';
    end if;
    return case when hgn_private.ops_set_place_cover(p_ids[1], p_ids[2]) then 1 else 0 end;
  end if;
  return hgn_private.ops_mutate(p_resource, p_action, p_ids, p_fields);
end;
$$;

notify pgrst, 'reload schema';
commit;
