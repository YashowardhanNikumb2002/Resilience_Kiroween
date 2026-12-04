-- Deny-by-default checks for the app schema (tasks 0.11 and 1.1, risk R-3). Checks `public`.
-- Add any new app schema to the lists.
begin;
select plan(9);

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public') and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '',
  'every table in public has row-level security on'
);

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public') and c.relkind in ('r', 'p') and not c.relforcerowsecurity),
  '',
  'every table in public forces row-level security (the table owner is checked too)'
);

-- Writes come only through functions (task 1.5), so the app roles hold no write rights on tables.
-- If a later task adds a direct write policy on purpose, list that table and right here.
select is(
  (select coalesce(string_agg(format('%s:%s:%s', g.grantee, g.table_name, g.privilege_type), ', '
                              order by g.grantee, g.table_name, g.privilege_type), '')
     from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.grantee in ('anon', 'authenticated')
      and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')),
  '',
  'anon and authenticated have no insert, update, delete or truncate rights in public'
);

select is(
  (select coalesce(string_agg(g.table_name, ', ' order by g.table_name), '')
     from information_schema.role_table_grants g
    where g.table_schema = 'public' and g.grantee = 'anon'),
  '',
  'anon has no rights on any table in public'
);

-- A view runs with its owner's rights unless it is security_invoker, which would skip the row-level
-- security of the tables under it (review on PR #10). Materialized views cannot have row-level
-- security at all.
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public') and c.relkind = 'v'
      and not coalesce('security_invoker=true' = any (c.reloptions), false)
      and not coalesce('security_invoker=on' = any (c.reloptions), false)),
  '',
  'every view in public is security_invoker'
);

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public') and c.relkind = 'm'),
  '',
  'there are no materialized views in public'
);

-- Column-level grants (`grant update (name) on ...`) do not show up in role_table_grants
-- (review on PR #22).
select is(
  (select coalesce(string_agg(distinct format('%s:%s:%s', g.grantee, g.table_name, g.privilege_type), ', '), '')
     from information_schema.role_column_grants g
    where g.table_schema = 'public'
      and g.grantee in ('anon', 'authenticated')
      and g.privilege_type in ('INSERT', 'UPDATE')),
  '',
  'anon and authenticated have no column-level insert or update rights in public'
);

-- A function signed-out visitors can run is an open door. Fails for any function in public that
-- anon can execute, including through the PUBLIC default (review on PR #22).
select is(
  (select coalesce(string_agg(p.oid::regprocedure::text, ', ' order by 1), '')
     from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and has_function_privilege('anon', p.oid, 'execute')
      -- The health check's ping (task 0.12) and the invite page's invite_is_open (task 1.5) are
      -- allowed exceptions. Matched by exact signature, so another function with the same name
      -- is not let through (review on #31).
      and p.oid not in ('public.health_ping()'::regprocedure,
                        'public.invite_is_open(text)'::regprocedure)
      -- The hosted project has Supabase's own `rls_auto_enable()` for the "automatic RLS"
      -- setting, which signed-out visitors may execute but cannot call (PostgreSQL refuses
      -- direct calls to event-trigger functions). Only that one function is skipped, matched by
      -- name, no arguments and its event_trigger result; it does not exist locally, so a
      -- regprocedure cast would fail here (reviews on #44).
      and not (p.proname = 'rls_auto_enable'
               and pg_get_function_identity_arguments(p.oid) = ''
               and pg_get_function_result(p.oid) = 'event_trigger')),
  '',
  'anon cannot execute any function in public except health_ping and invite_is_open (and the hosted rls_auto_enable)'
);

-- Signed-in users may call only the functions on this list (review on PR #22). Add a function
-- here in the same migration that grants it.
select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '')
     from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and has_function_privilege('authenticated', p.oid, 'execute')
      and p.proname not in (
        'is_member', 'has_role', 'shares_circle_with', 'can_read_history',
        'has_access', 'reads_whole_handoffs', 'set_member_access', 'member_access_of', 'handoff_sections_for',
        'invite_member', 'accept_invitation', 'cancel_invitation', 'invite_is_open', 'remove_member', 'change_role', 'save_consent',
        'save_person_profile', 'save_profile_field', 'set_profile_field_sharing',
        'save_clinician_instruction',
        'complete_onboarding_part', 'my_onboarding_complete', 'create_circle',
        'save_task_entry', 'save_routine_template',
        'save_shift', 'start_shift', 'shift_start_panel',
        'can_read_shift_tasks', 'set_shift_tasks', 'suggest_schedule_change', 'close_schedule_suggestion',
        -- Proposed task 2.13: requests to add a task.
        'request_plan_task', 'decide_plan_task_request',
        'owner_setup_progress', 'finish_owner_setup',
        'set_shift_prep', 'update_shift_prep', 'save_my_member_card', 'next_caregiver_card',
        'read_handoff', 'can_read_handoff', 'submitted_handoff_of_shift',
        'handoff_prefill', 'save_handoff_draft', 'submit_handoff',
        'handoff_summary', 'save_handoff_signoff', 'handoff_signoff',
        'add_handoff_addendum', 'mark_handoff_read', 'close_carried_over_item',
        'add_profile_note_from_handoff', 'decide_profile_note', 'shared_circle_ever',
        'bar_rules', 'save_bar_buttons', 'suggest_bar_tags', 'quick_log_observation', 'save_abc_observation',
        'evaluate_bar_flags', 'decide_bar_flag',
        'record_guidance_request',
        'progress_summary_counts',
        'guidance_consent', 'guidance_record_signals',
        'save_intake_section', 'submit_intake', 'confirm_intake_fields', 'intake_essentials_done',
        'save_my_availability',
        'feature_settings', 'add_clinician_recommendation', 'decide_clinician_recommendation',
        'link_guidance_tip',
        'can_read_trend_summaries', 'save_trend_summary'
      )),
  '',
  'signed-in users can execute only the listed functions in public'
);

select * from finish();
rollback;
