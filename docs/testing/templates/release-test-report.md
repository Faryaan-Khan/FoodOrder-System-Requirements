# Release Test Report — vX.Y.Z

| Field | Value |
|---|---|
| Release | vX.Y.Z |
| Milestone | <link> |
| Commit | `<sha>` |
| Date | YYYY-MM-DD |
| SRS version | `<commit>` |
| Engine contract | `<commit>` |

## 1. Summary

One paragraph: what this release adds, the overall result, and the acceptance decision.

## 2. Requirements coverage

| Requirement | Test cases | Result | Notes |
|---|---|---|---|
| FR05 | UT-CORE-04, CT-CHECKOUT-01, ST-03 | Pass | |

## 3. Automated test results

| Suite | Tests | Passed | Failed | Skipped | Coverage |
|---|---|---|---|---|---|
| Order engine unit (cargo test) | | | | | |
| WebAssembly parity | | | | | n/a |
| Engine host and contract | | | | | |
| Front-end unit + component | | | | | |
| E2E (Chromium / Firefox / WebKit / mobile) | | | | | n/a |
| Accessibility (axe) | | | | | n/a |
| Motion (AT-03–AT-10) | | | | | n/a |
| Visual regression | | | | | n/a |

## 4. Acceptance test plan for this release

Testers, devices, scenarios and dates.

## 5. Scenario and acceptance results

| Scenario | Tests | Result | Notes |
|---|---|---|---|
| SC-01 | AT-01 … AT-04 | | |

## 6. Performance

| NFR | Target | Measured | Result |
|---|---|---|---|
| NFR01 | LCP ≤ 2.5 s; initial JS ≤ 250 KB gzip | | |

## 7. Manual checks

- Screen reader pass (tool, browser, result):
- Reduced-motion pass (result):
- Design conformance and anti-pattern review (result):

## 8. Defects

| Issue | Severity | Status | In release notes |
|---|---|---|---|

## 9. Waivers

| Item | Reason | Agreed by |
|---|---|---|

## 10. Release gate

Paste the completed [release gate checklist](../release-gate.md).

## 11. Acceptance decision

```text
Result: Accepted | Rejected
Reason:
Signed: Faryaan Khan, YYYY-MM-DD
```
