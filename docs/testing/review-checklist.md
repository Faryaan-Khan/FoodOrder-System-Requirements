# Pull Request Review Checklist

Every pull request is reviewed against the SRS, the design models and the traceability matrix before it is merged. The reviewer copies the relevant sections into a review comment and marks each line ✅, ❌ (with a note) or n/a.

## 1. Every PR

- [ ] The PR targets the right milestone and links its issue(s) (`Closes #n`).
- [ ] The title follows Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `ci:`, `refactor:`, `chore:`).
- [ ] The diff stays inside the folder the PR is about; unrelated changes are split out.
- [ ] Every commit is authored by the repository owner, with no co-author trailers.
- [ ] The description, commits and files read as written by the project author.
- [ ] CI is green.
- [ ] No secrets, tokens, local paths or leftover debug output.

## 2. Requirements PR

Checks from Sommerville §4.6 (requirements validation):

- [ ] **Validity.** Each requirement serves a stated stakeholder need.
- [ ] **Consistency.** No two requirements contradict each other.
- [ ] **Completeness.** Every user role has its functions; every function has its error cases.
- [ ] **Realism.** Each requirement can be built with the chosen stack and free hosting.
- [ ] **Verifiability.** Each requirement has a measurable acceptance criterion. Words like "fast", "easy", "user-friendly" without a number are flagged.
- [ ] Each requirement has a unique, stable ID and a priority (MoSCoW).
- [ ] User requirements and system requirements are both present and linked.
- [ ] Non-functional requirements are split into product, organisational and external requirements (Sommerville figure 4.3).

## 3. Design PR

- [ ] Every use case in the SRS appears in the use case model.
- [ ] Sequence diagrams exist for the main flows (place order, kitchen status change, menu update, cross-tab event delivery).
- [ ] The order state model matches the SRS and covers every terminal state.
- [ ] Every `OrderEngine` operation in the engine contract traces to at least one requirement, and every user-facing requirement has the operations it needs.
- [ ] Every operation documents the error codes it can return, and every error code is reachable by some operation.
- [ ] The permission matrix in the contract matches NFR12 and the role names in the SRS.
- [ ] Money is integer sen everywhere in the contract.
- [ ] Event ordering and recovery (versions, gaps, tabs returning from the background) are specified for NFR11.
- [ ] Architecture decisions are recorded as ADRs with context, decision and consequences.

## 4. Order engine PR

- [ ] New behaviour has unit tests; domain logic was test-driven (test commit before or with the code).
- [ ] Each new `OrderEngine` operation passes the shared contract suite and has a test for every error code it can return.
- [ ] Invalid state transitions are tested and rejected.
- [ ] Authorisation tested: another user's data cannot be read or changed.
- [ ] IndexedDB schema changes come with a version upgrade that keeps existing data, tested from the previous version.
- [ ] The core stays pure: no clock, randomness or I/O inside `fos-core`; the WebAssembly parity suite passes.
- [ ] Errors are typed and map to the contract's error codes; no `unwrap()` or `expect()` outside tests.
- [ ] `clippy -D warnings`, `fmt --check` and `cargo audit` pass.
- [ ] Test functions carry their test case ID (`UT-`, `CT-`, `ST-`, `AT-`).

## 5. Front-end PR

- [ ] Screens match the design specification (layout, tokens, type, spacing) at 375, 768 and 1440 px, in both themes.
- [ ] The design spec's anti-pattern checklist is gone through item by item for each new or changed screen; any hit is fixed or justified.
- [ ] Loading, empty, error and success states exist for each data view.
- [ ] Reduced-motion checks AT-03 to AT-10 pass (see [frontend strategy §6](test-strategy-frontend.md#6-motion-and-reduced-motion)).
- [ ] axe scan clean; keyboard journey passes; focus visible; live regions announce status.
- [ ] Contrast of any new colour pair checked against WCAG AA.
- [ ] Engine types come from `engine-api.ts`, not hand-written copies.
- [ ] New interface text is a message key filled in both `messages.en.json` and `messages.ms.json`, not text written in the component; stall-entered names and descriptions, and only the four hand-written tags (Tutup, Habis, Baru, Siap), carry `translate="no"`, and each tag is followed by its meaning in the chosen language (FR22, NFR14; [frontend strategy §9](test-strategy-frontend.md#9-languages-fr22-nfr14)).
- [ ] Fonts, images and the WebAssembly file are served from the site itself (ST-08 blocks other origins).
- [ ] Performance budget met (Lighthouse CI); heavy effects lazy-loaded.
- [ ] Visual baselines updated only on purpose, with the reason stated.
- [ ] Test titles carry their test case ID (`UT-`, `CT-`, `ST-`, `AT-`).

## 6. Repository setup PR (workflows, templates)

- [ ] Workflows use pinned action versions and the least permissions needed.
- [ ] CI runs on pull requests and on pushes to `main`.
- [ ] The release workflow builds from a tag, attaches artefacts and uses the changelog entry for notes.
- [ ] Issue forms include a bug form with severity, steps, expected and actual result, and requirement ID.
- [ ] Labels include type, severity, area and priority.

## 7. Review outcome

```text
Reviewed against: SRS <commit>, design <commit>, traceability <commit>
Result: Approve | Request changes
Blocking findings:
  1. …
Non-blocking:
  1. …
```
