# Checks: the expensive runs, once

A check is an expensive run of the whole project or of a package: lint, types, coverage, full suite. In a measured project, each agent that built code ran the full coverage 3 to 4 times, and written rules did not change that. So a script decides, not the memory of the model.

`.claude/code.json` holds the checks, and it goes to git. Nobody edits it by hand: to record or change the checks, write the plan in a temporary file and run `setup.ts done --plan <file>`, which validates it.

```json
{
  "setup": "done",
  "checks": {
    "backend-lint": { "run": "docker compose exec -T backend pnpm lint", "watch": ["backend", "contracts"], "uses": "backend" },
    "backend-coverage": { "run": "docker compose exec -T backend pnpm test:coverage", "watch": ["backend", "contracts"], "uses": "backend" }
  }
}
```

| Field | Meaning |
|---|---|
| `run` | The command. Without `-t` in a container: there is no terminal. |
| `watch` | The folders that can change the result. Include the shared packages and the lockfile. A missing folder gives a false green. An entry where git sees no file is refused. |
| `uses` | The resource that two runs cannot share (a container, a test database). Checks with the same value never run at the same time. |

## Commands

- `check.ts run <name>`: prints the end of the output, the log path and `EXIT=<code>`. If no watched file changed since the last run, it prints the saved result, green or red, and runs nothing.
- `check.ts status`: the state of each check (green, red, stale, never ran) with the path of its log, without a run.
- `check.ts run <name> --force "<reason>"`: only when something outside the files changed the result (a service was down, an intermittent failure proved by a filtered run).

## Is a run needed now?

The last run is written in `.claude/local/code/<name>.json`: result, date, duration and the state of the files. Read it with `status` before you run:

- **green or red**: the files are the same, so the answer is the same. Do not run. One exception: the log of a red shows that the environment failed (a service was down). Restore it and use `--force`.
- **stale**: something changed. Run only if the work is complete. While someone still edits, the result is lost in the next change.
- Will the coverage pass? Run the tests of the changed files with the coverage of those files. If a changed file is below the limit, the full run fails too: fix it first.

A long check runs in the background. Do other work until it ends.

## Who runs what

| Who | Runs |
|---|---|
| An agent that writes or audits | Only the tests of its item, with a filter, and the lint of its files. Never a check |
| `code:test:runner`, or the main session | Each check once, after all the parts are in place |
| The CI | The full suite after the push. With a CI, `push-gate` does not ask for a local run |

## When a check is red

1. Read the log file. Search in it as often as you need.
2. Fix the cause. Run only the failed test files, with a filter, until they pass.
3. Run the check again. The files changed, so it runs.

A failed file that passes alone, with no change, is intermittent. Name it in the report, and find its cause: a missing wait, a shared resource, the clock. Do not run the full check in a loop until it is green.
