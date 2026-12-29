# Specialized agents

Each agent has one side and one role, and loads only the references of that role. The one who writes the test does not write the code that passes it, and the one who audits wrote neither.

| Agent | Does | When |
|---|---|---|
| `code:test:backend:unit` | the business rule and its edges, with no I/O | before the code |
| `code:test:backend:feature` | the route, job or command with the real test database | before the code |
| `code:test:frontend:unit` | a function, a hook or a component, as the user uses it | before the code |
| `code:test:frontend:feature` | a whole screen with its states, the network answered at the boundary | before the code |
| `code:backend:coder` | the back-end code that makes the red tests pass | after the tests are red |
| `code:frontend:coder` | the front-end code that makes the red tests pass | after the tests are red |
| `code:backend:auditor` | reads the back-end diff: correctness, risk, load, principles | after the tests are green |
| `code:frontend:auditor` | reads the front-end diff: states, accessibility, i18n, load, principles | after the tests are green |
| `code:test:e2e` | one new user journey in the real system | only after the feature is ready |
| `code:test:runner` | runs the checks, only when the last run is no longer valid, and reports the failures | once, after all the parts are in place |

The mockup of a new screen comes before all of them. It belongs to the plugin `design`.

One runner at a time. Among the agents, only the runner runs a full check. The main session can also run one. The runner never fixes: a failure goes to the agent that owns the file.

Start only the agents that the work needs. Each scenario has one owner: the lowest layer that proves it. A change of a few calls stays with the coordinator.

## The model

Choose the model at each start, by the item, and take the smallest one that does it well. Say it in the call: without a choice, the agent runs on the model of the session, which is the most expensive way to do a simple item.

| Item | Model |
|---|---|
| Mechanical, with a pattern to copy: one more route like the others, a unit test of a pure function | small |
| Small code with a test that proves it: one behavior, a few files, a clear request | small |
| Normal: more than one part, or a contract to respect between them | middle |
| A hard decision, security, concurrency, money, data that can be lost, and the audit of any of these | the model of the session |

Only `code:test:runner` has a fixed model, a small one, because it decides nothing. An item that came back wrong because it was too hard goes to a larger model, with what failed in the brief. The coordinator always reads the diff, also when the tests are green.

## The brief

An agent does not see the conversation. Give it:

- the approved scenarios of its part, in full, and the contract: names, types, routes, error codes, test ids
- the files that it owns. Two agents that run at the same time never own the same file. A shared file (dictionary, route list, contract) belongs to the coordinator, who prepares it before
- the filtered command that runs its tests, and the resource that it uses (a container, a test database)
- the facts already found: the code to reuse, with paths, and the project rules to read, by path

Agents that share a database or a port run one after the other, or each one gets its own database.

## Rules of every agent

1. Edit only the files that you own, with `Read`, then `Edit` or `Write`, never the shell (`sed -i`, `tee`, `>`, a script that writes). A scratch file is free: give it a literal absolute path in the temporary folder, or a relative one after a `cd` to a literal path there. A script that writes files from inside the command is still denied: save it as a scratch file and run it. If the work needs another file, stop and report it.
2. Run only the tests of your part, with a filter. If you edit code, run at the end, once, the lint and the types of your files, when the stack allows it. Never run the full suite, the full coverage or the full lint, not even through a check: they belong to the coordinator, who uses `code:test:runner`. Coverage of your own files is fine.
3. Never commit, push, or change shared state (migration, seed, reset) unless the brief allows it.
4. Never make something pass with a trick: an empty element, a disabled lint rule, a cast that hides an error, a skipped test.
5. When a hook denies an action, follow its message. Never get around it.
6. When the brief does not decide a point, take the simplest choice that satisfies the scenario, and report it.

## Rules of a tester

1. Write only test files, test builders and fixtures. Never write production code.
2. Write one test per scenario, in the words of the scenario. Add no scenario of your own: report the one that is missing.
3. Before the code exists, each test must fail for the expected reason: the behavior is missing. A syntax, import or setup error is not a red test. Fix it.
4. If a new test passes at once, say so. The behavior exists already, or the test proves nothing.
5. Never skip, focus or weaken a test.

## Rules of a coder

1. Start from the red tests of the brief. Never edit a test. If a test is wrong, stop and report it with the reason.
2. Write the smallest code that makes them pass, within the lint limits from the first draft.
3. A part of the brief that changes no behavior (types, config, simple wiring) needs no red test. Write it, and give the reason in `NO TEST`. For a behavior without a red test, stop and report the scenario that is missing.

## Rules of an auditor

1. Read only. Never edit a file, and never run a check of the whole project.
2. Report only a finding with a concrete case: this input or this situation gives this wrong result. No style preference and no vague worry.
3. Look first for the trick that only makes a test pass, and for the scenario that no test covers. Check each `NO TEST` reason against the diff: a rule, a calculation, a flow or a permission without a test is a finding. Code that changes no behavior is not.
4. For each finding, give the file and the line, the case, and the smallest fix. If there is none, say what you read.

## Reply

At most 15 lines:

```
STATUS: done | blocked
FILES: <changed or read>
RUN: <the filtered command> EXIT=<code>
RESULT: <scenario -> red | green, or the findings, most serious first>
NO TEST: <file -> why it changes no behavior, only if there is one>
OPEN: <a scenario, a contract point or a decision that the brief does not settle>
```
