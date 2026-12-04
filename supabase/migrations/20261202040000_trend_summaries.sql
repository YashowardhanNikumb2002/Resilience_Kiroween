-- Task 5.3 (OD-46, R8.14 to R8.21): the cache of AI week summaries (design "AI week summary",
-- step 9).
--
-- * trend_summaries: one validated model output per circle, period and facts_hash. facts_hash is
--   a SHA-256 (hex) of what was sent, the model id and the prompt version, made by the server. A
--   new model call happens only when it changes. `output` holds the validated text with the
--   placeholders {person} and {task:<key>}, never a name: the server fills names in after
--   reading. It is labeled AI-generated on screen and is never shown as Recorded.
-- * Read: the owner, and a family caregiver the owner switched on "Can see trends" for. Never a
--   professional helper (R8.21: helpers keep the counts view), and never anyone outside the
--   circle. Deny by default.
-- * Write: only through save_trend_summary(), called by the server as the signed-in viewer. It
--   checks the same rule as the read, and that the circle's current consent allows AI
--   assistance (R2.6). The server validates every row again when it reads it, so a row is never
--   trusted output. Older rows of the same circle and period are removed on write.
-- * No audit entry: a cache row is not a care record and changes nothing in the plan or profile.
--
-- Push after 20261202030000 (the latest migration on main on 2026-12-03). Needs has_access() (20261201011000).
create table public.trend_summaries (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  facts_hash text not null check (facts_hash ~ '^[0-9a-f]{64}$'),
  output jsonb not null check (jsonb_typeof(output) = 'object' and octet_length(output::text) <= 32768),
  ai_model_id text not null check (ai_model_id ~ '^[A-Za-z0-9._:-]{1,100}$'),
  created_at timestamptz not null default now(),
  constraint trend_summaries_period check (period_end >= period_start and period_end - period_start <= 92),
  constraint trend_summaries_one_per_hash unique (circle_id, period_start, period_end, facts_hash)
);
create index trend_summaries_by_circle on public.trend_summaries (circle_id, period_end desc);

-- The read rule, in one place for the policy and the writer.
create function public.can_read_trend_summaries(p_circle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and public.has_access(p_circle_id, 'trends');
$$;
revoke all on function public.can_read_trend_summaries(uuid) from public, anon;
grant execute on function public.can_read_trend_summaries(uuid) to authenticated;

create function public.save_trend_summary(
  p_circle_id uuid,
  p_period_start date,
  p_period_end date,
  p_facts_hash text,
  p_output jsonb,
  p_ai_model_id text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_circle_id is null or not public.can_read_trend_summaries(p_circle_id) then
    perform public.access_denied('cannot_see_trends');
  end if;
  if not coalesce((
    select c.allow_ai_assistance from public.consents c
     where c.circle_id = p_circle_id and c.revoked_at is null
     order by c.created_at desc limit 1), false) then
    perform public.access_denied('ai_not_allowed');
  end if;
  if p_period_start is null or p_period_end is null or p_period_end < p_period_start
     or p_period_end - p_period_start > 92 then
    raise exception 'Choose a period of up to 93 days.' using errcode = '22023', hint = 'period_invalid';
  end if;
  if p_facts_hash is null or p_facts_hash !~ '^[0-9a-f]{64}$'
     or p_ai_model_id is null or p_ai_model_id !~ '^[A-Za-z0-9._:-]{1,100}$'
     or p_output is null or jsonb_typeof(p_output) <> 'object' or octet_length(p_output::text) > 32768 then
    raise exception 'The summary could not be saved.' using errcode = '22023', hint = 'summary_invalid';
  end if;
  delete from public.trend_summaries
   where circle_id = p_circle_id and period_start = p_period_start and period_end = p_period_end
     and facts_hash <> p_facts_hash;
  insert into public.trend_summaries (circle_id, period_start, period_end, facts_hash, output, ai_model_id)
  values (p_circle_id, p_period_start, p_period_end, p_facts_hash, p_output, p_ai_model_id)
  on conflict (circle_id, period_start, period_end, facts_hash)
  do update set output = excluded.output, ai_model_id = excluded.ai_model_id, created_at = now();
end;
$$;
revoke all on function public.save_trend_summary(uuid, date, date, text, jsonb, text) from public, anon;
grant execute on function public.save_trend_summary(uuid, date, date, text, jsonb, text) to authenticated;

-- Access. Deny by default; writes only through save_trend_summary().
revoke all on public.trend_summaries from public, anon, authenticated;
grant select on public.trend_summaries to authenticated;
alter table public.trend_summaries enable row level security;
alter table public.trend_summaries force row level security;
create policy trend_summaries_select on public.trend_summaries for select to authenticated using (
  (select public.can_read_trend_summaries(circle_id))
);
