---
name: code
description: Writes, changes and refactors code with the setup of the project, ATDD (test first), few and cheap test runs, and the clean code principles. Use when a task changes code behavior, fixes a bug or asks for a refactor. Not for a visual-only change or an infra-only change.
argument-hint: "[what to change, or files to refactor]"
---

# Code

Less code is better than more code. Decide what the change needs, and read only the references that it needs. Never read them all.

## 1. Setup

Run `node ${CLAUDE_PLUGIN_ROOT}/scripts/setup.ts status`.

- `done`: go on. The checks of the project are in `.claude/code.json`.
- `missing`: load the skill `code:setup` before production code. Only clear words of the user skip it. The `setup-first` hook holds this rule.
- `declined`: go on without the checks. Do not ask again.

A subagent never does the setup. It stops and reports.

## 2. Decide the kind of change

| Change | What to do |
|---|---|
| Behavior, bug fix | `references/flow/change.md`, then `references/flow/atdd.md`: test first, one scenario per turn |
| Refactor without new behavior | Suite green, `references/flow/screening.md`, suite green |
| No behavior changes: types, text, rename, config, simple wiring | Edit. No new test, with the reason in the report |
| Visual only | Leave it to the design plugin (`design:style`) |

Before new code, run `node ${CLAUDE_PLUGIN_ROOT}/scripts/codebase-map.ts` and reuse what exists.

## 3. Decide what to read

The references are in folders by subject:

| Folder | Holds |
|---|---|
| `flow/` | how the work moves: change, ATDD, checks, screening, agents |
| `principles/` | SOLID, KISS, YAGNI, DRY, performance |
| `clean-code/` | names, functions, arguments, guard clauses, side effects, comments, errors |
| `language/` | English code, user text through i18n, layout for translation |
| `test/` | criteria, edges, layers, filters, test ids, and `e2e/` for the journey |

Inside a reference, a name with a folder (`test/unit-tests.md`) starts at `references/`. A name alone is in the same folder.

| When | Read |
|---|---|
| You write the scenarios | `references/test/acceptance-criteria.md`, `references/test/real-world-edges.md` |
| You write or judge a test | `references/test/clean-tests.md`, `references/test/unit-tests.md` |
| Several scenarios with a clear contract, in parallel | `references/flow/agents.md`: testers, coders and auditors for the back end and the front end |
| You choose the filter of a test run | `references/test/filtered-tests.md` |
| You need lint, types, coverage or the full suite | `references/flow/checks.md` |
| The feature is ready and needs its journey | `references/test/e2e/e2e-tests.md`, `references/test/e2e/e2e-structure.md`, `references/test/e2e/e2e-performance.md`, `references/test/e2e/e2e-container.md` |
| All scenarios are green | `references/flow/screening.md`. It names the reference of each principle |

## 4. Runs

- While you work, run only the tests of the change, with a filter. Coverage only of your own files.
- The full check runs once, at the end, by the main session or by the agent `code:test:runner`: `node ${CLAUDE_PLUGIN_ROOT}/scripts/check.ts run <name>`. It returns the saved result when nothing changed, so ask it freely and never run the suite around it.
- To read the output of a check again, read its log file. Do not run the check again.

## 5. Report

Say what changed, the filter of each test run and its result, the state of each check, the code without a test and why, and what is left. State what you did not verify.
