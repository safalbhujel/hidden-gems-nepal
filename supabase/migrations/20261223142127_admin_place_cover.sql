begin;

create function public.ops_set_place_cover(p_place uuid, p_photo uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.ops_admin_access() is distinct from true then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  perform p.id from public.places p where p.id = p_place for no key update;
  if not found then
    raise exception 'Place is unavailable' using errcode = '22023';
  end if;

  perform i.id from public.place_images i where i.place_id = p_place order by i.id for update;
  if not exists (select 1 from public.place_images i where i.place_id = p_place and i.id = p_photo) then
    raise exception 'Photo is not attached to this place' using errcode = '22023';
  end if;

  if p_photo = (
    select i.id from public.place_images i where i.place_id = p_place
    order by coalesce(i.sort_order, 0), i.id limit 1
  ) then
    return false;
  end if;

  with ordered as (
    select i.id, (row_number() over (order by (i.id = p_photo) desc, coalesce(i.sort_order, 0), i.id) - 1)::integer as position
    from public.place_images i where i.place_id = p_place
  )
  update public.place_images i set sort_order = ordered.position
  from ordered where i.id = ordered.id and i.sort_order is distinct from ordered.position;

  insert into public.admin_audit_logs(actor_id, action, resource, target_ids, changed_fields)
  values (auth.uid(), 'set-cover', 'place_images', array[p_photo], array['sort_order']);
  return true;
end;
$$;

revoke all on function public.ops_set_place_cover(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.ops_set_place_cover(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
