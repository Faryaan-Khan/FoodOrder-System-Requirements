# Changelog

All notable changes to this project are recorded here.

The format follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/). Each release corresponds to a milestone; see [CONTRIBUTING.md](CONTRIBUTING.md#versioning-and-releases).

## [Unreleased]

### Added

- Web front end skeleton in `frontend/`: React app shell with routes for stalls, cart, checkout, orders, kitchen and stall management; motion that follows the device's reduced-motion setting with an in-app override; and the engine host plumbing for the in-browser order engine (Web Worker, IndexedDB with version checks, live updates between tabs, PBKDF2 password hashing).
- Engine host that serves the whole engine contract from a Web Worker on top of the Rust core: accounts with per-tab sessions, addresses, the catalogue, the device cart, checkout with idempotency and price checks, kitchen moves with version checks, the simulated delivery provider, stall management, staff accounts and administration.
- First-run screen choice between setting up your own centre and loading a sample centre with sample sign-ins, since every browser holds its own data.
- Engine check screen at the start page: shows that the order rules run as the Rust core in WebAssembly inside a Web Worker with IndexedDB storage, and loads the sample centre to list its stalls.

## [0.1.0] - 2026-12-20

Requirements baseline. No application code yet: this release fixes what the
system must do, how it is designed and how it will be verified.

### Added

- Issue forms for functional and non-functional requirements, user stories, change requests, bug reports and engineering tasks.
- Pull request template with a traceability and verification checklist.
- Label set covering requirement type, area, priority, non-functional category, requirement status and bug severity, kept in `.github/labels.yml`.
- Milestones for v0.1.0 to v1.0.0.
- CI for documentation, the React front end and the Rust code, which runs each part once its folder exists.
- Pull request checks for Conventional Commits titles, branch names and area labels.
- GitHub Pages deployment of the front end from `main`.
- A manual **Release** workflow that tags `main`, publishes notes from this changelog with a link to the live app and built files attached, and closes the milestone.
- Dependabot updates for GitHub Actions, npm and Cargo.
- `CONTRIBUTING.md` with the branch, commit, pull request, versioning, release and change control rules, and `SECURITY.md`.
- Requirements engineering documents in `docs/requirements/`: stakeholders and personas, elicitation record, SRS, 14 use cases, validation record and a traceability matrix generated from the requirements catalogue.
- Requirements catalogue `docs/requirements/requirements.yml` with 20 functional and 13 non-functional requirements, each tracked by an issue (#1 to #33, #35).
- System models and architecture in `docs/design/`: context, use case, sequence, structural, state machine and data models, the architecture description, 12 architecture decision records and the TypeScript engine contract.
- Test plan in `docs/testing/`: test strategy for the Rust core and the front end, 87 test cases covering every acceptance criterion, acceptance tests, the release gate and a review checklist.
- README with the process, documentation map and release plan, and `RELEASING.md` with the merge order and release steps.

### Changed

- FR14: the kitchen queue groups orders as New, Accepted, Preparing and Ready (change request CR-04).

[Unreleased]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/releases/tag/v0.1.0
