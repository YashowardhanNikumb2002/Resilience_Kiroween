### 2026-11-26 · Suchith · Owner sign-up screen (OD-40, screen only)
- Suchith asked Kiro to start the owner sign-up page. Kiro read the specs first and found it conflicts with OD-28 and OD-39 (seeded owners, invite-only sign-up), and that OD-40 is still a P1 proposal waiting for Nishita. It stopped and asked instead of building.
- Suchith chose the narrow option: screen only. Kiro added `/sign-up`, `OwnerSignUpForm` (first name, last name, email, password, confirm password) and draft labels in `ui-labels.ts`, reusing `TextField` and the password rule from the invite form.
- The form validates and keeps typed text, but creates no account or circle and sends nothing. The route is not in the proxy's public list and is not linked, so signed-out visitors go to sign-in.
- Worked: checking the spec first avoided building something the team had decided against. Nothing tested in a browser yet.
