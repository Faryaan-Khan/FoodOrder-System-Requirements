# Contributing

This repository follows a plan-driven, incremental process in the style of Sommerville's *Software Engineering*: requirements are elicited, specified and validated first, then baselined and placed under change control, and the system is delivered in small increments, one release per milestone, each verified against the requirements it implements.

## Contents

1. [Process at a glance](#process-at-a-glance)
2. [Issues and labels](#issues-and-labels)
3. [Branches](#branches)
4. [Commits](#commits)
5. [Pull requests](#pull-requests)
6. [Versioning and releases](#versioning-and-releases)
7. [Changing a baselined requirement](#changing-a-baselined-requirement)
8. [Definition of done](#definition-of-done)
9. [Project board](#project-board)
10. [Hosting](#hosting)
11. [Repository settings](#repository-settings)

## Process at a glance

| Sommerville activity | Where it lives in this repository |
|---|---|
| Requirements elicitation and analysis | `docs/requirements/` (stakeholders, personas, elicitation notes) |
| Requirements specification | `docs/requirements/srs.md`, `docs/requirements/requirements.yml`, one issue per requirement |
| Requirements validation | Validation checklist in `docs/requirements/`, review on the SRS pull request |
| Requirements management | `status : baselined` and `status : changed` labels, change request issues |
| System modelling and architecture | `docs/design/` (context, use case, sequence, state and class models, architecture, API contract) |
| Implementation | `frontend/` (React and TypeScript), `backend/` (Rust) |
| Verification and validation | `docs/testing/` (test plan, test cases), CI on every pull request |
| Software evolution | Milestones, releases and `CHANGELOG.md` |

Every requirement has an ID (`FR01`, `NFR04`). The ID is the thread that ties an issue to its design element, its code, its tests and the release that shipped it.

## Issues and labels

Open issues from the templates under **Issues > New issue**:

| Template | Use it for | Title |
|---|---|---|
| Functional requirement | Something the system shall do | `FR13 - Short name` |
| Non-functional requirement | A measurable constraint | `NFR11 - Short name` |
| User story | A slice of behaviour that delivers one or more requirements | `Story: ...` |
| Change request | Changing a baselined requirement | `CR: ...` |
| Bug report | Behaviour that breaks a requirement or test case | `Bug: ...` |
| Engineering task | Process, architecture, test or documentation work | `Task: ...` |

Labels come in families. Each issue gets one `type :` label, one `priority :` label, an `nfr :` label for non-functional requirements, and an `area :` label once it is clear which part of the system it touches. The full list is in [`.github/labels.yml`](.github/labels.yml); the **Sync labels** workflow applies it.

| Family | Values |
|---|---|
| `type :` | functional, non-functional, user-story, change-request, architecture, test, process |
| `area :` | docs, web, core, ci |
| `priority :` | High (must), Medium (should), Low (could) |
| `nfr :` | performance, security, usability, dependability, maintainability |
| `status :` | baselined, changed, blocked |
| `severity :` | critical, high, medium, low (bugs only) |

Every issue belongs to the milestone of the release that will deliver it.

## Branches

`main` always builds and is what the production site on Vercel serves. Nobody pushes to it directly; every change arrives through a pull request.

Name branches `type/short-description` in lower case with hyphens:

| Prefix | For |
|---|---|
| `feat/` | New behaviour, for example `feat/cart-drawer` |
| `fix/` | Bug fixes, for example `fix/cart-total-rounding` |
| `docs/` | Requirements or other documentation, for example `docs/requirements-srs` |
| `design/` | System models and architecture, for example `design/system-models-architecture` |
| `test/` | Tests only |
| `refactor/`, `perf/` | Internal changes with no new behaviour |
| `ci/`, `chore/` | Workflows, tooling, dependencies, housekeeping |
| `release/` | Release preparation, for example `release/v0.3.0` |
| `hotfix/` | Urgent fix to a released version, for example `hotfix/v0.3.1` |

The **PR checks** workflow rejects other branch names.

## Commits

Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>(<scope>): <summary in the imperative, lower case, no full stop>

<optional body: what and why, wrapped at 72 characters>

Refs: FR04, NFR06
Closes #4
```

| Type | Meaning | Version effect after 1.0.0 |
|---|---|---|
| `feat` | New user-visible behaviour | minor |
| `fix` | Bug fix | patch |
| `docs` | Documentation only | none |
| `test` | Tests only | none |
| `refactor`, `perf`, `style` | No behaviour change | none (perf may be patch) |
| `build`, `ci`, `chore` | Tooling and housekeeping | none |
| `revert` | Reverts an earlier commit | depends |

Scopes: `req` (or `requirements`), `design`, `test`, `web`, `core`, `api`, `ci`, `deps`, `release`.

A breaking change adds `!` after the type or scope (`feat(api)!: rename order status values`) and a `BREAKING CHANGE:` footer explaining the migration.

## Pull requests

- One topic per pull request, small enough to review in one sitting.
- The title is a Conventional Commit, because topic pull requests are squash merged and the title becomes the commit.
- Fill in the template: link the issue with `Closes #n`, list the requirement IDs, and say how the change was verified.
- Set the milestone to the release the change belongs to.
- **CI** (docs, front end, Rust) and **PR checks** (title, branch name) must pass.
- UI changes include a screenshot or a short recording and are checked against the design spec, including reduced motion and keyboard use.
- Do not edit `CHANGELOG.md` in a topic pull request. Describe anything a user would notice under a **Changelog** heading in the pull request description; those lines are collected into `CHANGELOG.md` in the `chore(release)` commit.

Merging is done by the repository owner. Topic pull requests into a `release/` branch use **Squash and merge**. Release pull requests (`chore(release): vX.Y.Z`) into `main` use **Create a merge commit**, because each release branch builds on the last and squashing would make every later release pull request conflict; see [RELEASING.md](RELEASING.md).

## Versioning and releases

Versions follow [Semantic Versioning 2.0.0](https://semver.org/). Tags are `vMAJOR.MINOR.PATCH`.

- Before `1.0.0`, each milestone is a minor release (`v0.1.0`, `v0.2.0`, ...). Anything may change between minor versions, and 0.x releases are marked as pre-releases.
- `v1.0.0` is the first release that meets every *must* requirement and passes release testing.
- After `1.0.0`: a breaking change bumps MAJOR, a new feature bumps MINOR, a fix bumps PATCH.
- A fix to an already released 0.x version bumps PATCH (`v0.3.1`).
- Pre-release candidates use a suffix: `v1.0.0-rc.1`.

### Milestones

| Milestone | Delivers |
|---|---|
| v0.1.0 Requirements baseline | Elicitation, SRS, use cases, system models, architecture, test plan, traceability, repository process and CI |
| v0.2.0 Architecture skeleton | Walking skeleton of the client and the Rust core, design tokens, CI/CD and deployment |
| v0.3.0 Browse | Restaurant list by rating, menus, search and filter |
| v0.4.0 Accounts | Registration, sign in, delivery addresses |
| v0.5.0 Cart and checkout | Cart, cart editing, simulated payment, order placement |
| v0.6.0 Tracking | Live order tracking, cancellation, order history |
| v1.0.0 Release | Release testing, non-functional requirement verification, user testing and polish |

### Cutting a release

1. Check that every issue in the milestone is closed or moved to a later milestone.
2. Open a pull request from `release/vX.Y.Z` that moves the **Unreleased** entries in `CHANGELOG.md` under a new heading `## [X.Y.Z] - YYYY-MM-DD`, updates the comparison links at the bottom, and bumps the version in `frontend/package.json` and `backend/Cargo.toml` if they exist. Title it `chore(release): vX.Y.Z`.
3. Merge it once CI passes.
4. Go to **Actions > Release > Run workflow**, enter `X.Y.Z` and run it on `main`.

The workflow checks the version is valid and newer than the last tag, takes the release notes from `CHANGELOG.md`, adds the automatically generated list of merged pull requests, attaches a zip of the documentation and of the built web app, tags `main`, publishes the release and closes the milestone.

## Changing a baselined requirement

Once the SRS for `v0.1.0` is merged, requirements carry `status : baselined` and change only through a change request:

1. Open a **Change request** issue with the current wording, proposed wording, reason and impact analysis.
2. The change is accepted, rejected or deferred on the issue.
3. If accepted, one pull request updates the SRS, `requirements.yml`, the affected design and tests, and the requirement issue. The requirement issue's label moves from `status : baselined` to `status : changed`, and the SRS records the version history.

## Definition of done

An issue is done when:

- the change is merged to `main` through a reviewed pull request with passing CI;
- the acceptance criteria on the issue are ticked;
- tests that verify the requirement exist and pass, and their IDs appear in the traceability matrix;
- user-facing behaviour matches the design spec on a phone and a desktop width, with keyboard access and reduced motion respected;
- user-visible changes are described under **Changelog** in the pull request description.

## Project board

The repository's work is tracked on a GitHub Projects board with these columns:

| Status | Meaning |
|---|---|
| Backlog | Specified, not planned for the current release |
| Ready | Planned for the current milestone, nothing blocking it |
| In progress | A branch exists |
| In review | A pull request is open |
| Done | Merged or closed |

Views: **Board** (by status), **By release** (table grouped by milestone), **Requirements** (filtered to `type : functional` and `type : non-functional`, showing priority and status) and **Roadmap** (milestones on a timeline).

## Hosting

The app is a set of static files hosted on [Vercel](https://vercel.com) (ADR-0013). It is built in GitHub Actions, because Vercel's build machines have no Rust toolchain for the WebAssembly core, and uploaded with the Vercel CLI (`vercel build`, then `vercel deploy --prebuilt`).

- Every pull request from this repository gets a preview, linked in a comment and as **View deployment** on the pull request. Pull requests from forks get none.
- The `staging` branch is the review copy. Every push to it deploys a preview and points the fixed address `https://foodorder-system-staging.vercel.app` at it, so the link stays the same between pushes. Changes are tried there first: each one is a normal topic branch cut from the next release branch, merged into `staging` for review, and, once it looks right, opened as a pull request into that release branch like any other. `staging` itself is never merged into a release branch or into `main`, and it gets `main` merged in after each release. To use another address, set the repository variable `VERCEL_STAGING_HOST`.
- Every push to `main` deploys production.
- `frontend/vercel.json` sets the security headers, caching and the rewrite that lets client-side routes load on refresh, and turns off Vercel's own Git builds.

### One-time setup

1. Sign up at [vercel.com/signup](https://vercel.com/signup) with **Continue with GitHub** and pick the free **Hobby** plan.
2. In Vercel, open **Account Settings > Tokens**, create a token (for example `foodorder-github-actions`) for your personal account, and copy it.
3. In this repository, open **Settings > Secrets and variables > Actions > New repository secret** and save it as `VERCEL_TOKEN`.
4. Open **Actions > Deploy to Vercel > Run workflow**. With only the token set, the run creates the Vercel project `foodorder-system` and prints `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` in its summary. Save both as repository secrets the same way.
5. After the first deploy from `main`, copy the production address from the Vercel project page (usually `https://foodorder-system.vercel.app`) and save it under **Settings > Secrets and variables > Actions > Variables** as `LIVE_APP_URL`. The **Release** workflow puts it at the top of each release's notes.
6. Optional: Vercel asks visitors to sign in before they can open preview addresses. To make previews public, turn off **Vercel Authentication** under the project's **Settings > Deployment Protection**.

To use another project name, set the repository variable `VERCEL_PROJECT_NAME` before step 4.

## Repository settings

Settings that sit with the repository owner:

- **Rules for `main`** (Settings > Rules > Rulesets, or Settings > Branches): require a pull request before merging, require the status checks **CI passed** and **Conventional Commits title**, block force pushes and deletion. Leave required approvals at 0 while there is a single maintainer, since GitHub does not let an author approve their own pull request.
- **Merge button** (Settings > General > Pull Requests): allow squash merging and merge commits, turn off rebase merging, default the squash commit message to the pull request title, and tick *Automatically delete head branches*.
- **Hosting**: see [Hosting](#hosting).
- **Security** (Settings > Code security): turn on Dependabot alerts, Dependabot security updates and private vulnerability reporting.
