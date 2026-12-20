# Requirements

Requirements for the Food Ordering System: a delivery app for one hawker centre, where customers order from any stall, each stall runs its own kitchen queue, and the centre's administrator manages the stalls. The work follows the requirements engineering process in Sommerville, *Software Engineering*, 10th ed., chapters 4 and 5.

## Documents

| Document | What it holds | Sommerville activity |
|---|---|---|
| [stakeholders.md](stakeholders.md) | Stakeholder register and personas | Elicitation (§4.3) |
| [elicitation.md](elicitation.md) | Process, sessions, conflicts, won't-have list, interview script | Elicitation and analysis (§4.3) |
| [srs.md](srs.md) | Software Requirements Specification: user and system requirements, models, assumptions, change log | Specification (§4.4) |
| [use-cases.md](use-cases.md) | Actors, use case diagram, 14 use cases with flows and acceptance criteria | Specification and modelling (§4.3.2, §5.2) |
| [validation.md](validation.md) | Validation checks, checklist and review record | Validation (§4.6) |
| [traceability.md](traceability.md) | Requirement to source, use case, issue, design, test and release; dependency matrix; coverage | Requirements management (§4.7) |
| [requirements.yml](requirements.yml) | The catalogue: single source of truth for every requirement | All |

## Identifiers

| Prefix | Meaning | Example |
|---|---|---|
| FR | Functional requirement | FR05 Place order |
| NFR | Non-functional requirement | NFR03 Accessibility |
| UC | Use case | UC-05 Check out and pay |
| AC | Acceptance criterion of a use case | AC-05.2 |
| SH | Stakeholder | SH-03 Kitchen staff |
| P- | Persona | P-K1 Hafiz |
| C, K, R, A, P, W | Elicitation session (assumed, persona-based) | C2 |
| D | Source document | D2 PDPA 2010 |
| CF | Stakeholder conflict | CF-01 |
| WH | Won't have in release 1 | WH-01 |
| AS, CO | Assumption, constraint | AS-03 |
| CR | Change request | CR-02 |
| V, VR | Validation check, validation finding | V-07, VR-02 |

IDs are never reused. A deleted requirement keeps its ID with status recorded in the change log.

## Changing a requirement

1. Edit [`requirements.yml`](requirements.yml). Add new fit criteria at the end of a requirement's list, never in the middle, because test cases refer to them by position. For a requirement that is already baselined, add a change request to [SRS section 9](srs.md#9-system-evolution-and-change-log) and set its status to `changed`.
2. Regenerate the SRS requirement sections and the traceability matrix:

   ```bash
   python docs/requirements/tools/trace.py
   ```

3. Check before pushing (CI runs the same command):

   ```bash
   python docs/requirements/tools/trace.py --check
   ```

4. Open a pull request with a `docs(requirements): ...` title and update the matching GitHub issue.
