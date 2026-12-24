# Front-End Test Strategy (React web client)

Part of the [Master Test Plan](test-plan.md). Applies to everything under `frontend/`, including the customer views, the stall kitchen queue, the stall owner views, the administrator views and the engine host that runs the order engine in a Web Worker. The engine host's own tests are described in the [order engine strategy](test-strategy-core.md#5-engine-host-tests).

## 1. Goals

- Every screen does what its requirement says, with a mouse, a keyboard, a touch screen and a screen reader.
- The animated interface stays usable: motion never hides content, blocks input, or ignores the user's reduced-motion setting.
- The interface matches the design specification and does not drift into a generic template look.
- The client stays within its performance budget on a mid-range phone.

## 2. Test pyramid

| Layer | Tool | Location | Runs |
|---|---|---|---|
| Unit (logic) | Vitest | `src/**/*.test.ts` | Every push |
| Component | Vitest + React Testing Library, in-memory engine host | `src/**/*.test.tsx` | Every push |
| End-to-end | Playwright | `frontend/e2e/*.spec.ts` | Every PR |
| Accessibility | `@axe-core/playwright` + keyboard specs | `frontend/e2e/a11y/*.spec.ts` | Every PR |
| Visual regression | Playwright screenshots | `frontend/e2e/visual/*.spec.ts` | Every PR touching `frontend/` |
| Performance | Lighthouse CI, Playwright traces | `frontend/lighthouserc.json` | Every PR, enforced on release |

## 3. Unit tests

- Cart view model: add, remove, change quantity, change options, clear; the totals shown always come from the engine's pricing, never from client arithmetic (FR05); the cart survives a reload (FR08, NFR06).
- Formatting: prices shown in ringgit with two decimals from integer sen; times shown in the user's locale.
- Order status mapping: every status in `engine-api.ts` maps to a label, an icon and a colour token. An unknown status renders a safe fallback instead of crashing.
- Error mapping: every engine error code has a user-facing message and, where it applies, a recovery action (for example `price_changed` shows the new total and asks again).

## 4. Component tests

- Render each component with React Testing Library and query by role and accessible name, not by class or test ID, so the tests double as an accessibility check.
- Views talk to an in-memory implementation of `OrderEngine` from `engine-api.ts`, which passes the same contract suite as the real worker host (CT-ENG-01). A change to the contract breaks the views' tests at compile time.
- Each data-loading component is tested in four states: loading, success, empty and error. The error state has a retry action that works.
- Forms: every validation message appears for its invalid partition, and focus moves to the first invalid field on submit.

## 5. End-to-end tests

Playwright runs against the built static site (`vite preview` locally, the pull request's preview deployment in review, and the production deployment after release) with the seed catalogue. Each test gets a fresh browser context, so IndexedDB starts empty and tests can run in parallel. Customer and kitchen views run in separate tabs of the same context, which share IndexedDB and BroadcastChannel as they would on a real device.

Projects: Chromium, Firefox, WebKit, plus `Pixel 7` and `iPhone 14` device profiles.

Core journeys (each traced to a use case once the SRS IDs are fixed):

1. Browse the stall list, search or filter, open a stall, open an item, choose options, add to cart.
2. Edit the cart, check out, see the order confirmation.
3. Follow the order's live status from placed to ready.
4. Kitchen queue: a new order appears in the stall's queue in another tab within 1 s, and staff move it through each status.
5. Stall owner: create, edit and mark sold out a menu item; the change appears in an open customer tab without a reload. Administrator: create and suspend a stall.
6. Offline: after one visit the stall list loads offline with a banner; placing an order is blocked and the cart is kept (NFR13). A repeated place-order with the same idempotency key creates one order.

Rules for stable E2E tests:

- Wait on visible state (`expect(locator).toBeVisible()`), never on a fixed timeout.
- Run with `reducedMotion: 'reduce'` by default; the motion suite (§6) runs the full-motion path separately.
- Each test seeds its own data or uses an isolated customer, so tests can run in parallel.

## 6. Motion and reduced motion

The interface uses heavy animation (page transitions, scroll-driven effects, a WebAssembly steam effect). These checks keep that animation safe and usable.

| ID | Check | How |
|---|---|---|
| AT-03 | With `prefers-reduced-motion: reduce`, no element animates position, scale or rotation for longer than 0 ms; opacity fades of ≤ 200 ms are allowed | Playwright `emulateMedia({ reducedMotion: 'reduce' })`, then read computed `transition-duration` and `animation-duration` and check running Web Animations via `document.getAnimations()` |
| AT-04 | With reduced motion, the WebAssembly or canvas effect does not start, and a static image takes its place | Assert the canvas has no running animation frame loop and the fallback image is visible |
| AT-05 | All content and controls reached during an animation are usable before it ends: a click during a page transition is not lost | E2E clicks the primary action mid-transition and asserts the result |
| AT-06 | Nothing flashes more than three times in any one-second period (WCAG 2.3.1) | Review of each animated sequence against the design spec, recorded in the PR |
| AT-07 | Auto-playing motion longer than 5 s can be paused, stopped or hidden (WCAG 2.2.2) | E2E finds and uses the pause control |
| AT-08 | Scroll-driven effects do not hijack native scrolling: keyboard `PageDown`, `Space` and screen-reader navigation still reach every section | Keyboard E2E |
| AT-09 | Animation runs at a steady frame rate on a throttled CPU (4× slowdown): no long task over 50 ms during the main transitions | Playwright trace with CPU throttling, long tasks counted |
| AT-10 | When WebGL or WebAssembly is unavailable, the page still renders and works | Launch with WebGL disabled; assert fallback |

## 7. Accessibility

Target: WCAG 2.2 level AA.

- **Automated (AT-01).** `@axe-core/playwright` scans every page and every open dialog in light and dark themes. Any serious or critical violation fails the build (NFR03); moderate and minor findings are listed in the PR and fixed before release.
- **Keyboard (AT-02).** One E2E spec completes the whole order journey using only the keyboard. Focus is always visible, dialogs trap focus and return it on close, and there are no keyboard traps.
- **Screen reader semantics (AT-14).** Live order status changes are announced through an `aria-live="polite"` region; the test asserts the region's text changes.
- **Contrast (AT-11).** Colour tokens from the design spec are checked in a unit test against the 4.5:1 (text) and 3:1 (large text and UI components) ratios, for both themes.
- **Target size (AT-12).** Interactive targets are at least 24 × 24 CSS px (WCAG 2.5.8); the test measures bounding boxes of all buttons and links on each page.
- **Zoom and reflow (AT-13).** At 320 CSS px width and at 200% text zoom, no content is cut off and no horizontal scrolling appears except for data tables (WCAG 1.4.10).
- **Manual.** Before each release, one pass with a screen reader (NVDA on Windows or VoiceOver on macOS/iOS) through the core journey, recorded in the release test report.

## 8. Visual regression and design conformance

- Playwright screenshots of each key screen at three widths (375, 768, 1440) in both themes, with reduced motion on so frames are stable. Fonts are loaded before capture. Differences above the threshold fail the PR until the baseline is updated on purpose in the same PR.
- Design token test: the CSS custom properties in the built stylesheet match the token values in the design spec (colours, type scale, spacing, radii). A token changed in code but not in the spec fails.
- The anti-pattern ("generic template look") checklist in the design spec is reviewed by hand for every UI PR and the result is recorded in the PR using [review-checklist.md §5](review-checklist.md#5-front-end-pr).

## 9. Languages (FR22, NFR14)

- Interface text comes only from `messages.en.json` and `messages.ms.json`. From v0.5.0 a key check (UT-WEB-03, FR22 fit 7) runs in CI and fails the build when a key is missing, empty or has different placeholders in one language.
- Unit tests cover how the first language is picked from the browser, how the choice is remembered and the page's `lang` attribute (UT-WEB-02). Component tests switch language mid-task and check that the screen, cart and typed input stay put (CT-I18N-01).
- Text a stall enters (stall names, dish names, descriptions) and the four hand-written tags (Tutup, Habis, Baru, Siap) are marked `translate="no"`. That is how the AT-16 scan knows what to leave out, and it stops browser translation tools from changing them. The tags are hidden from screen readers and followed by their meaning in the chosen language (FR22 fit 1).
- Playwright runs the accessibility checks in both languages (AT-15). It also visits every screen in each language and fails if a string from the other language's file appears (AT-16).
- Component tests render in English unless the test is about language, so test queries by accessible name stay readable.

## 10. Performance budget

Measured with Lighthouse CI on the production build, mobile profile, median of three runs. Targets come from NFR01 and NFR02.

| Metric | Budget |
|---|---|
| Largest Contentful Paint | ≤ 2.5 s |
| Interaction to Next Paint | ≤ 200 ms |
| Cumulative Layout Shift | ≤ 0.1 |
| Initial JavaScript (gzip) | ≤ 250 KB, WebAssembly loaded separately (NFR01) |
| Lighthouse Accessibility score | 100 |
| Lighthouse Performance score | ≥ 90 |

## 11. Quality gates in CI

```text
npm ci
npm run lint            (eslint, no warnings)
npm run typecheck       (tsc --noEmit)
npm run check:messages  (both language files complete, NFR14)
npm run test -- --coverage    (Vitest, ≥ 70% lines, NFR08)
npx playwright test     (E2E, a11y, motion, visual)
npx lhci autorun        (performance budget)
npm audit --audit-level=high
```

## 12. Test naming

Each test title starts with its test case ID from [test-cases.md](test-cases.md):

```ts
test('ST-03 customer places an order and sees confirmation', async ({ page }) => { /* ... */ });
```
