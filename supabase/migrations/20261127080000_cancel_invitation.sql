-- Task 1.5 follow-up: the owner can cancel one open invite (the owner's screen shows a Cancel
-- button on each open invite link).
--
-- * `cancel_invitation(p_invitation_id)` sets `cancelled_at` on an invite that is not yet used or
--   cancelled. The sign-up hook and `accept_invitation()` already refuse cancelled invites.
-- * A missing invite and an invite in another circle give the same refusal (E-3).
-- * An invite that is already used or cancelled gets its own plain message. Only an owner of that
--   circle reaches this point, so it tells them nothing they cannot already read.
-- * The audit trigger now also fires when `cancelled_at` is set, with a new action
--   `invite_cancelled`. `remove_member()` cancels a removed member's open invites too, so those
--   now leave an entry as well. Metadata holds the role only, never the code or an email.
alter type public.audit_action add value if not exists 'invite_cancelled';

create or replace function public.audit_invitations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit(new.circle_id, 'member_invited', 'invitations', new.id,
      jsonb_build_object('role', new.role), new.invited_by);
  else
    if old.accepted_at is null and new.accepted_at is not null then
      perform public.write_audit(new.circle_id, 'invite_accepted', 'invitations', new.id,
        jsonb_build_object('role', new.role, 'accepted_by', new.accepted_by), new.accepted_by);
    end if;
    if old.cancelled_at is null and new.cancelled_at is not null then
      perform public.write_audit(new.circle_id, 'invite_cancelled', 'invitations', new.id,
        jsonb_build_object('role', new.role));
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.audit_invitations() from public, anon, authenticated;

drop trigger audit_invitations on public.invitations;
create trigger audit_invitations
  after insert or update of accepted_at, cancelled_at on public.invitations
  for each row execute function public.audit_invitations();

create function public.cancel_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invitations%rowtype;
begin
  select * into v_inv from public.invitations where id = p_invitation_id for update;
  if (select auth.uid()) is null
     or not found
     or not public.has_role(v_inv.circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_invite');
  end if;
  if v_inv.accepted_at is not null or v_inv.cancelled_at is not null then
    raise exception 'This invite link was already used or cancelled.'
      using errcode = '22023', hint = 'invite_not_open';
  end if;
  update public.invitations set cancelled_at = now() where id = p_invitation_id;
end;
$$;
revoke all on function public.cancel_invitation(uuid) from public, anon;
grant execute on function public.cancel_invitation(uuid) to authenticated;
