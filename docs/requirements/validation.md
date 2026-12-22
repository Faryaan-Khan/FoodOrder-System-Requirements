# Requirements validation

Part of the [Food Ordering System requirements](README.md). Validation checks that the requirements define the system the stakeholders actually want, before design and code make errors expensive (Sommerville, *Software Engineering*, 10th ed., §4.6). This file holds the checklist, the techniques used, and the record of the review of catalogue version 1.10.0.

## 1. Checks

Sommerville lists five checks for a requirements document. Each is applied to every requirement in [`requirements.yml`](requirements.yml).

| Check | Question asked of each requirement |
|---|---|
| Validity | Does it meet a real need of a named stakeholder? |
| Consistency | Does it contradict any other requirement, the glossary or the models? |
| Completeness | Does it cover every case its users meet, including errors? Is anything missing overall? |
| Realism | Can it be built with the agreed technology, budget and time? |
| Verifiability | Can a test or inspection show it is met, using its fit criteria? |

## 2. Techniques

| Technique | How it was applied |
|---|---|
| Requirements review | Each requirement read against the checklist in section 3 by the requirements author, then by the testing and QA review of the pull request |
| Automated checks | [`tools/trace.py`](tools/trace.py) checks ids, fields, priorities, dependencies, cycles and use case links on every change; CI runs it with `--check` |
| Prototyping | Paper prototype walkthrough P1 of cart and checkout ([elicitation.md](elicitation.md)) |
| Test-case generation | Every use case has acceptance criteria written as checks ([use-cases.md](use-cases.md)); each requirement lists the tests that verify it |

## 3. Checklist

Use this list for every review. Tick each item for the catalogue as a whole; record failures in section 4.

**Validity**

- [x] V-01 Every requirement names a source session or document.
- [x] V-02 Every requirement serves at least one stakeholder in the [register](stakeholders.md#1-stakeholder-register).
- [x] V-03 Requirements resting on assumed sessions are marked as assumed (SRS assumption AS-01).

**Consistency**

- [x] V-04 No two requirements contradict each other; conflicts found are resolved in [elicitation.md](elicitation.md#4-conflicts-and-how-they-were-resolved).
- [x] V-05 Status names in FR06, FR12, FR14 and FR15 match the order state machine (SRS 7.2).
- [x] V-06 Terms are used as defined in the SRS glossary (cart line, option group, sen, order event).

**Realism**

- [x] V-07 Every requirement can be met with free services and static hosting; real payment processing was found unrealistic and replaced by the simulated payment of FR09.
- [x] V-08 Performance targets are measured on a defined reference device profile (NFR01, NFR02).

**Completeness**

- [x] V-09 Every use case has alternative flows for its error cases.
- [x] V-10 Every actor in the use case diagram has at least one use case, and every use case is linked to a requirement (checked by `tools/trace.py`).
- [x] V-11 Every non-functional class Sommerville names that applies is covered: efficiency (NFR01, NFR02, NFR11), usability (NFR03, NFR10), dependability (NFR06, NFR13), security (NFR04, NFR12), portability (NFR07), organisational (NFR08, NFR09), legislative (NFR05).

**Verifiability**

- [x] V-12 Every system requirement uses "shall" and has at least one fit criterion.
- [x] V-13 Every fit criterion names a measurable value or an observable result; no "fast", "easy" or "user-friendly" without a number.
- [x] V-14 Every requirement lists at least one test identifier.

**Traceability**

- [x] V-15 Every requirement links to use cases, design elements, tests and a release in the [traceability matrix](traceability.md).
- [ ] V-16 Every requirement has a GitHub issue. Open for FR22 and NFR14 until their issues are opened.

## 4. Review record, catalogue 1.10.0

| ID | Finding | Check | Requirement | Resolution |
|---|---|---|---|---|
| VR-01 | Real card payment needs a merchant account and a server, breaking the zero budget | V-07 | FR09 | Simulated card and cash on delivery; real payment recorded as WH-01 |
| VR-02 | FR06 listed no Ready, Rejected or Cancelled status, while FR12, FR14 and FR15 need them | V-05 | FR06 | Change request CR-02 |
| VR-03 | FR15 and FR06 depended on each other | V-04 | FR06, FR15 | FR15 now depends on FR14 only |
| VR-04 | FR02's user story promised stalls "that deliver to me", but no requirement defined delivery areas | V-04 | FR02 | Story reworded; single delivery zone recorded as assumption AS-03 and WH-07 |
| VR-05 | FR05 named a service fee without a rule for its amount | V-13 | FR05 | Change request CR-01: flat RM 0.50 by default, set by the administrator |
| VR-06 | "Mid-range phone" in NFR01 and "reference device" in NFR02 were undefined | V-08, V-13 | NFR01, NFR02 | Reference device profile defined in NFR01 and the glossary |
| VR-07 | Interviews, workshop and prototype review were cited as if held with real users | V-03 | 25 requirements | Sources relabelled as assumed persona-based sessions; interview script added |
| VR-08 | No requirement covered the stall side the stakeholders need | V-09 | | FR14-FR18 added |
| VR-09 | Customisation existed only as free-text notes | V-09 | FR04, FR08 | FR13 added |
| VR-10 | Kitchen and admin screens had no access rule | V-11 | | NFR12 added |
| VR-11 | The original issues described many restaurants with delivery while the design direction showed a single stall | V-04 | All | Project owner chose a hawker centre: many stalls in one app with delivery (CR-03) |
| VR-12 | No requirement said who creates stall staff accounts | V-09 | FR18, NFR12 | Administrator creates the stall and its owner account (FR18); the owner creates staff accounts (FR20) |
| VR-13 | Kitchen rejection reasons were an undefined "fixed list" | V-13 | FR14 | Reasons defined: sold out, too busy, closing soon, cannot deliver to the address |
| VR-14 | Merging an identical item could push a line past 20 with no rule | V-09 | FR04 | Merged quantity must also be 1 to 20; otherwise rejected and cart unchanged |
| VR-15 | "Rounded to the nearest sen" never applied to flat fees | V-13 | FR05 | All amounts integer sen with no rounding step |
| VR-16 | "Next address" was ambiguous | V-13 | FR11 | Most recently added remaining address |
| VR-17 | Deleting all records conflicted with stalls keeping their order history | V-04 | NFR05 | Account data deleted; past orders anonymised as "Deleted customer" |
| VR-18 | "Within 7 days" had no boundary | V-13 | FR19 | 604 800 seconds from Delivered; exactly 7 days accepted |
| VR-19 | The service fee was said to be configurable, but no requirement covered the setting | V-09 | FR05, FR18 | FR18 now covers setting the fee, with a fit criterion |
| VR-20 | NFR02 promised 60 fps but no fit criterion measured frame time | V-13 | NFR02 | 95% of frames at or under 16.7 ms during the main animations |
| VR-21 | No requirement said how the first administrator and stall owners get accounts with no server | V-09 | FR18, NFR04 | First-run set-up and sample centre (FR21, CR-05); risk accepted as SRS assumption AS-05 |
| VR-22 | A language switch alone would let screens mix languages | V-09 | FR22 | NFR14 added with a build check for missing translations |

## 5. Sign-off

The catalogue becomes the baseline for a release when the pull request that changes it is approved by the testing and QA review and merged by the project owner. Requirements with status `proposed` are confirmed to `baselined` in that merge.
