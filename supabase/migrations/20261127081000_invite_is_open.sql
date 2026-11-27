-- Task 1.5 follow-up: the invite page shows "Page not found" when the link cannot work.
--
-- `invite_is_open(p_code)` answers one question for a signed-out visitor: is this link still
-- usable? It returns only true or false, so it tells a caller nothing about who was invited, to
-- which circle, or why a link is closed. Codes are about 244 random bits, so the answer cannot be
-- used to find a code by guessing, and only a hash of a code is stored.
--
-- A link is open when it exists, was not used, not cancelled, has not expired, and the person who
-- sent it is still an active owner (the same rules as `accept_invitation()`). A link whose account
-- was created but whose joining failed (claimed, not accepted) stays open, so that person can
-- still sign in and join. The email match is not checked here: the page cannot know the email, and
-- the sign-up hook and `accept_invitation()` still check it.
--
-- This is the one function besides `health_ping()` that signed-out visitors may call.
create function public.invite_is_open(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.invitations i
    where i.code_hash = encode(sha256(convert_to(coalesce(p_code, ''), 'UTF8')), 'hex')
      and i.accepted_at is null
      and i.cancelled_at is null
      and i.expires_at > now()
      and exists (
        select 1 from public.memberships m
        where m.circle_id = i.circle_id
          and m.user_id = i.invited_by
          and m.removed_at is null
          and m.role = 'owner'
      )
  );
$$;
revoke all on function public.invite_is_open(text) from public;
grant execute on function public.invite_is_open(text) to anon, authenticated;
