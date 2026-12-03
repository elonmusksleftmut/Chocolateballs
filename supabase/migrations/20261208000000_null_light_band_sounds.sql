-- The band's sounds, pooled too: for each instrument's family of sound (e.g. "lead:soft keys"), each bus's effects chain
-- ("chain:keys") and each drum kit ("kit:dusty"), the best version any band has evolved, with its score. A band takes
-- the pool's best when it moves to a family, and hands in what it has evolved every eight bars. A version replaces the
-- pool's only if it scores higher than the pool's, less 0.05 for each day the pool's has gone unbeaten, so the pool keeps
-- moving. The bands check every version they take (each value is clamped to its range there), so here it's only sizes.
alter table public.nl_band_brain add column sounds jsonb not null default '{}'::jsonb;

create or replace function public.nl_band_brain()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('mel', mel, 'drum', drum, 'ill', ill, 'bar', bar, 'n', n, 'sounds', sounds) from public.nl_band_brain where id = 1
$$;
revoke all on function public.nl_band_brain() from public;
grant execute on function public.nl_band_brain() to anon, authenticated;

drop function if exists public.nl_band_learn(real[], real[], real[], bigint);
create or replace function public.nl_band_learn(p_mel real[], p_drum real[], p_ill real[], p_bar bigint, p_sounds jsonb default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.nl_band_brain; v_n int; v_s float8; i int; j int; src real[]; dst real[]; k text; v jsonb; old jsonb; nf float8; v_of float8; cnt int := 0;
begin
  select * into b from public.nl_band_brain where id = 1 for update;
  if b.updated_at > now() - interval '2 seconds' then return public.nl_band_brain(); end if;
  foreach v_n in array array[12, 8] loop
    src := case when v_n = 12 then p_mel else p_drum end; dst := case when v_n = 12 then b.mel else b.drum end;
    if src is not null then
      if coalesce(array_length(src, 1), 0) <> v_n * v_n then raise exception 'Bad table.'; end if;
      if exists (select 1 from unnest(src) x where x is null or x <> x or x < 0 or x > 1000) then raise exception 'Bad table.'; end if;
      for i in 0 .. v_n - 1 loop
        v_s := 0; for j in 1 .. v_n loop v_s := v_s + src[i * v_n + j]; end loop;
        if v_s > 0 then for j in 1 .. v_n loop dst[i * v_n + j] := (0.97 * dst[i * v_n + j] + 0.03 * 16 * src[i * v_n + j] / v_s)::real; end loop; end if;
      end loop;
      if v_n = 12 then b.mel := dst; else b.drum := dst; end if;
    end if;
  end loop;
  if p_ill is not null then
    if coalesce(array_length(p_ill, 1), 0) <> 36 then raise exception 'Bad counts.'; end if;
    for i in 1 .. 36 loop b.ill[i] := b.ill[i] + greatest(0, least(30, coalesce(nullif(p_ill[i], 'NaN'), 0))); end loop;
  end if;
  if p_bar is not null and p_bar > b.bar then b.bar := least(p_bar, b.bar + 64); end if;
  if p_sounds is not null and jsonb_typeof(p_sounds) = 'object' and octet_length(p_sounds::text) <= 40000 then
    for k, v in select * from jsonb_each(p_sounds) loop
      cnt := cnt + 1; exit when cnt > 64;
      continue when k !~ '^[a-z0-9: ]{1,32}$' or jsonb_typeof(v) <> 'object' or jsonb_typeof(v->'f') is distinct from 'number'
        or jsonb_typeof(v->'g') is distinct from 'object' or octet_length((v->'g')::text) > 3000;
      nf := (v->>'f')::float8; continue when nf is null or nf <> nf or nf < -50 or nf > 50;
      old := b.sounds->k;
      v_of := case when old is null then null else (old->>'f')::float8 - 0.05 * extract(epoch from now() - to_timestamp(coalesce((old->>'t')::float8, 0))) / 86400 end;
      continue when v_of is not null and nf <= v_of;
      continue when old is null and octet_length(b.sounds::text) > 60000;
      b.sounds := jsonb_set(b.sounds, array[k], jsonb_build_object('f', nf, 'g', v->'g', 't', floor(extract(epoch from now()))));
    end loop;
  end if;
  update public.nl_band_brain set mel = b.mel, drum = b.drum, ill = b.ill, bar = b.bar, sounds = b.sounds, n = b.n + 1, updated_at = now() where id = 1;
  return public.nl_band_brain();
end $$;
revoke all on function public.nl_band_learn(real[], real[], real[], bigint, jsonb) from public;
grant execute on function public.nl_band_learn(real[], real[], real[], bigint, jsonb) to anon, authenticated;
