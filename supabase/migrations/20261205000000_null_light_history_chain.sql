-- The history chain: every checkpoint of a shared field becomes a link whose fingerprint covers the one before it,
-- so a field's latest fingerprint stands for its whole history, and changing any past step would change it.
--   link = sha256( previous link || sha256(state as saved) || step (int8) || layer (int4, -1 for none) || steps added (int8) )
--   the chain starts from sha256('hexfield/' || field id)
-- Links are made here, inside the checkpoint functions, so no browser can write one. Bakes and moments are stamped with
-- the field's head at the moment they are saved, also here.

alter table public.nl_fields add column chain_head text, add column chain_len bigint not null default 0;
alter table public.nl_checkpoints add column state_hash text, add column prev_hash text, add column hash text;
alter table public.nl_bakes add column chain_hash text, add column chain_len bigint;
alter table public.nl_moments add column chain_hash text, add column chain_len bigint;
create index nl_checkpoints_chain_idx on public.nl_checkpoints (field_id, id) where hash is not null;
grant select (chain_head, chain_len) on public.nl_fields to anon, authenticated;
grant select (state_hash, prev_hash, hash) on public.nl_checkpoints to anon, authenticated;
grant select (chain_hash, chain_len) on public.nl_bakes to anon, authenticated;
grant select (chain_hash, chain_len) on public.nl_moments to anon, authenticated;

create or replace function public.nl_chain_genesis(p_field uuid) returns text
language sql immutable set search_path = '' as $$
  select encode(pg_catalog.sha256(convert_to('hexfield/' || p_field::text, 'UTF8')), 'hex')
$$;

-- the next link: locks the field so two layers checkpointing at once still make one unbroken chain
create or replace function public.nl_chain_next(p_field uuid, p_state text, p_step bigint, p_layer integer, p_added bigint,
  out o_state text, out o_prev text, out o_hash text)
language plpgsql security definer set search_path = '' as $$
begin
  select coalesce(chain_head, public.nl_chain_genesis(id)) into o_prev from public.nl_fields where id = p_field for update;
  o_state := encode(pg_catalog.sha256(convert_to(coalesce(p_state, ''), 'UTF8')), 'hex');
  o_hash := encode(pg_catalog.sha256(decode(o_prev, 'hex') || decode(o_state, 'hex') || int8send(p_step) || int4send(coalesce(p_layer, -1)) || int8send(p_added)), 'hex');
  update public.nl_fields set chain_head = o_hash, chain_len = chain_len + 1 where id = p_field;
end $$;
revoke all on function public.nl_chain_genesis(uuid) from public;
revoke all on function public.nl_chain_next(uuid, text, bigint, integer, bigint) from public;
grant execute on function public.nl_chain_genesis(uuid) to anon, authenticated;

create or replace function public.nl_create_field(p_name text, p_recipe jsonb, p_handle text, p_runner uuid, p_state text, p_image text, p_geometry text, p_step bigint, p_main boolean default false)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_sh text; v_ph text; v_h text; v_added integer;
begin
  if (select count(*) from public.nl_fields) >= 500 then raise exception 'The shared field limit (500) is reached.'; end if;
  if char_length(coalesce(trim(p_handle), '')) not between 1 and 32 then raise exception 'Name must be 1 to 32 characters.'; end if;
  if octet_length(coalesce(p_state, '')) > 9000000 or octet_length(coalesce(p_image, '')) > 4000000 or octet_length(coalesce(p_geometry, '')) > 6000000 then raise exception 'Field is too large to share.'; end if;
  if p_step < 0 or p_step > 50000000 then raise exception 'Step count is out of range.'; end if;
  if p_main and exists (select 1 from public.nl_fields where main) then raise exception 'The comp already exists.'; end if;
  insert into public.nl_fields (name, recipe, created_by, step, holder, holder_handle, lease_until, state, image, geometry, main)
  values (left(trim(p_name), 60), p_recipe, trim(p_handle), p_step, p_runner, trim(p_handle), now() + interval '90 seconds', p_state, p_image, p_geometry, coalesce(p_main, false))
  returning id into v_id;
  v_added := least(p_step, 2000000000)::integer;
  select o_state, o_prev, o_hash into v_sh, v_ph, v_h from public.nl_chain_next(v_id, p_state, p_step, null, v_added);
  insert into public.nl_checkpoints (field_id, step, steps_added, handle, latest_move, state_hash, prev_hash, hash)
  values (v_id, p_step, v_added, trim(p_handle), case when p_main then 'started the comp' else 'shared the field' end, v_sh, v_ph, v_h);
  return v_id;
end $$;

create or replace function public.nl_checkpoint(p_field uuid, p_runner uuid, p_steps_added integer, p_state text, p_image text, p_geometry text, p_thumb text, p_move text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_step bigint; v_handle text; v_last timestamptz; v_sh text; v_ph text; v_h text;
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
         lease_until = now() + interval '90 seconds', last_ck_at = now(), updated_at = now()
   where id = p_field
  returning step, holder_handle into v_step, v_handle;
  select o_state, o_prev, o_hash into v_sh, v_ph, v_h from public.nl_chain_next(p_field, p_state, v_step, null, p_steps_added);
  insert into public.nl_checkpoints (field_id, step, steps_added, handle, thumb, latest_move, state_hash, prev_hash, hash)
  values (p_field, v_step, p_steps_added, v_handle, p_thumb, left(p_move, 200), v_sh, v_ph, v_h);
  update public.nl_checkpoints set thumb = null
   where field_id = p_field and thumb is not null
     and id < (select min(id) from (select id from public.nl_checkpoints where field_id = p_field order by id desc limit 300) t);
  return true;
end $$;

create or replace function public.nl_layer_checkpoint(p_field uuid, p_idx integer, p_runner uuid, p_steps_added integer, p_state text, p_geometry text, p_image text, p_thumb text, p_move text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_last timestamptz; v_handle text; v_step bigint; v_sh text; v_ph text; v_h text;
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
  select o_state, o_prev, o_hash into v_sh, v_ph, v_h from public.nl_chain_next(p_field, p_state, v_step, p_idx, p_steps_added);
  insert into public.nl_checkpoints (field_id, step, steps_added, handle, thumb, latest_move, layer, state_hash, prev_hash, hash)
  values (p_field, v_step, p_steps_added, v_handle, p_thumb, left(p_move, 200), p_idx, v_sh, v_ph, v_h);
  update public.nl_checkpoints set thumb = null
   where field_id = p_field and thumb is not null
     and id < (select min(id) from (select id from public.nl_checkpoints where field_id = p_field order by id desc limit 300) t);
  return true;
end $$;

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
  insert into public.nl_bakes (field_id, step, latest, faces, chain_hash, chain_len)
  select p_field, greatest(0, p_step), left(coalesce(p_latest, ''), 200), p_faces, f.chain_head, f.chain_len from public.nl_fields f where f.id = p_field
  returning id into v_id;
  delete from public.nl_bakes b
   where b.field_id = p_field
     and b.id < (select x.id from public.nl_bakes x where x.field_id = p_field order by x.id desc offset 239 limit 1);
  return v_id;
end $$;

create or replace function public.nl_add_moment(p_field uuid, p_runner uuid, p_step bigint, p_score integer, p_kind text, p_caption text, p_who text, p_thumb text, p_image text, p_meta jsonb default '{}'::jsonb)
returns bigint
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
  if exists (select 1 from public.nl_moments where field_id = p_field and kind = p_kind and created_at > now() - interval '60 seconds') then return null; end if;
  insert into public.nl_moments (field_id, step, score, kind, caption, who, thumb, image, meta, chain_hash, chain_len)
  select p_field, greatest(0, p_step), greatest(0, p_score), p_kind, left(coalesce(p_caption, ''), 200), left(coalesce(p_who, ''), 120), p_thumb, p_image, coalesce(p_meta, '{}'::jsonb), f.chain_head, f.chain_len
    from public.nl_fields f where f.id = p_field
  returning id into v_id;
  delete from public.nl_moments m
   where m.field_id = p_field
     and m.id < (select x.id from public.nl_moments x where x.field_id = p_field order by x.id desc offset 239 limit 1);
  return v_id;
end $$;
