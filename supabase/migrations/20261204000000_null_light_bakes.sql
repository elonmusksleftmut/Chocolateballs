-- Bakes kept over time: a compact record of a field's bake (its step, the last thing it did, and small renders of each
-- layer's three planes). Someone running the field adds one at most every ten minutes; each field keeps its newest 240.

create table public.nl_bakes (
  id         bigint generated always as identity primary key,
  field_id   uuid not null references public.nl_fields(id) on delete cascade,
  step       bigint not null default 0,
  latest     text not null default '',
  faces      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index nl_bakes_field_id_idx on public.nl_bakes (field_id, id desc);
alter table public.nl_bakes enable row level security;
create policy "anyone can read bakes" on public.nl_bakes for select to anon, authenticated using (true);
revoke all on public.nl_bakes from anon, authenticated;
grant select (id, field_id, step, latest, faces, created_at) on public.nl_bakes to anon, authenticated;

create or replace function public.nl_add_bake(p_field uuid, p_runner uuid, p_step bigint, p_latest text, p_faces jsonb)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if jsonb_typeof(p_faces) <> 'array' or jsonb_array_length(p_faces) > 8 then raise exception 'Bad bake.'; end if;
  if octet_length(p_faces::text) > 300000 then raise exception 'Bake is too large.'; end if;
  if not exists (select 1 from public.nl_layers where field_id = p_field and holder = p_runner and lease_until > now())
     and not exists (select 1 from public.nl_fields where id = p_field and holder = p_runner and lease_until > now()) then
    raise exception 'Only someone running this field can keep a bake.';
  end if;
  if exists (select 1 from public.nl_bakes where field_id = p_field and created_at > now() - interval '10 minutes') then return null; end if;
  insert into public.nl_bakes (field_id, step, latest, faces) values (p_field, greatest(0, p_step), left(coalesce(p_latest, ''), 200), p_faces)
  returning id into v_id;
  delete from public.nl_bakes b
   where b.field_id = p_field
     and b.id < (select x.id from public.nl_bakes x where x.field_id = p_field order by x.id desc offset 239 limit 1);
  return v_id;
end $$;
revoke all on function public.nl_add_bake(uuid, uuid, bigint, text, jsonb) from public;
grant execute on function public.nl_add_bake(uuid, uuid, bigint, text, jsonb) to anon, authenticated;
