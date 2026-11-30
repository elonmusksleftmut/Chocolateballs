-- Looks: swatches of a material look (wrinkled skin, water, flames, ...) the Comp kept by itself, shared as moments
-- with the recipe that made them, so anyone can wrap them on a prop or restart a field from that recipe.
-- The one-a-minute limit now applies per kind.

alter table public.nl_moments drop constraint nl_moments_kind_check;
alter table public.nl_moments add constraint nl_moments_kind_check check (kind in ('emergent', 'score', 'look'));
alter table public.nl_moments add column meta jsonb not null default '{}'::jsonb;
grant select (meta) on public.nl_moments to anon, authenticated;

drop function public.nl_add_moment(uuid, uuid, bigint, integer, text, text, text, text, text);
create function public.nl_add_moment(
  p_field uuid, p_runner uuid, p_step bigint, p_score integer, p_kind text, p_caption text, p_who text, p_thumb text, p_image text,
  p_meta jsonb default '{}'::jsonb
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if octet_length(coalesce(p_image, '')) > 900000 or octet_length(coalesce(p_thumb, '')) > 80000 then raise exception 'Picture is too large.'; end if;
  if p_image not like 'data:image/%' or p_thumb not like 'data:image/%' then raise exception 'Not a picture.'; end if;
  if octet_length(coalesce(p_meta, '{}'::jsonb)::text) > 8000 then raise exception 'Too much detail.'; end if;
  if not exists (select 1 from public.nl_layers where field_id = p_field and holder = p_runner and lease_until > now())
     and not exists (select 1 from public.nl_fields where id = p_field and holder = p_runner and lease_until > now()) then
    raise exception 'Only someone running this field can save a moment.';
  end if;
  -- at most one a minute per field for each kind, so a look isn't crowded out by a score jump
  if exists (select 1 from public.nl_moments where field_id = p_field and kind = p_kind and created_at > now() - interval '60 seconds') then return null; end if;
  insert into public.nl_moments (field_id, step, score, kind, caption, who, thumb, image, meta)
  values (p_field, greatest(0, p_step), greatest(0, p_score), p_kind, left(coalesce(p_caption, ''), 200), left(coalesce(p_who, ''), 120), p_thumb, p_image, coalesce(p_meta, '{}'::jsonb))
  returning id into v_id;
  delete from public.nl_moments m
   where m.field_id = p_field
     and m.id < (select x.id from public.nl_moments x where x.field_id = p_field order by x.id desc offset 239 limit 1);
  return v_id;
end $$;
revoke all on function public.nl_add_moment(uuid, uuid, bigint, integer, text, text, text, text, text, jsonb) from public;
grant execute on function public.nl_add_moment(uuid, uuid, bigint, integer, text, text, text, text, text, jsonb) to anon, authenticated;
