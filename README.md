# Food Ordering System

A food ordering system for students and staff around Albukhary International
University, built as a complete software engineering project: from
requirements elicitation to a released, tested and deployed application.

The project follows the process described in Ian Sommerville's
*Software Engineering* (10th edition). Requirements are elicited, specified,
validated and placed under change control before design; the system is
modelled and its architecture chosen before implementation; and every
increment is delivered as a tested, versioned release.

## Contents

- [Process](#process)
- [Documentation](#documentation)
- [Releases](#releases)
- [Requirements at a glance](#requirements-at-a-glance)
- [Repository layout](#repository-layout)
- [Working on the project](#working-on-the-project)

## Process

The system is developed incrementally with a plan-driven requirements
baseline (Sommerville, chapters 2 and 4):

1. **Requirements engineering.** Stakeholders are identified, requirements
   are elicited through interviews, scenarios and prototype reviews, then
   specified as user and system requirements, validated and baselined.
2. **System modelling and architecture.** Context, interaction, structural
   and behavioural models are drawn in UML, and the architecture is chosen
   and recorded as architecture decision records.
3. **Incremental delivery.** Each release implements a group of requirements,
   is built on its own release branch and reaches `main` through one reviewed
   pull request.
4. **Verification and validation.** Development, release and user testing
   are planned up front; each requirement is traced to the tests that verify
   it.
5. **Evolution.** Changes to baselined requirements go through a change
   request, and every release is recorded in the changelog.

Every requirement is a GitHub issue, every release is a milestone, and every
change passes continuous integration before it can be merged.

## Documentation

| Area | Where |
|---|---|
| Requirements catalogue (source of truth) | [`docs/requirements/requirements.yml`](docs/requirements/requirements.yml) |
| Requirements engineering documents (elicitation, SRS, use cases, validation, traceability) | [`docs/requirements/`](docs/requirements/) |
| System models and architecture | [`docs/design/`](docs/design/) |
| Test plan and test reports | [`docs/testing/`](docs/testing/) |
| How to contribute | [`CONTRIBUTING.md`](CONTRIBUTING.md) |
| How releases are merged and published | [`RELEASING.md`](RELEASING.md) |
| Release history | [`CHANGELOG.md`](CHANGELOG.md) |

## Releases

Versions follow [Semantic Versioning](https://semver.org). Each release has
its own milestone, branch (`release/vX.Y.Z`) and pull request.

| Version | Theme | Requirements |
|---|---|---|
| v0.1.0 | Requirements baseline | Documentation, process and CI only |
| v0.2.0 | Architecture skeleton | NFR08, NFR09 |
| v0.3.0 | Browse | FR02, FR03, FR07, NFR10 |
| v0.4.0 | Accounts | FR01, FR11, NFR05 |
| v0.5.0 | Cart and checkout | FR04, FR05, FR08, FR09, NFR04, NFR06 |
| v0.6.0 | Tracking | FR06, FR10, FR12 |
| v1.0.0 | Release | NFR01, NFR02, NFR03, NFR07, release and user testing |

## Requirements at a glance

| ID | Requirement | Priority | Release |
|---|---|---|---|
| [FR01](../../issues/1) | User registration and sign in | Must | v0.4.0 |
| [FR02](../../issues/2) | Restaurant list ordered by rating | Must | v0.3.0 |
| [FR03](../../issues/3) | View restaurant menu | Must | v0.3.0 |
| [FR04](../../issues/4) | Add items to cart | Must | v0.5.0 |
| [FR05](../../issues/5) | Place order | Must | v0.5.0 |
| [FR06](../../issues/6) | Track order status | Must | v0.6.0 |
| [FR07](../../issues/7) | Search and filter | Should | v0.3.0 |
| [FR08](../../issues/8) | Edit cart | Must | v0.5.0 |
| [FR09](../../issues/9) | Simulated payment | Must | v0.5.0 |
| [FR10](../../issues/10) | Order history and reorder | Should | v0.6.0 |
| [FR11](../../issues/11) | Delivery addresses | Must | v0.4.0 |
| [FR12](../../issues/12) | Cancel order | Could | v0.6.0 |
| [NFR01](../../issues/13) | Load performance | Must | v1.0.0 |
| [NFR02](../../issues/14) | Responsiveness and smooth motion | Must | v1.0.0 |
| [NFR03](../../issues/15) | Accessibility (WCAG 2.2 AA) | Must | v1.0.0 |
| [NFR04](../../issues/16) | Security of credentials and payment data | Must | v0.5.0 |
| [NFR05](../../issues/17) | Personal data protection (PDPA 2010) | Must | v0.4.0 |
| [NFR06](../../issues/18) | Reliability of the cart | Should | v0.5.0 |
| [NFR07](../../issues/19) | Portability and responsive layout | Must | v1.0.0 |
| [NFR08](../../issues/20) | Maintainability | Must | v0.2.0 |
| [NFR09](../../issues/21) | Free hosting | Must | v0.2.0 |
| [NFR10](../../issues/22) | Localisation for Malaysia | Should | v0.3.0 |

## Repository layout

```text
.
├── docs/
│   ├── requirements/   requirements engineering documents and catalogue
│   ├── design/         system models, architecture, API contract
│   └── testing/        test plan and reports
├── backend/            Rust service (from v0.2.0)
├── frontend/           React and TypeScript client (from v0.2.0)
└── .github/            issue and pull request templates, workflows
```

## Working on the project

1. Pick an issue from the current milestone.
2. Branch from the current release branch.
3. Commit with [Conventional Commits](https://www.conventionalcommits.org)
   and reference the issue (`feat(cart): add quantity stepper (#8)`).
4. Open a pull request into the release branch; CI must pass.
5. When a milestone is complete, the release branch is merged into `main`,
   tagged and released.

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the full workflow.

## Author

Faryaan Khan, School of Computing and Informatics, Albukhary International
University.
