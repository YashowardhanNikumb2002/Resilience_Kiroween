-- Proposed task 2.13 (R4.19 proposed): a request to add a task is audited when it is sent and
-- when the owner decides it. In their own migration, because PostgreSQL does not allow a new
-- enum value to be used in the same transaction that adds it.
alter type public.audit_action add value if not exists 'plan_task_requested';
alter type public.audit_action add value if not exists 'plan_task_request_decided';
