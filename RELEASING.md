# Releasing

Each version is built on its own branch, `release/vX.Y.Z`, and reaches `main`
through one pull request. Release branches are stacked: each one starts from
the release before it, so they must be merged in order.

## Merge order

1. v0.1.0 Requirements baseline
2. v0.2.0 Architecture skeleton
3. v0.3.0 Browse
4. v0.4.0 Accounts
5. v0.5.0 Cart and checkout
6. v0.6.0 Tracking
7. v1.0.0 Release

Rules for every release pull request:

- Merge with **Create a merge commit**, not squash or rebase. The next
  release branch already contains these commits; squashing would make
  GitHub show them again and cause conflicts.
- Merge only when the CI check is green and the milestone has no open
  issues other than ones moved to a later milestone.
- After merging, delete the release branch. GitHub then retargets the next
  release pull request to `main` automatically.

## Publishing a release

After the release pull request is merged:

1. Open **Actions**, choose the **Release** workflow and select
   **Run workflow** on `main`.
2. Enter the version, for example `v0.1.0`.
3. The workflow tags the merge commit, takes the notes for that version from
   `CHANGELOG.md` and publishes the GitHub release.
4. Close the milestone.

## Versioning

Versions follow [Semantic Versioning 2.0.0](https://semver.org):

- **MAJOR** for an incompatible change to the API contract or stored data.
- **MINOR** for new requirements delivered in a backwards compatible way.
- **PATCH** for fixes that change no requirement.

Before 1.0.0 every milestone is a MINOR release. A fix to a published
release is made on a `hotfix/vX.Y.Z` branch from its tag and released as a
PATCH.
