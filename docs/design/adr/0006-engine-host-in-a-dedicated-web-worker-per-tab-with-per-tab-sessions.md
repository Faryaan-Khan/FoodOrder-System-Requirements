# ADR-0006: Engine host in a dedicated Web Worker per tab, with per-tab sessions

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR02, NFR07, NFR11, NFR12, FR20

## Context

Hashing passwords and IndexedDB transactions must not block animation (NFR02). Customer and kitchen views run as separate tabs on one device (AS-02), often signed in as different roles. SharedWorker would give one engine for all tabs, but Chrome on Android does not support it (NFR07). FR20 requires removed staff to be signed out of open sessions.

## Decision

- Each tab starts one dedicated Web Worker running the engine host and its own instance of `fos-engine.wasm`. Views reach it through an RPC wrapper over `postMessage` that implements `OrderEngine`.
- Each tab keeps its own session token in `sessionStorage` (and in `localStorage` only when the user chooses to stay signed in).
- On every call the host re-reads the session and account from IndexedDB; if either is gone the call fails with `unauthenticated` and the tab signs out.
- Consistency between tabs comes from IndexedDB transactions and version checks (ADR-0007), not from a single engine instance.

## Consequences

- Works on every browser in NFR07.
- Several engines may race on one order; version checks make that safe.
- Each tab pays the WASM compile cost once; streaming compilation keeps it small.

## Alternatives considered

- SharedWorker: rejected; unsupported on Chrome for Android.
- Engine on the main thread: rejected; PBKDF2 and storage work would cause dropped frames.
- Leader election with Web Locks so one tab owns all writes: rejected as extra complexity for no gain over version checks.
