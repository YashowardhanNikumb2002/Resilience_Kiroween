### 2026-11-27 · Suchith · Restyle the screens from tasks 1.4 to 1.6

- Asked Kiro to apply the spike's look (purple tints, rounded cards, shadcn Button) to the screens of tasks 1.4, 1.4b, 1.5 and 1.6. Those lived on three unmerged branches, so Kiro made `ui/restyle-1-4-to-1-6`, merged them in and fixed two conflicts in `supabase/tests/01_rls_enabled.test.sql`.
- Kiro converted 31 buttons with a script, then fixed what the script missed by hand (sign-out, show password, link-styled buttons). No wording changed.
- Kiro took headless Chrome screenshots of sign-in, sign-up, the invite page and not-found. The signed-in screens (more, members, consent, audit, profile) were not looked at, because they need a login.
