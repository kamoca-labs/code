# A fast E2E suite

**Rule**: the time of the suite goes to the journeys, not to the setup and not to waits. Measure before you change something.

## Where the time goes

| Cost | Fix |
|---|---|
| Login through the UI in each test | one `setup` project saves `storageState`, and the journeys reuse it |
| Data created through the UI | create it through the API, in a fixture |
| Tests one after the other | `fullyParallel: true`. Each test has its own data and passes alone |
| Too many workers for the machine or for the test database | set `workers` to what the environment holds. More workers than that make the tests fail, not run faster |
| Fixed waits | a waiting assert returns as soon as the condition is true |
| Third parties (analytics, maps, fonts of another host) | answer or abort them in a fixture |
| The same journey on three browsers | one browser, unless the product must support more |
| Edge cases | move them to the unit or feature layer: they take milliseconds there |
| Video and trace of every green test in CI | `retain-on-failure` and `on-first-retry` |
| Dev server that compiles each page on the first visit | run against the production build, or visit the pages once in the setup |

## Which runs

- While you write: only your spec, `playwright test specs/<file>`.
- After a failure: `--last-failed`. Never the whole suite to see one test.
- For an intermittent failure: `--repeat-each=5` on that spec.
- The whole suite: once, at the end, as a check of `.claude/code.json`, or in the CI with `--shard`.

## Measure

`reportSlowTests` lists the slow files. For one slow test, open the trace: it shows the time of each step and each request. A journey that is slow because the page is slow is a finding about the product. Report it, do not raise the timeout.

## Verification question

Does each second of the suite belong to something that the user does?
