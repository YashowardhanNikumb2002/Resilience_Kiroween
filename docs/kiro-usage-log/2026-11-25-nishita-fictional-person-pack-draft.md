### 2026-11-25 · Nishita · Draft of the fictional person pack
- Nishita chose in OD-7 to have Kiro draft the fictional person and edit it herself. Kiro read the seed structure in the design, the task for the pack, and the wording scanner (`scripts/lib/wording.mjs`), then wrote `docs/review/persona-pack-draft.md`: four demo logins, ten tasks, a week of history, one handoff, the intake answers and a starter situations list.
- Kiro ran the scanner's 46 rules over its own text with a small Python script, because Node is not installed on Nishita's computer. No hits. This does not replace the real CI run.
- Two mistakes caught on re-reading: weekday-only shifts would put people on days they do not work, and the handoff mentioned a greeting that happens after it is submitted. Both fixed.
- Kiro flagged that the bank errand echoes Nishita's own family story and left the keep-or-change choice to her.
