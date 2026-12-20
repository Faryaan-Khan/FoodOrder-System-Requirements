# ADR-0001: Monorepo with CI-gated pull requests and recorded decisions

- **Status:** Accepted
- **Date:** 2026-12-20
- **Requirements:** NFR08

## Context

The system has a Rust engine, a React client and Sommerville-style documentation that must stay consistent. NFR08 asks that every change reach `main` through a pull request that passes CI, with coverage of at least 85 percent for the Rust engine and 70 percent for the client. Design decisions need to outlive the people and sessions that made them.

## Decision

- Keep code, documentation and the requirements catalogue in one repository, so a change and its documentation travel in one pull request.
- Every pull request runs CI: formatting, linting, type checks, unit tests with coverage thresholds, the WASM build, the client build and end-to-end tests. Branch protection requires it.
- Record each significant architectural decision as a numbered ADR in `docs/design/adr/` using this format (context, decision, consequences, alternatives). ADRs are never edited after acceptance except to mark them superseded.
- Commit messages follow Conventional Commits and reference the requirement's issue.

## Consequences

- One CI pipeline can check that the contract in `docs/design/api/engine-api.ts` and its copy in the client are identical.
- Reviewers see code and design together.
- Builds take longer because both Rust and TypeScript run on every change; caching in GitHub Actions keeps this acceptable.

## Alternatives considered

- Separate repositories for engine and client: rejected; the contract would drift.
- Design documents in a wiki: rejected; not reviewed or versioned with the code.
