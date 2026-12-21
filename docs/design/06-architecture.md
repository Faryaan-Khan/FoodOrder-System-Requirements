# 6. Architectural design

> Sommerville chapter 6: architectural design decides how the system is organised into components, which patterns it follows, and how those choices meet the non-functional requirements. Each significant decision is recorded as an architecture decision record in [`adr/`](adr/).

## 6.1 Architectural drivers

The functional requirements say *what* the system does; these requirements decide its *shape*.

| Driver | Requirement | What it forces |
| --- | --- | --- |
| Free, static hosting | NFR09 | No server. All logic, storage and messaging run in the browser |
| Events within 1 s across tabs, in order | NFR11 | A cross-tab event bus and a per-order sequence number |
| Engine enforces roles | NFR12 | Permission checks inside the order engine, not only in views |
| Safe credentials, no card data | NFR04 | Web Crypto PBKDF2, card checks in the view only, a strict CSP |
| Exact money | NFR10 | Integer sen everywhere, one pricing module |
| Maintainability and coverage | NFR08 | A pure, separately testable core; CI on every pull request |
| Load time and bundle size | NFR01 | Route-level code splitting; WASM loaded separately |
| Smooth motion | NFR02, NFR03 | Main thread kept free: engine work in a Web Worker; transform and opacity only |
| Offline start | NFR13 | Service worker cache of the app shell and catalogue |
| Swappable delivery provider | FR06 | A `DeliveryProvider` port |

## 6.2 Patterns chosen

Sommerville §6.3 describes architectural patterns as reusable answers to recurring organisation problems. Four are combined here.

| Pattern | Where | Why |
| --- | --- | --- |
| **Layered architecture** | Views → engine host → core | Each layer depends only on the one below, so views never touch storage and the core never touches the browser |
| **Ports and adapters** (a refinement of layering) | The core defines what it needs; the host supplies adapters: `Repository`, `OrderEventBus`, `DeliveryProvider`, `PasswordHasher`, `Clock`, `IdSource` | Business rules can be tested without a browser, and adapters can be swapped (simulated provider today, a server later) |
| **Repository** | IndexedDB behind `Repository` | All views share one data store; consistency comes from transactions and version checks |
| **Publish-subscribe** | `OrderEventBus` over BroadcastChannel | Customer and kitchen views learn about changes without polling (NFR11) |

Patterns considered and rejected:

- **Client-server** with a Rust web service. It fits the project's choice of Rust for the back end, but breaks NFR09 (no server, no paid service). The Rust code survives as the core instead, and section 6.6 keeps the server as a later option. See ADR-0002.
- **Microservices.** Far beyond the scale of one hawker centre, and impossible without servers.
- **Model-View-Controller in the views only**, with business rules in React. Rejected because NFR12 requires the engine, not the view, to refuse actions, and NFR08's coverage target is easier to meet in a pure Rust core.

## 6.3 Container view

C4 level 2: the deployable and runtime units.

```mermaid
flowchart TB
    user(["Customer, kitchen staff, stall owner, administrator"])

    subgraph gh["GitHub and Vercel"]
        pages["Vercel (static only)<br/>static files: index.html, JS chunks<br/>(sample centre in its own chunk),<br/>fos_engine_bg.wasm"]
        actions["GitHub Actions<br/>CI and deploy"]
    end

    subgraph browser["Browser profile on the user's device"]
        sw["Service worker<br/>offline cache (NFR13)"]
        subgraph tab1["Tab: customer"]
            ui1["React SPA<br/>views, routing, motion"]
            w1["Web Worker<br/>engine host + fos-engine.wasm"]
            ui1 <-- "OrderEngine RPC" --> w1
        end
        subgraph tab2["Tab: kitchen"]
            ui2["React SPA"]
            w2["Web Worker<br/>engine host + fos-engine.wasm"]
            ui2 <-- "OrderEngine RPC" --> w2
        end
        idb[("IndexedDB<br/>fos database")]
        bc{{"BroadcastChannel<br/>fos-events"}}
        w1 <--> idb
        w2 <--> idb
        w1 <--> bc
        w2 <--> bc
    end

    user --> ui1 & ui2
    actions -- "cargo test, wasm-pack, vite build,<br/>vercel deploy --prebuilt" --> pages
    pages -- "HTTPS (first visit and updates)" --> sw
    sw --> tab1 & tab2
```

## 6.4 Component view

### 6.4.1 `fos-core` (Rust, compiled to `fos-engine.wasm`)

```mermaid
flowchart LR
    subgraph core["fos-core (pure)"]
        domain["domain<br/>Account, Stall, MenuItem, OptionGroup,<br/>Cart, Order, StatusEvent, PlatformSettings"]
        money["money<br/>Sen, format_myr"]
        pricing["pricing<br/>price_line, price_cart"]
        cart["cart<br/>cart_add, cart_set_*, sanitize_cart"]
        sm["state_machine<br/>transition, allowed_actions"]
        perm["permission<br/>authorize"]
        cat["catalogue<br/>open_state, stall_summary,<br/>rank_stalls, search_catalogue"]
        eta["eta<br/>eta_minutes"]
        del["delivery<br/>plan, due_delivery_steps"]
        pay["payment<br/>luhn_valid, card_expiry_valid"]
        acct["accounts<br/>validate_*, next_default_address,<br/>anonymise_order"]
        menu["menu<br/>validate_menu_item, build_menu_item"]
        rating["rating<br/>rate"]
    end
    wasm["fos-engine (wasm-bindgen exports,<br/>serde JSON in and out, CoreResult)"]
    wasm --> core
    pricing --> money
    cart --> pricing
    sm --> perm & eta & del
    rating --> perm
    menu --> money
```

The `fos-engine` crate is a thin wrapper: it converts JSON to Rust types, calls the core, and converts the result to `{ ok, value | error }`. No business rule lives in it.

### 6.4.2 Engine host (TypeScript, in a Web Worker)

| Component | Responsibility | Port it implements |
| --- | --- | --- |
| `EngineApi` | Implements `OrderEngine` and delegates each call to one service below | (entry point) |
| `AuthService` | Register, sign in and out, per-call session check, delete account, staff accounts (FR01, FR20, NFR04, NFR05, NFR12) | |
| `CatalogService` | Stall list, menus, menu editing, stall settings, stall administration, platform settings (FR02, FR03, FR16-FR18) | |
| `CartService` | Device cart operations and pricing (FR04, FR08, FR13) | |
| `OrderService` | Place, move, cancel, rate and reorder orders; kitchen queue (FR05, FR06, FR10, FR12, FR14, FR15, FR19) | |
| `AddressBook` | Customer addresses and the default rule (FR11) | |
| Each service | For each call: build the actor from the session, load records, call the core, write in one transaction, publish | |
| `IndexedDbRepository` | Object stores, indexes, transactions, "put if version"; exposes the typed stores `AccountStore`, `CartRepository` (with `sanitize_cart` schema validation, NFR06) and `OrderRepository` | `Repository` |
| `BroadcastChannelBus` | Publish after commit; deliver to own tab too; drop stale versions | `OrderEventBus` |
| `SimulatedDeliveryProvider` | 1-second tick; ask the core for due steps; apply with version checks | `DeliveryProvider` |
| `WebCryptoPbkdf2` | Hash and verify passwords | `PasswordHasher` |
| `SystemClock`, `UuidV7Source` | Current time, new ids, daily order numbers | `Clock`, `IdSource` |
| `SessionStore` | Per-tab token in `sessionStorage` (and `localStorage` when remembered) | |
| `SetupService` | Centre status; `setUpCentre`; `loadSampleCentre` imports the `SampleCentreSeed` module on demand and writes it with hashed passwords | |

### 6.4.3 React application

| Area | Components | Notes |
| --- | --- | --- |
| Engine access | `EngineProvider`, `useEngineQuery`, `useEngineMutation` | Wraps the RPC client; an event invalidates the matching cached queries |
| Customer | `StallListView`, `MenuView`, `ItemCustomiserSheet`, `CartDrawer`, `CheckoutView`, `PaymentStep`, `TrackingView`, `HistoryView`, `RatingPrompt`, `ProfileView`, `AddressForm` | Lazy-loaded per route (NFR01) |
| Kitchen | `KitchenQueueView` | Keyboard shortcuts for one-key moves (FR15) |
| Stall owner | `MenuEditorView`, `StallSettingsView`, `StaffAccountsView` | |
| Administrator | `AdminStallsView`, `PlatformSettingsView` | |
| Shared | `RouteGuard`, `OfflineBanner`, `MotionSystem`, design tokens and layout tokens (breakpoints 360 px to 1920 px, NFR07), `formatMoney` (calls `format_myr`) | `RouteGuard` is a convenience; the engine still decides (NFR12) |

## 6.5 Deployment and build

```mermaid
flowchart LR
    pr["Pull request"] --> ci["CI workflow"]
    ci --> fmt["cargo fmt, clippy,<br/>cargo test + coverage ≥ 85%"]
    ci --> wasm["wasm-pack build<br/>fos-engine (release, wasm-opt)"]
    wasm --> fe["npm ci; typecheck against engine-api.ts;<br/>lint; vitest + coverage ≥ 70%; vite build"]
    fe --> e2e["Playwright: Chromium, Firefox, WebKit;<br/>axe; two-tab NFR11 test"]
    e2e --> ok{{"All green"}}
    ok --> merge["Owner merges into release branch"]
    ok --> preview["Preview deployment on Vercel,<br/>URL posted on the PR"]
    merge --> deploy["deploy workflow on main:<br/>vercel deploy --prebuilt --prod"]
```

- **Hosting.** Static files on Vercel (ADR-0013): a preview deployment for every pull request and production from `main`. CI builds the WebAssembly and the client, then deploys the prebuilt output; Vercel runs no build and no server code.
- **Base path.** The site is served from the domain root, so Vite's `base` and the service worker scope are `/`.
- **Security headers.** `frontend/vercel.json` sends the Content Security Policy as a real header: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`, plus `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`. `'wasm-unsafe-eval'` is needed to compile WebAssembly and does not allow JavaScript `eval`. No inline scripts (NFR04).
- **Routing.** `vercel.json` rewrites every path that is not a file to `/index.html`, so client-side routes survive a refresh.
- **Caching.** Built files have content hashes. The `ServiceWorker` precaches the app shell and the WASM file and uses stale-while-revalidate for images (NFR13). The `SampleCentreSeed` chunk is fetched only when someone chooses to load the sample centre.
- **First run.** There is no server to hold a shared first administrator, so each browser starts empty and offers "Set up your centre" or "Load sample centre" (engine contract, first run). The live site therefore works for anyone who opens it: a reviewer can load the sample centre and sign in with the published sample logins shown on the sign-in screen.

## 6.6 Evolution: adding a server later

The requirements expect growth (SRS section 9: several hawker centres, real payments, real couriers) and allow an optional live mode (SRS section 5). The architecture keeps that path open without paying for it now:

| Today (release 1) | Later (live mode) | What changes |
| --- | --- | --- |
| `IndexedDbRepository` | `HttpRepository` calling a Rust (Axum) service that stores data in PostgreSQL | One adapter |
| `BroadcastChannelBus` | `SseBus` reading Server-Sent Events from the service | One adapter |
| `SimulatedDeliveryProvider` in each tab | A provider running on the server, or a real courier feed | One adapter |
| `fos-core` compiled to WASM | The same `fos-core` compiled natively inside the service, plus WASM in the browser for instant feedback | Nothing in the core |
| `OrderEngine` interface | Unchanged | Views do not change |

Moving to live mode would be a change request against NFR09 and would need a free or funded host.

## 6.7 Repository layout

```text
backend/                 Rust workspace
  crates/fos-core/       pure domain and rules (unit tests here)
  crates/fos-engine/     wasm-bindgen wrapper producing the npm package
frontend/                React + TypeScript (Vite)
  src/engine/            engine host: worker, repository, bus, provider, crypto
  src/contract/          engine-api.ts copied from docs/design/api (CI checks they match)
  src/views/             customer, kitchen, owner, admin
  src/engine/SampleCentreSeed.ts  sample stalls, menus and accounts, loaded on demand
docs/design/             this design
```

The folder is called `backend/` because the README names it so; it holds the Rust engine, which runs in the browser.

## 6.8 How each non-functional requirement is met

| Requirement | Design response | Decision |
| --- | --- | --- |
| NFR01 Load performance | Route-level code splitting; WASM fetched in parallel and compiled with `WebAssembly.instantiateStreaming`; initial JS budget enforced in CI | ADR-0003 |
| NFR02 Smooth motion | Engine in a Web Worker keeps the main thread free; animations use transform and opacity only | ADR-0004, ADR-0006 |
| NFR03 Accessibility | `MotionSystem` honours `prefers-reduced-motion`; semantic components; axe in CI | ADR-0004 |
| NFR04 Security | PBKDF2-SHA-256 (310 000 iterations) via Web Crypto; card data never leaves the view; strict CSP sent as a header | ADR-0002, ADR-0013 |
| NFR05 Personal data | Minimal fields; `deleteAccount` with `anonymise_order` | engine contract |
| NFR06 Cart reliability | Cart in IndexedDB; `sanitize_cart` replaces corrupt data with an empty cart | ADR-0007 |
| NFR07 Portability | Only widely supported APIs (IndexedDB, BroadcastChannel, dedicated workers, Web Crypto); no SharedWorker, which Chrome on Android lacks | ADR-0006 |
| NFR08 Maintainability | Pure core with native tests; CI gates; ADRs | ADR-0001, ADR-0005 |
| NFR09 Static hosting | Everything in the browser; static files on Vercel's free plan | ADR-0002, ADR-0013 |
| NFR10 Localisation | `Sen` newtype, `format_myr`, times rendered in Asia/Kuala_Lumpur | ADR-0009 |
| NFR11 Event timeliness | BroadcastChannel after commit; per-order version ordering | ADR-0008 |
| NFR12 Access control | `authorize` in the core on every call; session re-read on every call | ADR-0005, ADR-0006 |
| NFR13 Offline start | Service worker precache; placing orders blocked offline | ADR-0011 |

## 6.9 Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Data lives on one device | Customer and kitchen must share a browser profile; clearing site data loses orders | Stated as assumption AS-02; the sample centre can be reloaded; live mode in 6.6 |
| Anyone who opens a fresh browser can become its administrator | Only that browser's data is affected, since nothing is shared | Accepted: the first-run screen appears only while no administrator exists in that browser, and the core refuses a second setup |
| Browser evicts IndexedDB under storage pressure | Orders lost | Request persistent storage with `navigator.storage.persist()`; data is demonstration data |
| Two tabs write the same order at once | Lost update | Version check inside one IndexedDB transaction (ADR-0007) |
| WASM file too large for NFR01 | Slow start | `opt-level = "z"`, `wasm-opt`, no heavy dependencies in the core; WASM excluded from the JS budget as NFR01 allows |
| Service worker serves stale code after a release | Old engine with new data | Versioned cache; reload prompt when a new worker is waiting |
