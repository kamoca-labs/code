---
name: setup
description: Prepares the quality base of a project once - lint with size and complexity limits, types, test runner, coverage and the checks that later runs reuse. Use when a project has no .claude/code.json, or when the setup-first hook asks for it. Not for CI or for fixing old violations.
argument-hint: "[stack, if it cannot be detected]"
---

# Quality setup

No production code before this setup. What is a visual review today becomes a rule that a tool enforces. Only the user can refuse it, in clear words.

## How to proceed

1. **Detect the stack** from the manifests (`package.json`, `composer.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`) and the package manager from the lockfile. If the project runs in a container, run the commands there.
2. **List what already exists**: test runner, linter, types, coverage, configs, scripts. Never replace. Complete what is missing, and **never loosen** a limit that is already stricter. If all of it exists, go to step 5.
3. **Show the plan and wait for the ok**: dependencies, files to create or edit, limits, checks. Use a short table. Say in one line what the user gets.
4. **Apply**: install with the package manager of the project, write the configs, create the `test`, `test:coverage` and `lint` scripts.
5. **Record the checks**: write the plan file in a temporary folder and run `node ${CLAUDE_PLUGIN_ROOT}/scripts/setup.ts done --plan <file>`. It writes `.claude/code.json`, which goes to git. The format is in `../code/references/flow/checks.md`.
6. **Run each check once**: `node ${CLAUDE_PLUGIN_ROOT}/scripts/check.ts run <name>`. Do **not** fix violations in existing code now. Report the count per rule. If there are many, set the size rules as warnings (`warn`) and say so. The first run of `advisories` must end green or red: `UNKNOWN` with the network up means a missing tool or a wrong `verdict`. Correct the check.
7. **Report**: touched files, the checks and their state, existing violations.

## The checks

- One check per package and kind: `backend-lint`, `backend-coverage`, `frontend-lint`. In a project with one package: `lint`, `coverage`, `advisories`.
- `lint`, `coverage` and `advisories` are required. If the project cannot have one, record why: `"coverage": { "none": "<reason>" }`.
- `lint` includes the format and the types when the stack has them, the packages that are declared and not used, and the licenses outside the list of the project.
- `advisories` looks for known vulnerabilities in the dependencies. It is a check of its own because it needs the network, and its answer changes with no change in the code. It has `verdict` and `maxAgeHours` (24, unless the user wants another number), and it watches only the manifest, the lockfile and the config of the tool.
- `coverage` runs the whole suite of the package once, with the coverage limit in the config of the runner. There is no second check for the suite without coverage: it would run the same tests twice.
- `watch` lists every folder that can change the result, shared packages and lockfile included.
- `uses` names the container or the database that two checks cannot share.
- Prefer the fast form of each tool, because the check runs in full: cache of the linter and of the types, the fastest coverage provider of the runner, reports in text only.

A project with a `.claude/code.json` from before `advisories` still works as it is. When this skill runs there, propose what is missing in the plan: the check `advisories`, and the unused packages and the licenses in `lint`.

Coverage limit: ask the user in the plan. Propose 100% for a new project, and today's number for an old one, so it never goes down.

## When the user refuses

Say in one line what is lost: no automatic lint, coverage, vulnerability check or guard. If the user confirms, record the words: `node ${CLAUDE_PLUGIN_ROOT}/scripts/setup.ts decline --quote "<words of the user>"`. Silence, haste or "later" is not a refusal. To do the setup later, run this skill: it replaces the refusal.

## Limits

These are the same numbers that the screening uses as a sign, so the linter and the screening speak the same language.

| Limit | Value | Reference that fixes the violation |
|---|---|---|
| Lines per function | 20 (not counting blank lines and comments) | `../code/references/clean-code/functions.md` |
| Lines per file/class | 200 | `../code/references/principles/single-responsibility.md` |
| Parameters | 3 | `../code/references/clean-code/arguments.md` |
| Nesting | 2 levels | `../code/references/clean-code/guard-clauses.md` |
| Cyclomatic complexity | 10 | `../code/references/clean-code/functions.md`, `../code/references/clean-code/guard-clauses.md` |

Test files are outside the limits of lines per function and per file (a `describe` is long by nature).

## By stack

The linter, the tools for the dependencies and the `verdict` of each stack are in `references/stacks.md`.

Vue or React frontend: ask whether the production build must remove `data-testid`. If yes, configure the plugin of the stack listed in `../code/references/test/test-ids.md`. Never remove the attribute from the build that runs the E2E.

Test runner: the one the project already uses. If there is none, use the default of the stack (vitest, pest, pytest, `go test`, `cargo test`). Check that it runs filtered (`../code/references/test/filtered-tests.md`).

## E2E with Playwright

When the project already uses Playwright, or the user wants E2E and the project has a frontend, add this to the plan of step 3. Create nothing before the ok.

- **Dependency**: `@playwright/test` with an exact version (no `^`), the same as the tag of the image.
- **Folder `e2e/`**, as in `../code/references/test/e2e/e2e-structure.md`: `playwright.config.ts`, `fixtures/index.ts`, `pages/` and `specs/`. Add `auth.setup.ts` only if the app has a login, and `support/` only if the app has an API for the test data. Add `guides/` and `guides.config.ts` only if the user wants videos for manuals.
- **Service `e2e`** in the dev compose file and the script `test:e2e`, as in `../code/references/test/e2e/e2e-container.md`: the official image at the version of the package, `init: true`, `ipc: host`, `BASE_URL` and the output folders mounted.
- **`.gitignore`**: `playwright/.auth/`, `test-results/`, `playwright-report/`, `blob-report/`.
- **Lint**: `eslint-plugin-playwright` (`flat/recommended`) on `e2e/**`, `@typescript-eslint/no-floating-promises`, and `e2e/` inside `tsc --noEmit`. The `e2e-spec` hook cannot see a missing `await`, and the lint can.

Check it: `docker compose run --rm e2e npx playwright test -c e2e --list` loads the config and lists the tests. Write no E2E test now: the first one comes with the first feature that is ready (`../code/references/test/e2e/e2e-tests.md`). Never run Playwright on the host.

## CLAUDE.md

Create or complete a minimal CLAUDE.md with the project context that the setup found:

```markdown
A reference, decision or choice about the project lives in the repo (CLAUDE.md, `docs/`, `.claude/memory/`), with a relative path. Never in the local memory of Claude (`~/.claude/`) and never with an absolute path: it would hold only on this machine and the team would not see it.

## Commands

- Tests of a change: `<filtered command>`
- Lint and coverage: the checks of `.claude/code.json`, once, at the end
```

Add one more line only if something departs from the stack default (tests inside a container, a service that must be up).

Do not list skills, agents, hooks, principles or the lint limits. The limits are in the config file. Repeating them spends context in every session and goes out of date.

## Out of scope

CI, pre-commit hooks and formatting of existing code. If the user asks, do it in a separate change.
