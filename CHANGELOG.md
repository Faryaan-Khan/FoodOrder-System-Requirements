# Changelog

All notable changes to this project are recorded here.

The format follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/). Each release corresponds to a milestone; see [CONTRIBUTING.md](CONTRIBUTING.md#versioning-and-releases).

## [Unreleased]

### Added

- Issue forms for functional and non-functional requirements, user stories, change requests, bug reports and engineering tasks.
- Pull request template with a traceability and verification checklist.
- Label set covering requirement type, area, priority, non-functional category, requirement status and bug severity, kept in `.github/labels.yml`.
- Milestones for v0.1.0 to v1.0.0.
- CI for documentation, the React front end and the Rust code, which runs each part once its folder exists.
- Pull request checks for Conventional Commits titles, branch names and area labels.
- GitHub Pages deployment of the front end from `main`.
- A manual **Release** workflow that tags `main`, publishes notes from this changelog with built files attached, and closes the milestone.
- Dependabot updates for GitHub Actions, npm and Cargo.
- `CONTRIBUTING.md` with the branch, commit, pull request, versioning, release and change control rules, and `SECURITY.md`.
- Web front end skeleton in `frontend/`: React app shell with routes for stalls, cart, checkout, orders, kitchen and stall management; motion that follows the device's reduced-motion setting with an in-app override; and the engine host plumbing for the in-browser order engine (Web Worker, IndexedDB with version checks, live updates between tabs, PBKDF2 password hashing).
- Engine host that serves the whole engine contract from a Web Worker on top of the Rust core: accounts with per-tab sessions, addresses, the catalogue, the device cart, checkout with idempotency and price checks, kitchen moves with version checks, the simulated delivery provider, stall management, staff accounts and administration. A demo hawker centre of six stalls is written on first run.

[Unreleased]: https://github.com/faryaan-khan/foodorder-system-requirements/commits/main
