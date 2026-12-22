# Verification and Validation

Testing documentation for the Food Ordering System, following Sommerville, *Software Engineering* (10th ed.), chapter 8, with test documents structured after ISO/IEC/IEEE 29119-3.

| Document | What it holds |
|---|---|
| [test-plan.md](test-plan.md) | Master test plan: scope, approach (inspections, development, release and user testing), entry and exit criteria, environments, tools, roles, risks |
| [test-strategy-core.md](test-strategy-core.md) | How the Rust order engine `fos-core`, its WebAssembly build and the engine host are tested |
| [test-strategy-frontend.md](test-strategy-frontend.md) | How the React client is tested: components, end-to-end, accessibility, motion and reduced motion, visual regression, performance budget |
| [test-cases.yml](test-cases.yml) | Test case catalogue, the single source of truth for test cases |
| [test-cases.md](test-cases.md) | Test case specification, generated from the catalogue |
| [traceability.md](traceability.md) | Each fit criterion of each requirement mapped to the test cases that verify it, generated |
| [acceptance-tests.md](acceptance-tests.md) | Acceptance process and the `UAT-*` scenarios |
| [release-gate.md](release-gate.md) | Checklist every release passes before it is tagged |
| [review-checklist.md](review-checklist.md) | Checklist used to review every pull request against the SRS, design and traceability |
| [templates/](templates/) | Test case, defect report and release test report templates |
| [reports/](reports/) | One release test report per version |

## Keeping traceability current

Requirements and their fit criteria live in `docs/requirements/requirements.yml`; test cases live in `test-cases.yml`. The script below checks one against the other and regenerates the two Markdown views:

```bash
python3 docs/testing/tools/trace.py check    # report gaps and mismatches
python3 docs/testing/tools/trace.py write    # regenerate test-cases.md and traceability.md
python3 docs/testing/tools/trace.py verify   # fail if the generated files are out of date
```

`check` fails when a fit criterion has no test case, when a test case points at a requirement or fit criterion that does not exist, or when a test case ID is duplicated. It warns when a requirement's `tests` field and the catalogue disagree. Because `traceability.md` copies the text of every fit criterion, any change to a fit criterion makes `verify` fail until the mapping is reviewed and the files are regenerated.

Fit criteria are referenced by position, so new criteria are added at the end of a requirement's list.

## Test case ID prefixes

| Prefix | Level |
|---|---|
| `UT` | Unit |
| `CT` | Component and interface |
| `ST` | System and end-to-end |
| `PT` | Performance |
| `AT` | Accessibility and motion |
| `VT` | Visual regression and design tokens |
| `UAT` | User acceptance |
| `CI` | Pipeline and repository checks |

The `where` field of a test case in a release that has not shipped yet is the planned location. The pull request that adds the test updates `where` to the real file, so the catalogue always names files that exist for every shipped release.
