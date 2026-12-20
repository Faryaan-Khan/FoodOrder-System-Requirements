# ADR-0012: Engine contract as TypeScript, not OpenAPI

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR08, NFR09, NFR12

## Context

The first draft of this design published an OpenAPI 3.1 contract for an HTTP service. ADR-0002 removes the server, so there is no HTTP interface to describe. The views and the engine still need one precise, reviewable contract that the Rust and TypeScript sides both build to.

## Decision

- The contract is `docs/design/api/engine-api.ts`: domain types, the `OrderEngine` interface the views call, the `FosCore` interface the WASM package exports, events and error codes. `engine-api.md` explains behaviour, permissions and errors.
- The client keeps an identical copy in `frontend/src/contract/`; CI fails if they differ.
- The Rust side serialises to these shapes with serde; CI type-checks the generated `fos-engine` bindings against `FosCore`.
- Any change to the interface starts with a pull request that changes this file.

## Consequences

- One source of truth that both compilers check.
- If a server is added later, an OpenAPI description can be derived from `OrderEngine` at that point.

## Alternatives considered

- Keep OpenAPI for an in-process interface: rejected; misleading, since nothing is sent over HTTP.
- Generate TypeScript from Rust only (for example with `tsify`): useful as a check, but rejected as the source of truth because the views and the documentation need to read the contract before the Rust code exists.
