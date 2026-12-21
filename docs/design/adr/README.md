# Architecture decision records

Each record follows the same format: context, decision, consequences and alternatives considered. A decision is never edited after acceptance; a later record supersedes it instead.

| ADR | Decision | Requirements | Status |
| --- | --- | --- | --- |
| [ADR-0001](0001-monorepo-with-ci-gated-pull-requests-and-recorded-decisions.md) | Monorepo with CI-gated pull requests and recorded decisions | NFR08 | Accepted |
| [ADR-0002](0002-static-in-browser-architecture-on-github-pages.md) | Static, in-browser architecture on GitHub Pages | NFR09, NFR04, FR09 | Accepted; hosting superseded by ADR-0013 |
| [ADR-0003](0003-react-typescript-and-vite-with-route-level-code-splitting.md) | React, TypeScript and Vite with route-level code splitting | NFR01, NFR07 | Accepted |
| [ADR-0004](0004-motion-system-on-the-compositor-respecting-reduced-motion.md) | Motion system on the compositor, respecting reduced motion | NFR02, NFR03 | Accepted |
| [ADR-0005](0005-rust-functional-core-with-a-typescript-imperative-shell.md) | Rust functional core with a TypeScript imperative shell | NFR08, NFR10, NFR12, FR06 | Accepted |
| [ADR-0006](0006-engine-host-in-a-dedicated-web-worker-per-tab-with-per-tab-sessions.md) | Engine host in a dedicated Web Worker per tab, with per-tab sessions | NFR02, NFR07, NFR11, NFR12, FR20 | Accepted |
| [ADR-0007](0007-indexeddb-storage-with-optimistic-concurrency-by-order-version.md) | IndexedDB storage with optimistic concurrency by order version | NFR06, NFR11, FR12, FR15 | Accepted |
| [ADR-0008](0008-cross-tab-order-events-over-broadcastchannel-ordered-by-version.md) | Cross-tab order events over BroadcastChannel, ordered by version | NFR11, FR14, FR15 | Accepted |
| [ADR-0009](0009-money-as-integer-sen.md) | Money as integer sen | NFR10, FR05, FR13, FR16 | Accepted |
| [ADR-0010](0010-simulated-delivery-through-a-deterministic-plan.md) | Simulated delivery through a deterministic plan | FR06, NFR11 | Accepted |
| [ADR-0011](0011-offline-start-with-a-service-worker.md) | Offline start with a service worker | NFR13, NFR06 | Accepted |
| [ADR-0012](0012-engine-contract-as-typescript-not-openapi.md) | Engine contract as TypeScript, not OpenAPI | NFR08, NFR09, NFR12 | Accepted |
| [ADR-0013](0013-static-hosting-on-vercel.md) | Static hosting on Vercel | NFR09, NFR04, NFR13 | Accepted |
