### 2026-11-27 · Suchith · shadcn/ui spike on its own branch

- Asked Kiro whether shadcn/ui fits our stack, then chose a small spike on `spike/shadcn-ui` over adopting it across the app. The spike adds Button and Dialog only, with a dev-only preview at `/dev/shadcn`.
- `shadcn init` replaced our `--muted`, `--primary`, `--accent` and `--border` tokens with neutral grays and added Geist. Kiro reverted this, and edited the two copied components to use our tokens and 44 px sizes. The token unit test caught a first attempt that aliased shadcn names in `@theme`.
- The CLI also wrote `import { cn } from "cn"`, which is an unrelated npm package. Kiro replaced it with `clsx` and `tailwind-merge` in `src/lib/utils.ts`.
- Lint, typecheck, tests (83) and build pass on Next 16.4.6, React 19.3.0 and Tailwind 4.3.3. No screen was checked in a browser yet, and the adopt decision is still open.
