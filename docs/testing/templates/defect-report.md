# Defect Report Template

Defects are filed as GitHub issues with the bug report form. The form asks for these fields.

| Field | Value |
|---|---|
| Title | `[Area] Short description of the wrong behaviour` |
| Severity | Critical / High / Medium / Low (see [test plan §7](../test-plan.md#7-defect-management)) |
| Requirement | `FR-…` or `NFR-…` that is not met |
| Test case | Test case ID that failed, if any |
| Version / commit | Tag or commit SHA |
| Environment | Local / CI / preview / production; browser and device |
| Steps to reproduce | 1. … 2. … |
| Expected result | What the requirement says should happen |
| Actual result | What happened, with screenshot, log or trace |
| Frequency | Always / intermittent (n of m runs) |
