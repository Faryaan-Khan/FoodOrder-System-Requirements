# Release Gate Checklist

Run this checklist on the release pull request before a version is tagged. Copy it into the release test report (`docs/testing/reports/vX.Y.Z.md`) and tick each line. A line that cannot be ticked needs a written waiver with a reason, or the release waits.

## 1. Scope and traceability

- [ ] Every requirement scheduled for this milestone is listed in the release test report.
- [ ] Every listed requirement has at least one test case in [traceability.md](traceability.md), and every test case passes.
- [ ] No test references a requirement ID that no longer exists in the SRS.
- [ ] Every issue in the milestone is closed or moved to a later milestone with a note.

## 2. Build and automated tests

- [ ] CI is green on the release commit for every workflow.
- [ ] Order engine: format, lint, unit, WebAssembly parity, coverage and audit jobs pass.
- [ ] Front end: lint, type check, unit, component, engine contract, E2E (all browser projects), accessibility, motion, visual and audit jobs pass.
- [ ] `python3 docs/testing/tools/trace.py verify` passes: no fit criterion without a test, generated files up to date.
- [ ] Coverage thresholds met (see [test plan §6.2](test-plan.md#62-exit-criteria-a-release-may-be-tagged-when)).

## 3. Release testing

- [ ] Requirements-based tests run and recorded.
- [ ] Scenario tests run and recorded.
- [ ] Performance tests run; each measured value is recorded next to its target.
- [ ] Manual screen reader pass done on the core journey.
- [ ] Reduced-motion pass done on every animated screen.

## 4. Design conformance (front-end releases)

- [ ] Screens match the design specification at 375, 768 and 1440 px in both themes.
- [ ] The design spec's anti-pattern checklist is reviewed for every new or changed screen, and the result is recorded.
- [ ] Visual regression baselines changed only on purpose, with the reason in the PR.

## 5. Repository hygiene

- [ ] Every commit in the release is authored by the repository owner, with no co-author trailers.
- [ ] The PR description, commit messages, changelog and release notes read as written by the project author.
- [ ] `CHANGELOG.md` has an entry for this version in Keep a Changelog format.
- [ ] Version numbers match across `Cargo.toml`, `package.json` and the tag (Semantic Versioning).
- [ ] No secrets, local paths or debug output in the diff.

## 6. Defects

- [ ] No open Critical or High defects against this milestone.
- [ ] Open Medium and Low defects are listed as known issues in the release notes.

## 7. Acceptance

- [ ] Acceptance scenarios run on the preview deployment (see [acceptance-tests.md](acceptance-tests.md)).
- [ ] Product owner decision recorded: **Accepted** / **Rejected**.
- [ ] Release test report linked from the GitHub Release notes.
