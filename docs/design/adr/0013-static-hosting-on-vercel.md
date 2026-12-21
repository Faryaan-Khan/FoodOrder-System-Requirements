# ADR-0013: Static hosting on Vercel

- **Status:** Accepted
- **Date:** 2026-12-20
- **Supersedes:** the hosting part of ADR-0002 (GitHub Pages). The rest of ADR-0002 still stands: the whole system runs in the browser with no server.
- **Requirements:** NFR09, NFR04, NFR13

## Context

ADR-0002 placed the built site on GitHub Pages. The project has since chosen Vercel to host it, mainly for a preview link on every pull request and the ability to send real HTTP response headers. The application itself does not change: it is still a set of static files, with all logic, storage and messaging in the browser. Vercel's Hobby plan is free for non-commercial projects, so the zero-budget constraint (CO-01) still holds. NFR09 names GitHub Pages, so this decision goes with a change request to that requirement.

## Decision

- Host the static build on Vercel. Use no Vercel Functions, Edge Middleware, databases or other server features; the deployment is the contents of `frontend/dist/` and nothing else.
- Build in GitHub Actions, not on Vercel. Vercel's build image has no Rust toolchain or `wasm-pack`, so the CI workflow builds `fos-engine` to WebAssembly and then the Vite client, and deploys the result with the Vercel CLI as a prebuilt output (`vercel build`, then `vercel deploy --prebuilt`).
- **Preview per pull request:** every pull request from a branch in this repository gets a preview deployment, and its URL is posted on the pull request. Pull requests from forks get no preview, because they have no access to the Vercel token.
- **Production from `main`:** a push to `main` (a merged release) deploys to the production URL with `vercel deploy --prebuilt --prod`.
- Turn off Vercel's own Git integration builds for this project (`"git": { "deploymentEnabled": false }` in `vercel.json`), so every deployment comes from the CI build that passed the checks.
- Secrets in the repository: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`. Running the deploy workflow once by hand with only the token set creates the Vercel project and prints the other two.
- `vercel.json` in `frontend/` sets:
  - the Content Security Policy as a real response header, replacing the meta tag of ADR-0002: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`;
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy` with camera, microphone and geolocation off;
  - long-lived caching for hashed files under `/assets/`, and `no-cache` for `index.html` and the service worker file so releases are picked up;
  - a rewrite of every non-file path to `/index.html`, so client-side routes load on refresh.
- The site is served from the domain root, so Vite's `base` is `/` and the service worker scope is `/`.

## Consequences

- Reviewers can open each pull request in a browser before it is merged; the testing thread's end-to-end checks can run against the preview URL.
- Security headers become real headers, which is stronger than the meta tag (for example `frame-ancestors` only works as a header).
- Setting up needs a Vercel account, a Vercel project linked to the repository and the three secrets. That is a one-time step for the repository owner.
- NFR09's wording ("GitHub Pages") needs a change request to say "a free static host (Vercel)".
- If Vercel ever stops being free for this use, the same `dist/` folder can go back to GitHub Pages: the application has no Vercel-specific code.

## Alternatives considered

- Stay on GitHub Pages: no per-PR previews without extra tooling, and no response headers.
- Let Vercel build from Git: needs Rust and `wasm-pack` installed in Vercel's build step on every deploy, which is slow and duplicates CI; deployments could also go out without the CI checks having passed.
- Netlify or Cloudflare Pages: comparable free static hosting with previews; Vercel was chosen by the project.
