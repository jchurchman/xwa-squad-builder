# General conventions

## Principles

- Prefer pure functions. A function is pure if any call to it could be replaced by its return
  value without changing what the program does.
- Do not mutate arguments or shared state; return new values. Exception: Redux Toolkit reducers
  in `client/src/state/slices/` may write to `state`, because Immer turns those writes into a
  new value.
- Keep side effects (I/O, dispatch, mutation) in a thin outer layer such as event handlers,
  hooks, and API calls. Do the computing in pure functions that take their inputs as arguments
  instead of reading module state.
- A function's name must describe everything it does. If describing it takes "and", split it.
- Extract magic strings and magic numbers into named constants. Constants direct logic and
  normalize values; text players read goes in `client/src/strings/`, not in constants.
- Values used in URLs must be URL-safe, e.g. `rebel-alliance`, not `Rebel Alliance`.
- Client ESLint enforces `complexity` (max 10), `max-depth` (max 3), and `no-nested-ternary`.
  Fix a violation by extracting a named function or returning early, not by disabling the rule.
- Do not use index barrel files. Import the file that defines what you need.
- Client imports from another folder go through the `@/` alias for `client/src`, e.g.
  `@/components/Layout/Layout`. Only same-folder imports are relative
  (`./ShipForm.module.scss`); ESLint rejects `../` and `src/` imports.
- Exported code (constants, types, functions, hooks, components) lives in the nearest folder its
  users share. Moving it never merges files:
  - A small export (constant, type, helper) used by one file lives in that file. If it sits in a
    shared home such as `client/src/constants.ts`, move it into its user.
  - A component or hook used by one file keeps its own file (one component per file, per
    [react.md](react.md)). If it sits in a shared home such as `hooks/` or `components/`, move it
    into its user's folder.
  - Anything used by two or more files lives in the nearest folder its users share. The client
    keeps its shared homes at the top of `client/src`: `constants.ts`, `types/`, `hooks/`, and
    `components/`. In practice, shared code moves there.

## Comments

- Code should explain itself. A comment earns its place only when it carries something the code
  cannot. When code needs a comment to be understood, rename or extract until it does not.
- Doc comments (`/** … */` in TypeScript, Go doc comments) stay when they carry a contract the
  signature cannot: units, invariants, domain meaning, or why a caller should care. One that only
  restates the name is noise; delete it.
- Decisions and their reasons go in [architecture.md](../architecture.md), not in comments.
- Workarounds and "TODO" notes become issues, not comments.
- Client ESLint (`local/no-non-doc-comments`) rejects every comment except `/** … */` doc comments
  and tool directives (`eslint-disable…`, `@ts-expect-error`, triple-slash references). Comments
  recorded in `client/eslint-suppressions.json` predate the rule; they can only be removed.

## Naming

- Types, interfaces, and components: `PascalCase`
- Functions and variables: `camelCase`
- Constants: `SCREAMING_SNAKE_CASE`, including the keys of enum-like objects (Go differs; see
  [go.md](go.md))
- Function prefixes:
  - `get…` reads a value from an object or payload, e.g. `getPilotCost`
  - `aToB` transforms one shape into another, e.g. `pilotToSelectOption`
  - `make…` is a factory that returns a function or configured instance
  - `create…` builds a new object, e.g. initial state or merged arguments
  - `select…` is a Redux selector
- `get…` and `select…` functions only read. They never write, dispatch, or fetch.
