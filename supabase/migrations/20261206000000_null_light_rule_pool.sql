-- Rule peaks pooled across every shared field: when a field goes backwards past its peak, the rule sets its layers were
-- running are noted with that peak. Each field's peaks are measured against its own average (fields differ in size), so
-- the pool says how well a rule set does relative to the field it ran in.

create table public.nl_rule_peaks (
  id         bigint generated always as identity primary key,
  field_id   uuid not null references public.nl_fields(id) on delete cascade,
  space      text not null check (space in ('2d', '3d')),
  combo      text not null,
  peak       integer not null,
  created_at timestamptz not null default now()
);
create index nl_rule_peaks_space_idx on public.nl_rule_peaks (space, combo);
create index nl_rule_peaks_field_idx on public.nl_rule_peaks (field_id, id desc);
alter table public.nl_rule_peaks enable row level security;
revoke all on public.nl_rule_peaks from anon, authenticated;

create or replace function public.nl_add_rule_peak(p_field uuid, p_runner uuid, p_space text, p_combos text[], p_peak integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if p_space not in ('2d', '3d') then raise exception 'Bad space.'; end if;
  if p_peak is null or p_peak < 1 or p_peak > 100000000 then raise exception 'Peak is out of range.'; end if;
  if p_combos is null or coalesce(array_length(p_combos, 1), 0) not between 1 and 8 then raise exception 'Bad rules.'; end if;
  if exists (select 1 from unnest(p_combos) c where c !~ '^[a-z0-9_-]{1,24}\|[a-z0-9_-]{1,24}\|[a-z0-9_-]{1,24}$') then raise exception 'Bad rules.'; end if;
  if not exists (select 1 from public.nl_layers where field_id = p_field and holder = p_runner and lease_until > now())
     and not exists (select 1 from public.nl_fields where id = p_field and holder = p_runner and lease_until > now()) then
    raise exception 'Only someone running this field can note a peak.';
  end if;
  if exists (select 1 from public.nl_rule_peaks where field_id = p_field and created_at > now() - interval '60 seconds') then return 0; end if;
  insert into public.nl_rule_peaks (field_id, space, combo, peak)
  select p_field, p_space, c, p_peak from (select distinct unnest(p_combos) c) t;
  get diagnostics v_n = row_count;
  delete from public.nl_rule_peaks r where r.id < (select x.id from public.nl_rule_peaks x order by x.id desc offset 19999 limit 1);
  return v_n;
end $$;
revoke all on function public.nl_add_rule_peak(uuid, uuid, text, text[], integer) from public;
grant execute on function public.nl_add_rule_peak(uuid, uuid, text, text[], integer) to anon, authenticated;

-- each rule set: how many peaks it has, and its average peak as a share of its field's average peak (1 = average)
create or replace function public.nl_rule_pool(p_space text)
returns table (combo text, n bigint, score real)
language sql stable security definer set search_path = '' as $$
  with f as (
    select field_id, avg(peak)::float8 m from public.nl_rule_peaks where space = p_space group by field_id having count(*) >= 2
  )
  select r.combo, count(*), avg(r.peak / f.m)::real
    from public.nl_rule_peaks r join f on f.field_id = r.field_id
   where r.space = p_space
   group by r.combo
   order by count(*) desc
   limit 600
$$;
revoke all on function public.nl_rule_pool(text) from public;
grant execute on function public.nl_rule_pool(text) to anon, authenticated;

-- the chain's next link is made only inside the checkpoint functions; nobody calls it directly
revoke execute on function public.nl_chain_next(uuid, text, bigint, integer, bigint) from anon, authenticated, public;
