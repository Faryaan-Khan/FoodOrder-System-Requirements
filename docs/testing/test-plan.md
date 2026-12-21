# Master Test Plan

| Field | Value |
|---|---|
| Document | Master Test Plan (MTP) |
| System | Food Ordering System |
| Version | 0.1 (draft) |
| Status | Draft, baselined when the SRS is approved |
| Owner | Faryaan Khan |
| Related | `docs/requirements/` (SRS and catalogue), `docs/design/` (models, architecture, engine contract), [test cases](test-cases.md), [traceability](traceability.md) |

## 1. Purpose

This plan describes how the Food Ordering System is verified and validated, from the first unit test to the moment a release is accepted. It follows the testing model in Sommerville, *Software Engineering* (10th ed.), chapter 8, and uses the structure of ISO/IEC/IEEE 29119-3 for test documentation.

Two questions drive every activity in this plan (Boehm, quoted in Sommerville §8):

- **Verification:** are we building the product right? The software conforms to its specification.
- **Validation:** are we building the right product? The software does what customers, stall kitchen staff, stall owners and the hawker centre administrator actually need.

Testing shows the presence of defects, not their absence (Dijkstra). The goal is therefore enough confidence that the system is fit for purpose, judged against the system's purpose, user expectations and the release context.

## 2. Scope

### 2.1 In scope

| Test item | Location | Owner of the item |
|---|---|---|
| Requirements specification (inspected, not executed) | `docs/requirements/` | Requirements |
| System models, architecture and engine contract (inspected, contract-tested) | `docs/design/` | Design |
| Order engine `fos-core` (Rust, compiled to WebAssembly as `fos-engine`) | Rust workspace | Order engine |
| Engine host (TypeScript in a Web Worker: IndexedDB, Web Crypto, BroadcastChannel) | `frontend/` | Front end |
| Web client (React, TypeScript) | `frontend/` | Front end |
| Kitchen queue, stall owner and administrator views | `frontend/` | Front end |
| CI, deploy and release workflows | `.github/workflows/` | Repository setup |

### 2.2 Out of scope

- Real payment processing. Payment is simulated (FR09); only format checks and the absence of stored card data are tested.
- A server. The system runs entirely in the browser and is hosted as static files on a free static host, Vercel (NFR09, ADR-0013).
- Multi-device load. All data lives on one device (NFR09, NFR11), so there is no server load to test; performance testing covers the client only.
- Third-party services' internal behaviour (hosting, CDN, fonts). Only our integration with them is tested.

## 3. Test basis

Test cases are derived from, and traced back to:

1. Functional requirements `FR01`–`FR12` and non-functional requirements `NFR01`–`NFR10` in the requirements catalogue (`docs/requirements/requirements.yml`), and their fit criteria.
2. Use cases and personas in the SRS.
3. Sequence and state models (order life cycle) in `docs/design/`.
4. The engine contract (`engine-api.ts` and `engine-api.md`), the single source of truth for every operation, result type, event and error code between the views and the order engine.
5. The visual design specification, including its motion rules and the anti-pattern ("generic template look") checklist.

A requirement without a measurable fit criterion is reported back to the requirements owner as **untestable** before any test is written for it (requirements validation, Sommerville §4.6).

## 4. Test approach

Sommerville separates testing into three stages. This plan uses all three, plus static review.

```mermaid
flowchart LR
  A[Static review<br/>inspections] --> B[Development testing<br/>unit, component, system]
  B --> C[Release testing<br/>requirements, scenario, performance]
  C --> D[User testing<br/>alpha, beta, acceptance]
  D -->|accepted| E[GitHub Release vX.Y.Z]
  C -->|defects| B
  D -->|defects| B
```

### 4.1 Static verification (inspections and reviews)

Inspections find defects without running the software, and one inspection session can expose many defects at once because errors do not mask each other (Sommerville §8, figure 8.2).

| Artefact | Review method | Checklist |
|---|---|---|
| SRS | Requirements review: validity, consistency, completeness, realism, verifiability | [review-checklist.md §2](review-checklist.md#2-requirements-pr) |
| Models and architecture | Walkthrough against the SRS and use cases | [review-checklist.md §3](review-checklist.md#3-design-pr) |
| Code | Pull request review plus automated static analysis (`cargo clippy`, `eslint`, `tsc --noEmit`) | [review-checklist.md §4–5](review-checklist.md#4-order-engine-pr) |
| UI | Review against the design spec and anti-pattern checklist | [review-checklist.md §5](review-checklist.md#5-front-end-pr) |

### 4.2 Development testing

Development testing is done by the people building the system, while they build it (Sommerville §8.1).

| Level | What is tested | Order engine | Front end |
|---|---|---|---|
| **Unit** | Functions, methods and object classes in isolation. Cover every operation, set and check every attribute, put objects through every state in their state model. | `#[cfg(test)]` modules, `cargo test` | Vitest |
| **Component** | Several units working through a defined interface. Focus on interface errors: misuse, misunderstanding, timing. | Engine host tests in Vitest with `fake-indexeddb`; WebAssembly parity suite | React Testing Library with views wired to an in-memory engine host |
| **System** | The integrated system: components that were built separately, working together, and emergent behaviour. | Engine in its Web Worker with real IndexedDB and BroadcastChannel | Playwright end-to-end on the built static site, with several tabs for customer and kitchen |

**Test-driven development.** For domain logic (order totals, the order state machine, validation rules) tests are written before the code. Each increment adds a failing test, then the code that makes it pass, then refactoring with the tests as a safety net. This gives code coverage by construction, a growing regression suite, and simpler debugging (Sommerville §8.2).

**Choosing unit test cases.** Two strategies are used together (Sommerville §8.1.2):

- **Partition (equivalence class) testing.** Inputs and outputs are split into classes that the program should handle the same way. Test cases are picked from the middle of each class and on its boundaries. Example partitions are in [test-cases.md](test-cases.md#equivalence-partitions).
- **Guideline-based testing.** Inputs chosen to force every error message, overflow input buffers, repeat the same input many times, force invalid outputs, and force results that are too large or too small. For collections: single-value collections, different sizes, first, middle and last element, empty collections.

**Interface testing.** Interface errors are the most common class of defect in component testing. Tests target all four interface types Sommerville names (§8.1.3):

| Interface type | Where it appears in this system | Test focus |
|---|---|---|
| Parameter interfaces | Rust function signatures, WebAssembly exports, React component props | Extreme values, null or missing values, wrong units (cents vs ringgit) |
| Shared-memory interfaces | IndexedDB stores shared by every open tab, the device-local cart | Concurrent writes from two tabs, stale reads, version conflicts |
| Procedural interfaces | `OrderEngine` methods called by the views, core functions called by the host | Every error code in the engine contract |
| Message-passing interfaces | `postMessage` RPC to the Web Worker, `BroadcastChannel` order events between tabs | Contract conformance, event order, duplicates, gaps, a tab returning from the background |

**Regression testing.** The full automated suite runs on every push and pull request in CI. A change is not merged while any test is red.

### 4.3 Release testing

Release testing checks a complete version of the system before it is handed to users. Its main goal is to show that the system meets its requirements and is good enough for use. It is black-box testing and is ideally done by someone who did not build the component under test (Sommerville §8.3).

| Technique | Description | Output |
|---|---|---|
| **Requirements-based testing** | At least one test, usually several, for every requirement scheduled in the release. Each test traces to its requirement ID. | Pass/fail per requirement in the release test report |
| **Scenario testing** | Realistic stories of use, taken from the personas and use cases, run end to end. One scenario usually exercises several requirements. | Scenario results in the release test report |
| **Performance testing** | Load increased step by step until the NFR01 and NFR02 targets are measured, plus a short spike test. Includes front-end budgets (Core Web Vitals, bundle size, frame rate during animation). | Measured value next to each NFR target |

Every release gets a test report from the [release test report template](templates/release-test-report.md), committed under `docs/testing/reports/vX.Y.Z.md`, and linked from the GitHub Release notes.

### 4.4 User testing

User testing brings in people who represent real users, because the real environment of use affects reliability, performance, usability and robustness in ways a test environment cannot reproduce (Sommerville §8.4).

| Type | Who | When |
|---|---|---|
| **Alpha testing** | Classmates or club members acting as customers, stall kitchen staff and stall owners, with the developer present | From the first release with a working order flow |
| **Beta testing** | A small group using a deployed preview link on their own devices, reporting through the GitHub issue form | Release candidates |
| **Acceptance testing** | The product owner (Faryaan Khan) decides whether the release is accepted | Every release |

Acceptance testing follows Sommerville's six stages (figure 8.11). Details are in [acceptance-tests.md](acceptance-tests.md):

1. Define acceptance criteria
2. Plan acceptance testing
3. Derive acceptance tests
4. Run acceptance tests
5. Negotiate test results
6. Accept or reject the system

## 5. Test levels by release

The version plan in the root README fixes which features ship in which version. The test levels apply to every release in the same way:

| Gate | Unit | Component | System/E2E | Contract | Accessibility | Visual | Performance | Acceptance |
|---|---|---|---|---|---|---|---|---|
| Documentation-only release | n/a | n/a | n/a | n/a | n/a | n/a | n/a | Inspection sign-off |
| Engine-only release | Required | Required | Engine host level | Required | n/a | n/a | Benchmarks | Product owner |
| Front-end release | Required | Required | Required | Mocked against contract | Required | Required | Web budgets | Product owner |
| Full-stack release | Required | Required | Required | Required | Required | Required | All targets | Product owner |

The per-release checklist is [release-gate.md](release-gate.md).

## 6. Entry and exit criteria

### 6.1 Entry criteria (testing of a release may start when)

- The release branch builds in CI from a clean checkout.
- Every requirement scheduled for the release has an approved acceptance criterion.
- The engine contract for the release is merged and unchanged since testing started.
- Test data seed scripts run without error.

### 6.2 Exit criteria (a release may be tagged when)

| Criterion | Threshold |
|---|---|
| Automated tests | 100% passing on the release commit |
| Requirements coverage | Every requirement scheduled for the release has at least one passing test per fit criterion, or a waiver signed off in the release report |
| Line coverage, Rust order engine | ≥ 85% (`cargo llvm-cov`, NFR08) |
| Line coverage, web client | ≥ 70% (Vitest v8 coverage, NFR08) |
| Open defects | No open Critical or High defects. Medium defects listed in the release notes as known issues. |
| Accessibility | No serious or critical axe-core violations on any view (NFR03); keyboard-only order passes |
| Reduced motion | Every animated view passes the reduced-motion checks in [frontend strategy §6](test-strategy-frontend.md#6-motion-and-reduced-motion) |
| Performance | NFR01 and NFR02 targets met, or a waiver in the release report |
| Acceptance | Product owner records "Accepted" in the release report |

### 6.3 Suspension and resumption

Testing of a release is suspended when the build is broken on the release branch, when the engine contract and the implementation disagree in a way that blocks more than one test area, or when a Critical defect blocks the main order flow. Testing resumes from the smoke suite once the cause is fixed.

## 7. Defect management

Defects are GitHub issues created from the bug report form, labelled as a bug with one severity label.

| Severity | Meaning | Example |
|---|---|---|
| Critical | Main order flow broken, data loss, or security hole | Order placed but never appears in the stall's kitchen queue |
| High | A requirement fails with no workaround | Cart total wrong when an add-on is removed |
| Medium | A requirement fails with a workaround, or a non-functional target is missed by a small margin | Status change reaches the other tab in 1.4 s instead of 1 s |
| Low | Cosmetic or wording | Misaligned price on one breakpoint |

Each defect links to the failing test case ID and the requirement ID. A fix PR adds a regression test that fails before the fix and passes after it.

## 8. Test environments

| Environment | Purpose | Data |
|---|---|---|
| Local | Developer runs unit and component tests | Seeded fixtures |
| CI (GitHub Actions, `ubuntu-latest`) | Every push and PR: lint, type check, unit, component, contract, E2E, axe, visual | Seed catalogue loaded into a fresh browser profile per test |
| Preview deployment (Vercel) | One per pull request from a branch in this repository, built by CI; used for review, end-to-end checks and alpha and beta testing | Each tester's own browser storage; sample centre loaded from the set-up screen (FR21) |
| Production (Vercel) | Deployed from `main` after a release is merged | Each visitor's own browser storage; nothing is shared between browsers |

Browsers for E2E: Chromium, Firefox and WebKit through Playwright, plus a mobile viewport (Pixel 7 and iPhone 14 device profiles).

## 9. Tools

| Need | Order engine | Front end |
|---|---|---|
| Test runner | `cargo test` / `cargo nextest` | Vitest |
| Property-based tests | `proptest` | `fast-check` |
| Storage and messaging | `fake-indexeddb`, stub `BroadcastChannel` (host tests) | Real IndexedDB and BroadcastChannel in Playwright |
| Contract tests | WebAssembly parity against native snapshots | Shared `OrderEngine` suite run against the worker host and an in-memory host; views typed from `engine-api.ts` |
| End-to-end | n/a | Playwright |
| Accessibility | n/a | `@axe-core/playwright`, keyboard-only E2E paths |
| Visual regression | n/a | Playwright screenshot comparison |
| Coverage | `cargo llvm-cov` | Vitest v8 coverage |
| Static analysis | `cargo clippy -D warnings`, `cargo fmt --check`, `cargo audit` | `eslint`, `tsc --noEmit`, `npm audit` |
| Performance | `criterion` benchmarks | Lighthouse CI, Playwright performance traces |

Exact crate and package names are confirmed against the architecture decision records once they land, and this table is updated to match.

## 10. Roles and responsibilities

| Role | Responsibility |
|---|---|
| Product owner (Faryaan Khan) | Approves requirements and acceptance criteria, runs acceptance tests, accepts or rejects releases, merges PRs |
| Developer (per component) | Writes unit and component tests with the code, keeps CI green |
| Tester (release testing) | Writes requirements-based and scenario tests, reviews every PR against the SRS, design and traceability, writes the release test report |
| Alpha and beta users | Run scenarios and report issues through the issue form |

## 11. Risks and contingencies

| Risk | Impact | Mitigation |
|---|---|---|
| Requirements change after tests are written | Tests go stale | Traceability matrix updated in the same PR as any requirement change; CI fails if a test references an ID that no longer exists |
| Animations make E2E tests flaky | False failures | Tests run with `prefers-reduced-motion: reduce` by default and wait on state, never on fixed timeouts; a separate suite checks the full-motion path |
| WebAssembly or WebGL effects not supported on a test browser | Blank effect or crash | Feature-detect and fall back; a test asserts the fallback renders |
| Shared CI runners give noisy timing | Misleading performance results | Lighthouse and trace runs use the reference device profile with throttling, three runs, median reported |
| IndexedDB or BroadcastChannel behaves differently across browsers | Bugs seen only in Safari or Firefox | Engine host E2E specs run in Chromium, Firefox and WebKit (NFR07) |
| Contract drift between engine and views | Runtime errors | One `engine-api.ts` types both the host and the views; shared contract suite and WebAssembly parity suite in CI |

## 12. Deliverables

| Deliverable | File |
|---|---|
| Master test plan | `docs/testing/test-plan.md` (this file) |
| Order engine test strategy | [`test-strategy-core.md`](test-strategy-core.md) |
| Front-end test strategy | [`test-strategy-frontend.md`](test-strategy-frontend.md) |
| Test case specification | [`test-cases.md`](test-cases.md) |
| Requirements traceability matrix | [`traceability.md`](traceability.md) |
| Acceptance test plan | [`acceptance-tests.md`](acceptance-tests.md) |
| Release gate checklist | [`release-gate.md`](release-gate.md) |
| Pull request review checklist | [`review-checklist.md`](review-checklist.md) |
| Release test reports | `docs/testing/reports/vX.Y.Z.md` |
| Templates | [`templates/`](templates/) |

## References

- Sommerville, I. (2016). *Software Engineering* (10th ed.). Pearson. Chapter 4 (requirements validation), chapter 8 (software testing).
- ISO/IEC/IEEE 29119-3:2021. *Software and systems engineering — Software testing — Part 3: Test documentation.*
- W3C (2023). *Web Content Accessibility Guidelines (WCAG) 2.2.*
- Beck, K. (2002). *Test Driven Development: By Example.* Addison-Wesley.
