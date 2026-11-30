-- The Comp: one permanent shared field that every visitor picks up from where the last session ended.
-- Leases are shorter (90 seconds) so a closed tab hands the Comp on quickly, and old checkpoint
-- thumbnails are trimmed so the session history stays small.

alter table public.nl_fields add column main boolean not null default false;
create unique index nl_fields_one_main on public.nl_fields (main) where main;
grant select (main) on public.nl_fields to anon, authenticated;

drop function public.nl_create_field(text, jsonb, text, uuid, text, text, text, bigint);
create function public.nl_create_field(
  p_name text, p_recipe jsonb, p_handle text, p_runner uuid, p_state text, p_image text, p_geometry text, p_step bigint, p_main boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select count(*) from public.nl_fields) >= 500 then raise exception 'The shared field limit (500) is reached.'; end if;
  if char_length(coalesce(trim(p_handle), '')) not between 1 and 32 then raise exception 'Name must be 1 to 32 characters.'; end if;
  if octet_length(coalesce(p_state, '')) > 9000000 or octet_length(coalesce(p_image, '')) > 4000000 or octet_length(coalesce(p_geometry, '')) > 6000000 then raise exception 'Field is too large to share.'; end if;
  if p_step < 0 or p_step > 50000000 then raise exception 'Step count is out of range.'; end if;
  if p_main and exists (select 1 from public.nl_fields where main) then raise exception 'The comp already exists.'; end if;
  insert into public.nl_fields (name, recipe, created_by, step, holder, holder_handle, lease_until, state, image, geometry, main)
  values (left(trim(p_name), 60), p_recipe, trim(p_handle), p_step, p_runner, trim(p_handle), now() + interval '90 seconds', p_state, p_image, p_geometry, coalesce(p_main, false))
  returning id into v_id;
  insert into public.nl_checkpoints (field_id, step, steps_added, handle, latest_move)
  values (v_id, p_step, least(p_step, 2000000000)::integer, trim(p_handle), case when p_main then 'started the comp' else 'shared the field' end);
  return v_id;
end $$;

create or replace function public.nl_claim(p_field uuid, p_runner uuid, p_handle text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ok boolean := false; v_row public.nl_fields;
begin
  if char_length(coalesce(trim(p_handle), '')) not between 1 and 32 then raise exception 'Name must be 1 to 32 characters.'; end if;
  update public.nl_fields
     set holder = p_runner, holder_handle = trim(p_handle), lease_until = now() + interval '90 seconds', last_ck_at = now()
   where id = p_field and (holder is null or holder = p_runner or lease_until is null or lease_until < now())
  returning true into v_ok;
  select * into v_row from public.nl_fields where id = p_field;
  return jsonb_build_object('ok', coalesce(v_ok, false), 'holder', v_row.holder_handle, 'lease_until', v_row.lease_until);
end $$;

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
         lease_until = now() + interval '90 seconds', last_ck_at = now(), updated_at = now()
   where id = p_field
  returning step, holder_handle into v_step, v_handle;
  insert into public.nl_checkpoints (field_id, step, steps_added, handle, thumb, latest_move)
  values (p_field, v_step, p_steps_added, v_handle, p_thumb, left(p_move, 200));
  -- keep thumbnails for the latest 300 checkpoints of each field
  update public.nl_checkpoints set thumb = null
   where field_id = p_field and thumb is not null
     and id < (select min(id) from (select id from public.nl_checkpoints where field_id = p_field order by id desc limit 300) t);
  return true;
end $$;

revoke all on function public.nl_create_field(text, jsonb, text, uuid, text, text, text, bigint, boolean) from public;
grant execute on function public.nl_create_field(text, jsonb, text, uuid, text, text, text, bigint, boolean) to anon, authenticated;
