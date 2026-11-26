### 2026-11-26 · Suchith · Task 1.4: first end-to-end run
- Kiro ran a temporary script against local Supabase that signs in through the real Auth API and calls the app routes with the session cookie: 33 checks covering sign-in, invite, sign-up refusals, join, the onboarding guard and sign-out.
- It found a bug no earlier check could: the guard let unfinished users open the onboarding pages but blocked `/api/onboarding/*`, so nobody could finish onboarding. Fixed in `route-guard.ts`, and all 33 checks then passed.
- The same run found that the 1.4b migration re-creates the invite hook without the email check, so a valid code works with any email there. Reported, not fixed in this PR.
- Not covered: clicking through the forms in a real browser, and the hosted project. Kiro's first run used the wrong `invite_member` arguments, because the function had changed to take an email, and most early failures came from that.
