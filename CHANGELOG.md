# Changelog

All notable changes to this project are recorded here.

The format follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/). Each release corresponds to a milestone; see [CONTRIBUTING.md](CONTRIBUTING.md#versioning-and-releases).

## [Unreleased]

## [0.5.1] - 2026-12-24

Smoother movement through the whole app, a question before the cart lets go of
a dish, and a fix for the blank cart page on laptops.

### Changed

- Moving between screens is one smooth change on phones and laptops: the old screen fades where it was, the new one follows, and Back returns without a slide (NFR02). (#93)
- The cart closes up smoothly after a dish leaves, quantities slide as they change, and buttons respond to a press (NFR02). (#93)
- The customer screens load ahead in the background, so opening one doesn't wait for a download, unless the browser asks to save data. (#93)

### Fixed

- On laptops, opening the cart from a stall with a dish in the order showed a blank screen with the cart far below it. (#93)
- On the live site the old screen pushed the new one down for a moment at every change, because the Content Security Policy blocks the style tag the animation library uses. The app now does this itself, and the previewed build sends the live site's headers so the browser tests catch it (NFR01, NFR04). (#93)
- Pressing minus on the last one of a dish, or Remove, asks before it leaves the cart (FR08). (#93)

## [0.5.0] - 2026-12-24

Cart and checkout. Customers can order: choose a dish's options, fill a cart,
check out to an address and pay with cash on delivery or a practice card. The
app also speaks Bahasa Melayu and has a laptop layout.

### Added

- Add a dish to the cart with its options, a quantity and a note; adding from a second stall asks before it replaces the cart (FR04, FR13). (#91)
- A cart on an order pad: change quantities and notes, remove dishes or clear it, with the totals updated as you go; the cart survives a reload (FR08, NFR06). (#91)
- Check out to a saved or new address and pay with cash on delivery or a practice card, which is checked in the page and never stored (FR05, FR09, NFR04). (#91)
- An order confirmation and a list of your orders. (#91)
- Engine rules for the cart and checkout in the Rust core: option choices, line prices, merging lines, cart edits, stored-cart recovery, pricing with the service fee, card format checks and placing an order with a price-change guard (FR04, FR05, FR08, FR09, FR13, NFR04, NFR05, NFR06). (#60)
- Every screen in English and Bahasa Melayu (FR22, NFR14). (#77, #81)
- A laptop layout in one centred column, with two columns of stalls and a menu rail. (#83)
- Each open stall shows when it closes, in red in the last hour. (#84)
- A photo of each sample stall's dish, which opens full size with its photographer credited. (#84, #90)
- The Baru tag on stalls that joined in the last 30 days (FR02). (#90)
- A fixed review address for unreleased work, built from the `staging` branch. (#75)
- A relative-path build of the app for previews inside a frame. (#76)

### Changed

- Sign-in, set-up, dish, account and Settings screens use the full laptop width. (#84)
- Plainer wording, no dots between words and a new page ground in place of cream. (#82)
- Back links say where they go. (#90)

### Fixed

- The tile strip ends on whole tiles and a trim, with the heading below it. (#78)

## [0.4.0] - 2026-12-23

Accounts. A new browser opens on first-run set-up, and customers can create an
account, sign in, keep delivery addresses and delete their account.

### Added

- First-run set-up: a new browser opens on set-up, where you can load the sample centre or set up your own centre and become its administrator; the administrator can remove the sample centre, which brings set-up back (FR21). (#59, #64, #70)
- Create an account or sign in with an email and password; the sample centre's sign-ins are listed on the sign-in page (FR01). (#59, #70)
- Save delivery addresses, edit them and choose a default; removing the default makes the next address the default (FR11). (#59, #70)
- Change your password, sign out, or delete your customer account; past orders stay with the stalls as "Deleted customer" (NFR05). (#70)
- Engine rules for accounts in the Rust core: sign-up and address checks, first-run checks, password changes for temporary passwords, and the role and stall permission check every action goes through (FR01, FR11, FR18, FR20, FR21, NFR12). (#59)
- Sign-up boundary tests and a timing test that measures FR07's search on a 200-stall catalogue (95th percentile under 100 ms). (#73)

### Changed

- The engine host takes the first-run checks from the Rust core, so the browser and the core always agree. (#64)
- Assumption AS-06 is closed by change request CR-07: the sample centre now loads only from "Load sample centre" on the set-up screen. (#71)
- Test case paths for the v0.4.0 cases point at their test files. (#72)

## [0.3.0] - 2026-12-22

Browse. The first version to use: the live site opens on the hawker centre's
stalls in the Kedai kopi look, and every stall, menu and dish can be browsed,
searched and filtered.

### Added

- Stall list ordered by rating, with open stalls first and closed stalls under "Closed now" with their opening time (FR02). (#58, #66)
- Stall menus grouped by section, with prices in RM, diet tags, sold-out dishes and each dish's options and add-on prices (FR03, NFR10). (#66)
- Search across stall, cuisine and dish names, with cuisine and diet filters that clear in one action (FR07). (#58, #66)
- On the first visit the site sets out a sample hawker centre to browse (AS-06). (#66)
- Stall browsing rules in the Rust core: opening state, stall summaries, ranking and catalogue search. (#58)
- The Kedai kopi visual style: design tokens, enamel stall plates and hand-lettered tags, with motion that respects reduced motion (NFR02, NFR03). (#66)
- Component and end-to-end tests for browsing (CT-BROWSE-01 to 03, ST-02). (#66, #67)
- A link to the live app in the README.

### Changed

- The engine check page moved from the start page to Settings. (#66)
- Stall pages open at the top, and Back to the stall list returns to where you were. (#69)
- A stall's plate grows from the tapped row into the stall header from wherever the row was on screen. (#69)

## [0.2.0] - 2026-12-22

Walking skeleton. The React front end, the engine host in a Web Worker and the
Rust order engine compiled to WebAssembly now run together end to end. This
release proves the architecture; the order rules arrive release by release
from v0.3.0, which is the first version with screens to use.

### Added

- Rust order engine workspace in `backend/`: the `fos-core` rules library and the `fos-engine` WebAssembly package. This release's slice formats prices in ringgit from integer sen (NFR10). (#44)
- React and TypeScript front end in `frontend/`: app shell with routes for stalls, cart, checkout, orders, kitchen and stall management, and motion that follows the device's reduced-motion setting with an in-app override (NFR02, NFR03). (#37)
- Engine host that serves the engine contract from a Web Worker on top of the Rust core, with IndexedDB storage and version checks, live updates between tabs and PBKDF2 password hashing. (#43)
- Engine check screen at the start page: shows that the WebAssembly core is loaded, its version, and a price formatted by the Rust core. (#54)
- FR21 first-run set-up and sample centre, specified through change request CR-05 and added to the engine contract with temporary passwords. (#45, #48)
- CI: engine smoke test, front end tests against the real Rust core, Playwright end-to-end tests, and release notes that open with the live app link. (#40, #55)
- MIT licence. (#53)

### Changed

- NFR09: the app is hosted free on Vercel instead of GitHub Pages, with a preview address for every pull request (change request CR-06, ADR-0013). (#55, #56, #57)
- Changelog notes are now written in pull request descriptions and collected into this file at release. (#55)

### Fixed

- The front end's test core implements the first-run checks added to the contract. (#63)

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

[Unreleased]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/compare/v0.5.1...HEAD
[0.5.1]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Faryaan-Khan/FoodOrder-System-Requirements/releases/tag/v0.1.0
