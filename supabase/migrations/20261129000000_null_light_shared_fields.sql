-- Null Light shared fields.
-- One constraint field is run by one person at a time (a short lease); everyone else watches.
-- Each checkpoint adds the runner's new steps to the field and to the board.
-- Browsers never write tables directly: all writes go through the security-definer functions below,
-- and the lease token (holder) is never readable by the public roles.

create table public.nl_fields (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 60),
  recipe        jsonb not null,
  created_by    text not null check (char_length(created_by) between 1 and 32),
  created_at    timestamptz not null default now(),
  step          bigint not null default 0 check (step >= 0),
  holder        uuid,
  holder_handle text,
  lease_until   timestamptz,
  last_ck_at    timestamptz not null default now(),
  state         text,          -- gzip + base64 constraint memory
  image         text,          -- JPEG data URL of the picture (flat trails, or a render of depth trails)
  geometry      text,          -- depth mode: gzip + base64 trail segments, so watchers can orbit the real 3D lines
  latest_move   text,
  updated_at    timestamptz not null default now()
);

create table public.nl_checkpoints (
  id          bigint generated always as identity primary key,
  field_id    uuid not null references public.nl_fields(id) on delete cascade,
  step        bigint not null,
  steps_added integer not null check (steps_added >= 0),
  handle      text not null,
  thumb       text,
  latest_move text,
  created_at  timestamptz not null default now()
);
create index nl_checkpoints_field_idx on public.nl_checkpoints (field_id, created_at desc);
create index nl_checkpoints_handle_idx on public.nl_checkpoints (handle);
create index nl_fields_updated_idx on public.nl_fields (updated_at desc);

alter table public.nl_fields enable row level security;
alter table public.nl_checkpoints enable row level security;
create policy "anyone can read fields" on public.nl_fields for select to anon, authenticated using (true);
create policy "anyone can read checkpoints" on public.nl_checkpoints for select to anon, authenticated using (true);

-- column-level read access: everything except the lease token
revoke all on public.nl_fields from anon, authenticated;
grant select (id, name, recipe, created_by, created_at, step, holder_handle, lease_until, state, image, geometry, latest_move, updated_at)
  on public.nl_fields to anon, authenticated;
revoke all on public.nl_checkpoints from anon, authenticated;
grant select on public.nl_checkpoints to anon, authenticated;

-- start a shared field from the caller's current field; the caller holds the first lease
create or replace function public.nl_create_field(
  p_name text, p_recipe jsonb, p_handle text, p_runner uuid, p_state text, p_image text, p_geometry text, p_step bigint
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select count(*) from public.nl_fields) >= 500 then raise exception 'The shared field limit (500) is reached.'; end if;
  if char_length(coalesce(trim(p_handle), '')) not between 1 and 32 then raise exception 'Name must be 1 to 32 characters.'; end if;
  if octet_length(coalesce(p_state, '')) > 9000000 or octet_length(coalesce(p_image, '')) > 4000000 or octet_length(coalesce(p_geometry, '')) > 6000000 then raise exception 'Field is too large to share.'; end if;
  if p_step < 0 or p_step > 50000000 then raise exception 'Step count is out of range.'; end if;
  insert into public.nl_fields (name, recipe, created_by, step, holder, holder_handle, lease_until, state, image, geometry)
  values (left(trim(p_name), 60), p_recipe, trim(p_handle), p_step, p_runner, trim(p_handle), now() + interval '2 minutes', p_state, p_image, p_geometry)
  returning id into v_id;
  insert into public.nl_checkpoints (field_id, step, steps_added, handle, latest_move)
  values (v_id, p_step, least(p_step, 2000000000)::integer, trim(p_handle), 'shared the field');
  return v_id;
end $$;

-- take the run if nobody holds a live lease
create or replace function public.nl_claim(p_field uuid, p_runner uuid, p_handle text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ok boolean := false; v_row public.nl_fields;
begin
  if char_length(coalesce(trim(p_handle), '')) not between 1 and 32 then raise exception 'Name must be 1 to 32 characters.'; end if;
  update public.nl_fields
     set holder = p_runner, holder_handle = trim(p_handle), lease_until = now() + interval '2 minutes', last_ck_at = now()
   where id = p_field and (holder is null or holder = p_runner or lease_until is null or lease_until < now())
  returning true into v_ok;
  select * into v_row from public.nl_fields where id = p_field;
  return jsonb_build_object('ok', coalesce(v_ok, false), 'holder', v_row.holder_handle, 'lease_until', v_row.lease_until);
end $$;

-- save progress; steps are added server-side and capped by elapsed time
-- (Max speed reaches roughly 10,000-20,000 steps a second on a fast machine; the cap allows 40,000)
create or replace function public.nl_checkpoint(
  p_field uuid, p_runner uuid, p_steps_added integer, p_state text, p_image text, p_geometry text, p_thumb text, p_move text
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_step bigint; v_handle text; v_last timestamptz;
begin
  if p_steps_added < 0 then raise exception 'Step count is out of range.'; end if;
  if octet_length(coalesce(p_state, '')) > 9000000 or octet_length(coalesce(p_image, '')) > 4000000 or octet_length(coalesce(p_geometry, '')) > 6000000 or octet_length(coalesce(p_thumb, '')) > 100000 then
    raise exception 'Checkpoint is too large.';
  end if;
  select last_ck_at into v_last from public.nl_fields
   where id = p_field and holder = p_runner and lease_until > now() - interval '30 seconds' for update;
  if not found then return false; end if;
  if p_steps_added > extract(epoch from now() - v_last) * 40000 + 20000 then raise exception 'More steps than the time allows.'; end if;
  update public.nl_fields
     set step = step + p_steps_added, state = p_state, image = p_image, geometry = p_geometry, latest_move = left(p_move, 200),
         lease_until = now() + interval '2 minutes', last_ck_at = now(), updated_at = now()
   where id = p_field
  returning step, holder_handle into v_step, v_handle;
  insert into public.nl_checkpoints (field_id, step, steps_added, handle, thumb, latest_move)
  values (p_field, v_step, p_steps_added, v_handle, p_thumb, left(p_move, 200));
  return true;
end $$;

create or replace function public.nl_release(p_field uuid, p_runner uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.nl_fields set holder = null, holder_handle = null, lease_until = null where id = p_field and holder = p_runner;
$$;

-- steps contributed per person, for one field or all of them
create or replace function public.nl_leaderboard(p_field uuid default null)
returns table (handle text, steps bigint, checkpoints bigint)
language sql stable set search_path = '' as $$
  select c.handle, sum(c.steps_added)::bigint, count(*)::bigint
    from public.nl_checkpoints c
   where p_field is null or c.field_id = p_field
   group by c.handle
   order by 2 desc
   limit 20;
$$;

revoke all on function public.nl_create_field(text, jsonb, text, uuid, text, text, text, bigint) from public;
revoke all on function public.nl_claim(uuid, uuid, text) from public;
revoke all on function public.nl_checkpoint(uuid, uuid, integer, text, text, text, text, text) from public;
revoke all on function public.nl_release(uuid, uuid) from public;
revoke all on function public.nl_leaderboard(uuid) from public;
grant execute on function public.nl_create_field(text, jsonb, text, uuid, text, text, text, bigint) to anon, authenticated;
grant execute on function public.nl_claim(uuid, uuid, text) to anon, authenticated;
grant execute on function public.nl_checkpoint(uuid, uuid, integer, text, text, text, text, text) to anon, authenticated;
grant execute on function public.nl_release(uuid, uuid) to anon, authenticated;
grant execute on function public.nl_leaderboard(uuid) to anon, authenticated;
