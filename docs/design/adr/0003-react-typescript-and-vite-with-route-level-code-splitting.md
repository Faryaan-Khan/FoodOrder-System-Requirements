# ADR-0003: React, TypeScript and Vite with route-level code splitting

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR01, NFR07

## Context

NFR01 limits initial JavaScript to 250 KB compressed and requires Largest Contentful Paint within 2.5 s on a mid-range phone. The client has four role areas (customer, kitchen, owner, administrator) and a motion-heavy design.

## Decision

- Build the client with React 18+, TypeScript in strict mode and Vite.
- Split by route: each role area and each heavy customer view is a lazy chunk. The customer's first view loads only the stall list.
- Load `fos_engine_bg.wasm` with `WebAssembly.instantiateStreaming` inside the Web Worker, in parallel with the first render; the stall list renders from cached data while it loads.
- Enforce the 250 KB budget in CI with a bundle size check. WASM is measured separately, as NFR01 allows.

## Consequences

- Kitchen, owner and admin code never reaches a customer's phone.
- Lazy chunks need loading states that match the design.
- Vite's `base` is `/`, because the site is served from the domain root (ADR-0013).

## Alternatives considered

- Next.js: rejected; its strengths (server rendering, API routes) need a server.
- Svelte or Solid: smaller runtimes, but the project standardises on React and the design spec assumes the React motion ecosystem.
