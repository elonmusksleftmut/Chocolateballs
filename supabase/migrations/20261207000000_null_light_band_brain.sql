-- What every band has learnt, pooled into one row shared by every field and everyone: the melody damper's and the drum
-- damper's habits (how often each choice followed each other), the bar the band's journey has reached, and how often
-- each pair of colours has met in Illusion (the more a pair meets, the more exceptions its rule grows).
create table public.nl_band_brain (
  id         smallint primary key default 1 check (id = 1),
  mel        real[] not null default array_fill(1::real, array[144]),
  drum       real[] not null default array_fill(1::real, array[64]),
  ill        real[] not null default array_fill(0::real, array[36]),
  bar        bigint not null default 0,
  n          bigint not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.nl_band_brain (id) values (1);
alter table public.nl_band_brain enable row level security;
revoke all on public.nl_band_brain from anon, authenticated;

create or replace function public.nl_band_brain()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('mel', mel, 'drum', drum, 'ill', ill, 'bar', bar, 'n', n) from public.nl_band_brain where id = 1
$$;
revoke all on function public.nl_band_brain() from public;
grant execute on function public.nl_band_brain() to anon, authenticated;

-- a band hands in its habits: each row is taken as proportions and blended in at 3%, so no one band (or spammer) can
-- move the pool far, and every row's total stays near 16. Colour meetings add at most 30 a pair a call. The bar only
-- moves forward, at most 64 bars a call. At most one learning call every two seconds counts; the pool comes back anyway.
create or replace function public.nl_band_learn(p_mel real[], p_drum real[], p_ill real[], p_bar bigint)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.nl_band_brain; v_n int; v_s float8; i int; j int; src real[]; dst real[];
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
  update public.nl_band_brain set mel = b.mel, drum = b.drum, ill = b.ill, bar = b.bar, n = b.n + 1, updated_at = now() where id = 1;
  return public.nl_band_brain();
end $$;
revoke all on function public.nl_band_learn(real[], real[], real[], bigint) from public;
grant execute on function public.nl_band_learn(real[], real[], real[], bigint) to anon, authenticated;
