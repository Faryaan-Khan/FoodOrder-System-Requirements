# Web front end

React 19 + TypeScript + Vite. The whole system runs in the browser and is
served as static files from GitHub Pages (NFR09, ADR-0002).

## Commands

| Command             | What it does                                                                  |
| ------------------- | ----------------------------------------------------------------------------- |
| `npm ci`            | Install exact dependency versions from `package-lock.json`                    |
| `npm run dev`       | Start the dev server on http://localhost:5173                                 |
| `npm run lint`      | ESLint (including accessibility rules) and Prettier check                     |
| `npm run typecheck` | TypeScript in strict mode, app and tooling                                    |
| `npm test`          | Unit and component tests with Vitest                                          |
| `npm run build`     | Production build to `dist/`, plus `dist/404.html` so deep links load on Pages |
| `npm run format`    | Rewrite files with Prettier                                                   |

Set `VITE_BASE_PATH=/foodorder-system-requirements/` when building for Pages.

## Layout

```
src/
  app/        shell, routes, engine provider
  screens/    one file per screen, loaded on demand
  motion/     motion tokens, reduced-motion handling, shared transitions
  engine/     engine host: worker, RPC, IndexedDB, event bus, sessions, crypto
  lib/        small helpers (money formatting)
  styles/     tokens.css (the only place raw design values live) and globals
  test/       test setup and helpers
```

## Engine host

Views never touch storage. They call one async `OrderEngine` interface
(`docs/design/api/engine-api.ts`) that runs in a dedicated Web Worker per tab:

- **RPC** (`engine/rpc.ts`): typed request and response over `postMessage`.
  Errors keep their `code`, so views can switch on `EngineErrorCode`.
- **Storage** (`engine/storage.ts`): IndexedDB with one transaction per
  decision and an optimistic version check (`putIfVersion`), so two tabs
  racing on one order cannot both win.
- **Events** (`engine/eventBus.ts`): `BroadcastChannel("fos-events")` after
  each commit. Every listener keeps the highest version seen per order and
  drops anything older, so a later status is never replaced by an earlier one
  (NFR11).
- **Passwords** (`engine/crypto.ts`): PBKDF2-HMAC-SHA-256 through Web Crypto,
  16-byte salt, 310 000 iterations (NFR04).
- **Sessions** (`engine/session.ts`): per tab in `sessionStorage`, so a
  customer tab and a kitchen tab can run side by side.
- **Clock** (`engine/clock.ts`): system, scaled (demo speed) and manual (tests).
- **Core port** (`engine/core.ts`): the `FosCore` functions the Rust core
  exposes through WebAssembly. The host does the I/O around them and holds no
  business rules.
- **Host** (`engine/orderEngine.ts`): every `OrderEngine` operation. It
  re-reads the session and account on each call, asks the core to decide,
  writes the result in one transaction with a version check and publishes the
  event after the commit. Each open tab ticks the simulated delivery provider
  once a second.
- **First run** (`engine/sample.ts`, `engine/sampleCentreSeed.ts`): every
  browser holds its own centre, so an empty browser starts at the set-up
  screen. "Set up your centre" creates the administrator; "Load sample centre"
  writes six sample stalls with menus and one sample account per role. The
  sample passwords are in the code by design and listed on the sign-in screen;
  they are hashed like any other password (NFR04). The administrator can
  remove the sample centre to start again. Accounts made with a temporary
  password must choose a new one at first sign-in (FR18).

### Engine tests

`src/engine/host.test.ts` drives the host over the same RPC path the worker
uses. It always runs against a test double of the core, and also against the
real `fos-engine` package once `npm run wasm` has built it (or when
`FOS_ENGINE_PKG` points at a wasm-pack `pkg` folder), so the TypeScript host and
the Rust core are checked against each other.

## Motion

Timing comes from `motion/tokens.ts` and the matching custom properties in
`styles/tokens.css`. Motion animates transform, opacity and clip-path only.
When the device asks for reduced motion, or the visitor picks it in Settings,
movement becomes a short cross-fade and GSAP timelines finish instantly.

## Security

The build adds a Content Security Policy meta tag (Pages cannot send
headers): everything from this origin only, with `'wasm-unsafe-eval'` so the
engine can load WebAssembly. Fonts are self-hosted from npm packages; nothing
is fetched from another origin.
