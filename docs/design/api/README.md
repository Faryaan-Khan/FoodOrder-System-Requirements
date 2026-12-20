# API contract

`openapi.yaml` is the single source of truth for the HTTP interface between the React client and the Rust service. Both sides build against it:

- **Backend** implements every operation and checks its responses against the schemas in its contract tests.
- **Front end** generates its typed client from this file (for example with `openapi-typescript`), so a field rename breaks the build instead of production.

Any change to the interface starts as a change to this file, reviewed in its own pull request, before code on either side changes.

## Lint

```bash
npx @redocly/cli lint --config docs/design/api/redocly.yaml docs/design/api/openapi.yaml
```

## Preview

```bash
npx @redocly/cli preview-docs docs/design/api/openapi.yaml
```

## Conventions at a glance

| Topic | Rule |
| --- | --- |
| Base path | `/api/v1` |
| Money | Integer sen (`price_sen`, `total_sen`), currency MYR |
| IDs | UUIDv7 strings |
| Time | RFC 3339, UTC |
| Errors | RFC 9457 `application/problem+json` with a stable `code` |
| Pagination | `cursor` + `limit`, response carries `next_cursor` |
| Auth | `session` httpOnly cookie for browsers, `Authorization: Bearer` for other clients |
| Retries | `Idempotency-Key` header on order placement and payment |
| Concurrency | `expected_version` on every status change; 409 when stale |
| Live updates | Server-Sent Events on `/orders/{id}/events` and `/kitchen/events` |

The reasoning behind each rule is in [`../adr/`](../adr/).
