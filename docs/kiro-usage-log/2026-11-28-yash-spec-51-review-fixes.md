### 2026-11-28 · Yash · Spec for #51: Suchith's review fixes
- Suchith's review of #74 found that R2.10 put an info point beside "the role name" on the invite screen, which the screen cannot know: `invite_is_open` deliberately returns only true or false. Kiro changed it to a general "Your role" info point in both invite states, with no database change.
- Kiro rewrote the mascot row to match Yash's rule on #51 (not on any screen while the urgent notice shows), listed the allowed places, and stated the art's origin for the terms check. It added a decision row for the #51 additions and the cut order.
- It numbered that row OD-41, not the OD-40 Suchith suggested, because OD-40 is already used by the owner sign-up proposal on #38.
