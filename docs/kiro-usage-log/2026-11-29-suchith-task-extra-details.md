### 2026-11-29 · suchith · Extra details on tasks, vibe coded and then written into the spec
- Asked Kiro in the IDE for an optional "Extra details" text box on tasks in every place a task is made, shown to everyone in the care circle. No spec covered it, so Kiro asked which screens, who sees it and the label first, then added it to `design.md` and as proposed task 2.7 in `tasks.md` (renumbered 2.11 on 2026-12-01).
- Kiro wrote one migration that redefines four database functions. A script copied each existing function and patched in only the new field, so the rest of each function stayed exactly as it was. A trigger refuses medication words in the details for every writer.
- Kiro found and fixed a bug on the way: the "Review the drafts" link checks treated a routine that was already on as still waiting.
- Checked with direct database calls and the existing database tests (353 passed). Not checked in a browser.
