# Owner sign-up stays off on the public demo

Decided by Yash on 2026-12-02 (R2.4, OD-40, OD-28). **Nishita still to confirm**, because OD-28 and R2.4 are hers. This answers #149, which proposed switching it on.

## Decision

The database switch (`owner_signup_settings()`) and `OWNER_SIGNUP_ENABLED` stay off on the hosted demo. Judges and visitors start from the seeded owner. Members still join only by invite link.

## Why

- **Unchecked accounts.** With the switch on, anyone can create an owner account and one care circle. Email confirmation is off and no email is sent (OD-28, OD-39), so the address is never checked, and one person can make many accounts.
- **No abuse protection.** There is no bot protection, only Supabase's built-in rate limits. These limits are still open in OD-40.
- **Stranger data stays.** `reset_demo()` deletes only the seeded demo circle, so anything a stranger enters stays in the project.
- **Only a warning line.** The sign-up page asks for made-up details only, and nothing enforces it.
- **OD-28's reason still holds.** Open sign-up would let strangers type real health details into a public demo. The product-safety rule that all data is fictional could not be kept.
- **R-12 would be wrong.** Risk R-12 in `design.md` says outsiders cannot create accounts. That stays true.

## What this means for open pull requests

- **#149** (switch on) is not merged.
- **#148** (the "Start a care circle" link) may merge. Its link shows only when `OWNER_SIGNUP_ENABLED` is `"true"`, so nothing changes on the demo.

## Still to choose

How judges see the owner setup from an empty start without open sign-up:

- **A second seeded owner with an empty circle.** It is wiped by `demo:reset`, needs no new sign-up rule and leaves nothing behind.
- **An owner sign-up code** in the submission text. The existing sign-up hook would check it, as it checks invite codes.

If the team later wants open sign-up instead, these come first: bot protection, a cleanup of non-demo circles after a few days, an update to R-12, and Nishita's approval of R2.4.
