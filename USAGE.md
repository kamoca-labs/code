# Use cases

## A project without a setup

You ask for a feature. Claude tries to write the first file, and `setup-first` stops it. Claude loads `code:setup`, shows the plan in a table and waits for your ok. After it, `.claude/code.json` goes to git with the checks:

```json
{
  "setup": "done",
  "date": "2026-12-22",
  "checks": {
    "lint": { "run": "pnpm lint", "watch": ["src", "tests", "package.json"] },
    "coverage": { "run": "pnpm test:coverage", "watch": ["src", "tests", "package.json"] },
    "advisories": { "run": "pnpm audit", "watch": ["package.json", "pnpm-lock.yaml"], "verdict": "^(No known|\\d+) vulnerabilit(y|ies) found", "maxAgeHours": 24 }
  }
}
```

If you say "no setup in this project", Claude records your words and goes on. Only you can say it.

## Coverage that does not repeat

```bash
node scripts/check.ts run coverage
```

The first run takes the time of the suite and saves the output in `.claude/local/code/coverage.log`. A second run on the same files returns the saved result at once. A red result also returns at once, until a file changes.

| Exit | Meaning |
|---|---|
| the exit code of the command | the check ran, or its saved result |
| 2 | unknown check or wrong arguments |
| 3 | another check uses the same resource now |
| 75 | `UNKNOWN`: the tool gave no answer |

## Vulnerable dependencies

`advisories` asks the source of the advisories again after 24 hours, because a new vulnerability needs no change in your code. Without the network, the result is `UNKNOWN`, not green and not red: the push goes on, and Claude tells you that it is not verified. A vulnerability already found stays red.

## Specialized agents

For a login with a rule, a route and a screen, the coordinator fixes the contract and starts `code:test:backend:unit`, `code:test:backend:feature` and `code:test:frontend:feature` at the same time, each with its own files. When the tests are red for the right reason, `code:backend:coder` and `code:frontend:coder` start together. Then the two auditors read the diff. `code:test:e2e` comes with the login working, and writes one test: the user signs in and reaches the home. At the end, `code:test:runner` reads the last run of each check and runs only the ones that are no longer valid.

## An existing project

`code:setup` never loosens a limit. It completes what is missing and records the coverage of today as the floor. Old violations go to the report, not to the change.

A `.claude/code.json` from before 5.1.0 has no `advisories`, and it works as before. To add the check, ask for `/code:setup`.
