# Changelog

## 5.3.1 (2027-01-01)

### Changed

- `real-world-edges.md`: the slow answer, the answers out of order, the refused save and the thing that vanishes while it is open. A feature that saves or sends something always has the first three kinds of scenario.

### Fixed

- `filtered-tests`: a test name and `--test <file>` are filters of `cargo test` and `cargo nextest run`. In 42 denials of the two hooks in one project, 10 were of this kind.
- `no-shell-edit`: a scratch file named by a `for` loop over plain names is free, as in `for n in lint unit; do … > /tmp/$n.txt; done`. It was 3 of the 42.

## 5.3.0 (2026-12-29)

### Changed

- Small code with a test that proves it goes to the small model. The middle one takes the normal item, with more than one part, and the coordinator always reads the diff.

## 5.2.0 (2026-12-29)

### Changed

- Each agent has only the tools of its role. The coders and the testers have `Read`, `Edit`, `Write` and `Bash`. The front-end coder also has the browser of the desktop app, to compare its screen with the mockup. The auditors and the runner have `Read` and `Bash`. They open with less context.
- `no-shell-edit`: a scratch file in the temporary folder is free also with a relative path after a `cd` to that folder, with `sed -i` or `perl -pi`, and through `${TMPDIR:-/tmp}`.
- `english-code` and `test-first` ignore a scratch file in the temporary folder, outside the project.
- The common rules of the agents say how to edit a file, and which runs belong to the coordinator.

### Fixed

- `e2e-container`: the text of a heredoc is data. It no longer counts as an E2E run on the host, unless a shell runs it.

## 5.1.0 (2026-12-23)

An older `.claude/code.json` works as before. A new setup needs the check `advisories`, or the reason why the project cannot have it.

### Added

- `code:setup`: the check `advisories` looks for known vulnerabilities in the dependencies. `lint` now includes the packages that are not used and the licenses outside the list. The tools for JS/TS, PHP, Python, Go and Rust are in `stacks.md`.
- `.claude/code.json`: two optional fields. `verdict` tells an answer of the tool from a network error, and `maxAgeHours` makes a result expire.
- `check.ts`: the state `unknown`, with exit code 75, for a run with no answer. It is never reused, and it does not replace a red result of the same files.
- `stacks.md`: the complete setup of Rust, with `cargo fmt`, Clippy with warnings as errors and `pedantic`, `cargo-deny` and `cargo-machete`. Mutation testing is only on demand, never a check.

### Changed

- `push-gate`: a check that is `unknown` does not deny the push. It warns that the check is not verified, for up to one hour after the run.

## 5.0.0 (2026-12-22)

All the kamoca plugins move to 5.0.0 together, so they share one number again. There is no 4.x. Nothing else changes from 3.0.0.

## 3.0.0 (2026-12-22)

The first release. All the kamoca plugins move to 3.0.0 together, so there is no earlier version of this one. "Changed" compares with the same parts in craft 1.3.1.

### Added

- The plugin, from the parts of `craft` that say how code is written: the principles, ATDD, the test and E2E references, `setup`, `audit`, the codebase map and the code hooks.
- `.claude/code.json` and `setup-first`: the quality setup is mandatory. Only the user refuses it, and the words are recorded.
- `scripts/check.ts`: an expensive check runs once per state of the watched files, one at a time per resource, with the output in a file.
- Ten agents in folders: `backend` and `frontend` with `coder` and `auditor`, and `test` with `backend` and `frontend` (`unit`, `feature`), `e2e` and `runner`.
- `e2e-performance`: how to keep the E2E suite fast.

### Changed

- The references, the hook rules and their tests are in folders by subject, with the same names.
- The hooks depend on the setup of the project, not on an active activity. Before, they were off in every session without one.
- `filtered-tests`: a subagent never runs the full suite. With checks, the agent `code:test:runner` or the main session runs it through `check.ts`.
- `push-gate`: with checks, it reads their state on the current files, not the transcript. Uncommitted code counts only when the same command commits it.
- `test-first` reminds and does not deny. Not all code needs a test, so it asks once per file whether the edit changes a behavior. Only a changed test of the same subject silences it.
- `no-shell-edit`: a redirect to a scratch file in the temporary folder passes.
