# src/components: screens' building blocks

Owner: Suchith. Shared interface parts such as `AppShell`, `EscalationNotice`, `InfoPoint`, task cards and forms.

- Text people read comes from `src/content/standard-texts.ts`, never typed inline (`npm run texts:report` checks).
- Do not import from `src/server`. If a component needs data, the page (a server component) fetches it and passes it down.
- Use the colour tokens, never raw colour values (task 0.5).
