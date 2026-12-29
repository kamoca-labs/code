# Plugin `code`

How code is written: setup, tests, principles and the guards that hold them. The plugin `craft` owns how the work moves (plan, fronts, agents, delivery) and calls this one by name. Each plugin works without the other.

## Contents

- [Installation](#installation)
- [Overview](#overview)
- [Skills](#skills)
- [Agents](#agents)
- [Hooks](#hooks)
- [Scripts](#scripts)
- [Use cases](USAGE.md)
- [Release notes](CHANGELOG.md)

## Installation

```bash
claude plugin marketplace add kamoca-labs/marketplace
claude plugin install code@kamoca
```

The plugin needs Node 22.18 or later. The commands appear in the next session.

## Overview

- **The setup comes first.** Without `.claude/code.json`, a hook denies production code until the setup is done. Only the user refuses it, in clear words, and the refusal is recorded.
- **An expensive run happens once.** Lint and coverage run through a script that knows the content of the files. Nothing changed: it returns the saved result, green or red.
- **Short skill, large references.** `code:code` decides what to read. Each reference loads only when the work needs it.
- **Less code is better than more code.**

## Skills

| Skill | What it does |
|---|---|
| `/code:setup` | Lint with limits (function 20 lines, file 200, 3 parameters, 2 levels, complexity 10), types, unused packages, licenses, known vulnerabilities, test runner, coverage and the checks of the project. |
| `/code:code` | Writes, fixes or refactors code: test first, filtered runs, the screening of the principles. |
| `/code:audit` | Read-only audit of a repo, a folder or a package. |

Claude can start the three by itself, so another workflow can call them.

The references of `/code:code` are in folders by subject:

```
skills/code/references/
  flow/         change, atdd, checks, screening, agents
  principles/   SOLID, kiss, yagni, dry, performance
  clean-code/   naming, functions, arguments, guard-clauses, side-effects, comments, errors
  language/     english-code, i18n, i18n-layout
  test/         acceptance-criteria, real-world-edges, clean-tests, unit-tests, filtered-tests, test-ids
    e2e/        journey, structure with page objects, performance, container
```

## Agents

Each agent has one side and one role, and loads only the references of that role. The folder is part of the name: `agents/backend/coder.md` is `code:backend:coder`.

```
agents/
  backend/    coder, auditor
  frontend/   coder, auditor
  test/
    backend/  unit, feature
    frontend/ unit, feature
    e2e       one new user journey, in a container, after the feature is ready
    runner    runs the checks and reports, writes nothing
```

| Agent | Work |
|---|---|
| `code:backend:coder`, `code:frontend:coder` | Make the red tests pass. They never edit a test. |
| `code:backend:auditor`, `code:frontend:auditor` | Read the diff, read-only. |
| `code:test:backend:unit`, `code:test:backend:feature` | A business rule with no I/O. A route, job or command with the real test database. |
| `code:test:frontend:unit`, `code:test:frontend:feature` | A function, hook or component. A whole screen with its states. |
| `code:test:e2e` | How the user uses the product, not everything that it can do. It answers `NO NEW E2E` when a spec already covers the journey. |
| `code:test:runner` | Reads the last run first. It runs a check only when the files changed. It is the only agent that the hooks let run one. |

Who starts an agent chooses its model by the item, the smallest one that does it well. Only the runner has a fixed one (Haiku), because it decides nothing. Each agent has only the tools of its role, so it opens with little context: the ones that write have `Read`, `Edit`, `Write` and `Bash`, the front-end coder also has the browser of the desktop app, and the auditors and the runner have `Read` and `Bash`. Mockups and visual review belong to the plugin `design`.

## Hooks

The hooks act in a project whose setup is done. `setup-first` and `no-shell-edit` act before that too. They also run on the tool calls of subagents.

| Hook | What it holds |
|---|---|
| `setup-first` | No production code without a setup or a recorded refusal. A subagent cannot refuse, and nobody writes `.claude/code.json` by hand. |
| `test-first` | A reminder, once per file, when no related test changed: does this edit change a behavior? If it does, the test comes first. If not, the report says why. It never denies. |
| `filtered-tests` | A subagent never runs the full suite or the whole E2E, except `code:test:runner`. It and the main session run the full suite only through `check.ts`. A project with up to 10 test files can run its suite directly: it takes seconds. |
| `push-gate` | Without a CI, no push of code while a check is red, stale or never ran. A check that got no answer (no network) passes with a warning. |
| `research-first` | No new infra and no pinned version without research in the session. |
| `no-shell-edit` | No file edit through the shell. A scratch file in the temporary folder is free, also after a `cd` to that folder. |
| `english-code`, `test-id`, `test-skip` | Code in English, `data-testid` on interactive elements, no skipped or focused test. |
| `e2e-container`, `e2e-spec` | E2E only in a container, with page objects. |
| `refactor-on-green` | A reminder to screen the principles when the suite turns green. |

## Scripts

| Script | Use |
|---|---|
| `scripts/check.ts run <name>`, `status` | Runs a check of `.claude/code.json` once per state of the files. The check of the vulnerabilities also runs again after a day. |
| `scripts/setup.ts done`, `decline`, `status` | Records the setup or the refusal. |
| `scripts/codebase-map.ts` | Lists what the project already has, to reuse it. |
| `scripts/skill-budget.ts` | Characters that the skills cost in every session. |

Tests: `node --test 'hooks/tests/**/*.test.ts'`.
