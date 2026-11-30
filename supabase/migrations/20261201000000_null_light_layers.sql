-- Per-person layers: each layer of a field has its own lease, so several people run one field at once.
-- A runner sends a small pulse every few seconds (screen memory, structure catalog, counters, the newest trail
-- segments) and a full save every 20 seconds (memory and trail geometry). Peers read the pulses to keep the
-- cross-layer rules and the picture live. Emergent structures go into one merged catalog per field.

alter table public.nl_checkpoints add column layer smallint;
alter table public.nl_fields add column collective jsonb not null default '{}'::jsonb, add column wanted_at timestamptz;
grant select (collective, wanted_at) on public.nl_fields to anon, authenticated;

create table public.nl_layers (
  field_id      uuid not null references public.nl_fields(id) on delete cascade,
  idx           smallint not null check (idx between 0 and 7),
  holder        uuid,
  holder_handle text,
  lease_until   timestamptz,
  last_ck_at    timestamptz not null default now(),
  step          bigint not null default 0,      -- credited steps (moves only at a full save)
  live_step     bigint not null default 0,      -- the layer's own step counter, sent with every pulse
  state         text,                           -- gzip + base64 memory of this layer
  geometry      text,                           -- gzip + base64 recent trail segments of this layer
  pulse         text,                           -- gzip + base64 small live summary
  latest_move   text,
  state_at      timestamptz,
  pulse_at      timestamptz,
  updated_at    timestamptz not null default now(),
  primary key (field_id, idx)
);
alter table public.nl_layers enable row level security;
create policy "anyone can read layers" on public.nl_layers for select to anon, authenticated using (true);
revoke all on public.nl_layers from anon, authenticated;
grant select (field_id, idx, holder_handle, lease_until, step, live_step, state, geometry, pulse, latest_move, state_at, pulse_at, updated_at)
  on public.nl_layers to anon, authenticated;

-- take a layer if nobody holds a live lease on it
create or replace function public.nl_claim_layer(p_field uuid, p_idx integer, p_runner uuid, p_handle text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ok boolean := false; v_n integer; v_holder text;
begin
  if char_length(coalesce(trim(p_handle), '')) not between 1 and 32 then raise exception 'Name must be 1 to 32 characters.'; end if;
  select jsonb_array_length(recipe->'members') into v_n from public.nl_fields where id = p_field;
  if v_n is null then raise exception 'That field is gone.'; end if;
  if p_idx < 0 or p_idx >= v_n then raise exception 'No such layer.'; end if;
  insert into public.nl_layers (field_id, idx) values (p_field, p_idx) on conflict do nothing;
  update public.nl_layers
     set holder = p_runner, holder_handle = trim(p_handle), lease_until = now() + interval '45 seconds', last_ck_at = now(), updated_at = now()
   where field_id = p_field and idx = p_idx and (holder is null or holder = p_runner or lease_until is null or lease_until < now())
  returning true into v_ok;
  select holder_handle into v_holder from public.nl_layers where field_id = p_field and idx = p_idx;
  return jsonb_build_object('ok', coalesce(v_ok, false), 'holder', v_holder);
end $$;

-- the small live summary, sent every few seconds; it also keeps the lease alive
create or replace function public.nl_layer_pulse(p_field uuid, p_idx integer, p_runner uuid, p_pulse text, p_live_step bigint, p_move text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if octet_length(coalesce(p_pulse, '')) > 1500000 then raise exception 'Pulse is too large.'; end if;
  update public.nl_layers
     set pulse = p_pulse, pulse_at = now(), live_step = greatest(0, p_live_step), latest_move = left(p_move, 200),
         lease_until = now() + interval '45 seconds', updated_at = now()
   where field_id = p_field and idx = p_idx and holder = p_runner and lease_until > now() - interval '20 seconds';
  return found;
end $$;

-- a full save of one layer; steps are credited here and capped by elapsed time
create or replace function public.nl_layer_checkpoint(
  p_field uuid, p_idx integer, p_runner uuid, p_steps_added integer, p_state text, p_geometry text, p_image text, p_thumb text, p_move text
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_last timestamptz; v_handle text; v_step bigint;
begin
  if p_steps_added < 0 then raise exception 'Step count is out of range.'; end if;
  if octet_length(coalesce(p_state, '')) > 6000000 or octet_length(coalesce(p_geometry, '')) > 4000000
     or octet_length(coalesce(p_image, '')) > 3000000 or octet_length(coalesce(p_thumb, '')) > 100000 then
    raise exception 'Checkpoint is too large.';
  end if;
  select last_ck_at, holder_handle into v_last, v_handle from public.nl_layers
   where field_id = p_field and idx = p_idx and holder = p_runner and lease_until > now() - interval '20 seconds' for update;
  if not found then return false; end if;
  if p_steps_added > extract(epoch from now() - v_last) * 40000 + 20000 then raise exception 'More steps than the time allows.'; end if;
  update public.nl_layers
     set step = step + p_steps_added, state = p_state, geometry = p_geometry, state_at = now(), latest_move = left(p_move, 200),
         lease_until = now() + interval '45 seconds', last_ck_at = now(), updated_at = now()
   where field_id = p_field and idx = p_idx;
  update public.nl_fields
     set step = step + p_steps_added, image = coalesce(p_image, image), latest_move = left(p_move, 200), updated_at = now()
   where id = p_field
  returning step into v_step;
  insert into public.nl_checkpoints (field_id, step, steps_added, handle, thumb, latest_move, layer)
  values (p_field, v_step, p_steps_added, v_handle, p_thumb, left(p_move, 200), p_idx);
  update public.nl_checkpoints set thumb = null
   where field_id = p_field and thumb is not null
     and id < (select min(id) from (select id from public.nl_checkpoints where field_id = p_field order by id desc limit 300) t);
  return true;
end $$;

create or replace function public.nl_release_layer(p_field uuid, p_idx integer, p_runner uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.nl_layers set holder = null, holder_handle = null, lease_until = null, updated_at = now()
   where field_id = p_field and idx = p_idx and holder = p_runner;
$$;

-- someone is waiting for a layer: runners holding more than one hand one over
create or replace function public.nl_want_layer(p_field uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.nl_fields set wanted_at = now() where id = p_field;
$$;

-- merge newly found emergent structures into the field's catalog; entries already there win
create or replace function public.nl_merge_collective(p_field uuid, p_entries jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if jsonb_typeof(p_entries) <> 'object' or octet_length(p_entries::text) > 200000 then raise exception 'Bad entries.'; end if;
  update public.nl_fields set collective = p_entries || collective where id = p_field returning collective into v;
  if (select count(*) from jsonb_object_keys(v)) > 5000 then raise exception 'Catalog is full.'; end if;
  return v;
end $$;

revoke all on function public.nl_claim_layer(uuid, integer, uuid, text) from public;
revoke all on function public.nl_layer_pulse(uuid, integer, uuid, text, bigint, text) from public;
revoke all on function public.nl_layer_checkpoint(uuid, integer, uuid, integer, text, text, text, text, text) from public;
revoke all on function public.nl_release_layer(uuid, integer, uuid) from public;
revoke all on function public.nl_want_layer(uuid) from public;
revoke all on function public.nl_merge_collective(uuid, jsonb) from public;
grant execute on function public.nl_claim_layer(uuid, integer, uuid, text) to anon, authenticated;
grant execute on function public.nl_layer_pulse(uuid, integer, uuid, text, bigint, text) to anon, authenticated;
grant execute on function public.nl_layer_checkpoint(uuid, integer, uuid, integer, text, text, text, text, text) to anon, authenticated;
grant execute on function public.nl_release_layer(uuid, integer, uuid) to anon, authenticated;
grant execute on function public.nl_want_layer(uuid) to anon, authenticated;
grant execute on function public.nl_merge_collective(uuid, jsonb) to anon, authenticated;
