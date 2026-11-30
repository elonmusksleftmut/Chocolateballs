-- Moments: pictures a field saves by itself when something new happens (an emergent structure, a jump in score).
-- Only someone holding a live lease on the field or one of its layers can add one, at most one a minute per field,
-- and each field keeps its newest 240.

create table public.nl_moments (
  id         bigint generated always as identity primary key,
  field_id   uuid not null references public.nl_fields(id) on delete cascade,
  step       bigint not null default 0,
  score      integer not null default 0,
  kind       text not null check (kind in ('emergent', 'score')),
  caption    text not null default '',
  who        text not null default '',
  thumb      text not null,
  image      text not null,
  created_at timestamptz not null default now()
);
create index nl_moments_field_id_idx on public.nl_moments (field_id, id desc);
alter table public.nl_moments enable row level security;
create policy "anyone can read moments" on public.nl_moments for select to anon, authenticated using (true);
revoke all on public.nl_moments from anon, authenticated;
grant select (id, field_id, step, score, kind, caption, who, thumb, image, created_at) on public.nl_moments to anon, authenticated;

create or replace function public.nl_add_moment(
  p_field uuid, p_runner uuid, p_step bigint, p_score integer, p_kind text, p_caption text, p_who text, p_thumb text, p_image text
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if octet_length(coalesce(p_image, '')) > 900000 or octet_length(coalesce(p_thumb, '')) > 80000 then raise exception 'Picture is too large.'; end if;
  if p_image not like 'data:image/%' or p_thumb not like 'data:image/%' then raise exception 'Not a picture.'; end if;
  if not exists (select 1 from public.nl_layers where field_id = p_field and holder = p_runner and lease_until > now())
     and not exists (select 1 from public.nl_fields where id = p_field and holder = p_runner and lease_until > now()) then
    raise exception 'Only someone running this field can save a moment.';
  end if;
  if exists (select 1 from public.nl_moments where field_id = p_field and created_at > now() - interval '60 seconds') then return null; end if;
  insert into public.nl_moments (field_id, step, score, kind, caption, who, thumb, image)
  values (p_field, greatest(0, p_step), greatest(0, p_score), p_kind, left(coalesce(p_caption, ''), 200), left(coalesce(p_who, ''), 120), p_thumb, p_image)
  returning id into v_id;
  delete from public.nl_moments m
   where m.field_id = p_field
     and m.id < (select x.id from public.nl_moments x where x.field_id = p_field order by x.id desc offset 239 limit 1);
  return v_id;
end $$;
revoke all on function public.nl_add_moment(uuid, uuid, bigint, integer, text, text, text, text, text) from public;
grant execute on function public.nl_add_moment(uuid, uuid, bigint, integer, text, text, text, text, text) to anon, authenticated;
