# Changelog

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
