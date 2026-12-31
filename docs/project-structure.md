# Project structure

## Status

| Path       | State                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| `client/`  | Active. React app; kept through the rewrite.                                                              |
| `backend/` | Active. Go server and card import. Serves ships, pilots, upgrades, and points versions (AMG only so far). |
| `proto/`   | Active. Connect RPC API definitions. Generated code lives in `backend/gen/` and `client/src/gen/`.        |
| `docs/`    | Architecture decisions and open questions for XWA.                                                        |

## Stack

- **Client:** React, TypeScript, Vite, antd, Redux Toolkit + RTK Query, react-router, SCSS
  modules.
- **Backend:** Go, SQLite (pure-Go `modernc.org/sqlite` driver). Discord OAuth is planned.
- **API:** Connect RPC (connect-go v2, connect-web). Protobuf definitions in `proto/` generate both
  the Go server code and the TypeScript types the client uses.
- **Card definitions:** the [jchurchman/xwing-data2](https://github.com/jchurchman/xwing-data2) fork,
  keyed by [XWS](https://github.com/elistevens/xws-spec) IDs. `backend/cards.version` pins the
  commit to import.
- **XWA points:** [eirikmun/xwing-points](https://github.com/eirikmun/xwing-points), XWA's points
  repository. `backend/points.version` pins the commit to import.

## Layout

```text
Makefile             task runner for both sides (make dev, make test, ...)
lefthook.yml         git hooks (pre-push lint and format checks)
.github/workflows/   CI: lint, format, type, and test checks on pull requests and main
client/              React app; owns the npm packages and the ESLint, Prettier, and TS configs
  src/
    api/             Connect client for the backend
    assets/          fonts and images
    components/      UI components (shared ones at top level, others nested by feature)
    gen/             generated from proto/; do not edit
    hooks/           custom hooks used by more than one component
    state/           Redux store
      slices/        state slices and the RTK Query API slice
      selectors/     selectors
    types/           client-side TypeScript types
backend/             Go server
  cards.version      pinned commit of the card data fork
  points.version     pinned commit of XWA's points repository
  cmd/server/        API server; also serves the built client
  cmd/importcards/   card data and points import
  gen/               generated from proto/; do not edit
  internal/          carddata (read the fork), xwapoints (read XWA's points), store (SQLite),
                     cardservice and pointsservice (API handlers), spa (serves the built client)
proto/               Connect RPC API definitions (buf.yaml, buf.gen.yaml at the repo root)
docs/                architecture decisions, open questions, conventions
```
