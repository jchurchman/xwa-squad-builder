# TypeScript (client)

- [client/tsconfig.json](../../client/tsconfig.json) turns on `strict` plus
  `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`,
  `verbatimModuleSyntax`, and `isolatedModules`. Indexing an array or record gives `T | undefined`,
  so narrow or guard the result. Import types with `import type`.
- [client/eslint.config.js](../../client/eslint.config.js) uses typescript-eslint's `strict`
  preset. To drop a key without `delete`, destructure it out:
  `const { [key]: _, ...rest } = record;`.
- No `any`. Use `unknown` when a type is genuinely uncertain.
- Interfaces for object shapes; `type` aliases for unions, intersections, and utility types.
- Avoid non-null assertions (`!`) unless surrounding logic guarantees the value.
- Do not use TS `enum` or string-literal unions for fixed sets. Use a `const` object plus a
  `ValueOf` type (from `@/types/utility`):

  ```ts
  export const POINTS_VERSION_STATUS = {
    DRAFT: 'draft',
    TESTING: 'testing',
    PUBLISHED: 'published',
  } as const;

  export type PointsVersionStatus = ValueOf<typeof POINTS_VERSION_STATUS>;
  ```

- Types used by more than one module live in `client/src/types/`.
- The `@/` alias maps to `client/src` (see [general.md](general.md) for import rules). It is
  defined in [client/vite.config.ts](../../client/vite.config.ts) and
  [client/tsconfig.json](../../client/tsconfig.json). Keep the ESLint import-sort groups in
  [client/eslint.config.js](../../client/eslint.config.js) in step when aliases change.
