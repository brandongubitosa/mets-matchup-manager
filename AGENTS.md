# Checks

Run the cheapest check that covers the change:

- `npm run test:changed` after an edit: only tests that reach uncommitted files.
- `npm run typecheck` instead of `npx tsc --noEmit`: same result, and repeat runs are much faster.
  `main` has 3 known errors (`FieldingProjectionMini.tsx`, `mlbApi.ts`); add no new ones.
- `npm test` once before pushing.
- `npx expo export --platform web` only when bundling, imports or assets change. Vercel builds every push.

Group commits into one push. Each push starts a Vercel build and a CodeRabbit review, which is rate limited per hour.
