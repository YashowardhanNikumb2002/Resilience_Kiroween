### 2026-11-27 · Yash · A medication task never has a due time
- After Suchith's review of the seed (#53), Yash decided a medication task can never have a set time, so the app never suggests when to give a medicine (S-4). Kiro put the rule on `task_definitions` as a trigger with a clear hint and a CHECK as the backstop, so it holds for every writer, not only the seed.
- Suchith's review of #68 showed the CHECK could make the migration fail on old rows. Kiro added it NOT VALID instead of clearing times by itself, because changing a care plan needs a person, and ran the check query on hosted and local before the push (0 rows each).
- The tests first depended on a "Lunch" task in another test's fixture. Kiro moved them to their own routine.
