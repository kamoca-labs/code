# Refactor guided by principles

The tests are green, and all the scenarios are done. The behavior does not change here.

## Root rule: less code

This rule is what KISS, YAGNI and DRY have in common. It applies to all code you write, not only in the refactor: reuse what exists, write only what a test or a current use requires, and keep generic code outside the specific case.

## Steps

1. **Scope**: the argument, if there is one. Otherwise, what changed (`git diff` of the branch against main).
2. **Lint** of the files in scope. A violation is already a sign: `max-lines-per-function` and `complexity` → `clean-code/functions.md`, `max-params` → `clean-code/arguments.md`, `max-depth` → `clean-code/guard-clauses.md`, `max-lines` → `principles/single-responsibility.md`. Never turn off or loosen a rule to make it pass.
3. **Root rule**: look for code you can delete. Deleting is worth more than adding.
4. **Screening**: ask the question of each row below. Read the reference only of a principle with a sign. The paths start at the folder `references`, one level above this file.
5. **One refactor at a time**: change, run the tests of the module, continue. Never edit a test to make it pass. Commit the refactor apart from the behavior.
6. **Limited rounds**: one screening, one batch of fixes, at most one confirmation over what changed. A leftover finding goes to the report, not to a new round.
7. **Report**: one line for the root rule and one per principle with a sign.

## Screening

| Reference | Question |
|---|---|
| `principles/single-responsibility.md` | Does this module change for more than one reason, or for more than one kind of person? |
| `principles/open-closed.md` | Did a new case require an edit to an existing `if`/`switch`? |
| `principles/liskov-substitution.md` | Does an implementation throw "not supported", ignore a parameter, or require `instanceof` from the caller? |
| `principles/interface-segregation.md` | Does anyone receive a type, object or props and use only a fraction of it? |
| `principles/dependency-inversion.md` | Does the business rule import a database, HTTP, LLM, clock or storage directly? |
| `principles/kiss.md` | Is there a simpler way that passes the same tests? |
| `principles/yagni.md` | Is there an option, parameter, layer or abstraction without a current use? |
| `principles/dry.md` | Is the same business rule, text or style written in two places, or is generic code tied to one case? |
| `principles/performance.md` | Does any block run over much data or on a hot path without a measurement that compares forms? |
| `clean-code/naming.md` | Does any name need the code (or a comment) to be understood? |
| `clean-code/functions.md` | Does any function do more than one thing or mix abstraction levels? |
| `clean-code/arguments.md` | More than three parameters, or a boolean that changes the behavior? |
| `clean-code/guard-clauses.md` | Is there an `if` nested more than one level, or an `else` after `return`? |
| `clean-code/side-effects.md` | Does any function change state, write or send something that its name does not announce? |
| `clean-code/comments.md` | Is there a comment that explains *what* the code does? |
| `clean-code/errors.md` | Is any error swallowed, logged and ignored, or turned into a silent `null`? Does an error on screen leave the user without a way to recover? |
| `language/english-code.md` | Is any identifier, comment, log or internal message outside English? |
| `language/i18n.md` | Is user-visible text written directly in code, or a date, number or currency formatted by hand? |
| `language/i18n-layout.md` | Does a text container have a fixed width, or does the CSS use a physical direction (left, right)? |
| `test/clean-tests.md` | Does any test have logic, test more than one behavior, have a vague name or sit in the wrong layer? |
| `test/unit-tests.md` | Does any test verify a private method, a mock of a mock, a getter, the library or the appearance? |
| `test/test-ids.md` | Is any interactive element without `data-testid`, or with a position-based id? |
| `test/e2e/e2e-tests.md` | Does any E2E test verify something that does not stop the user from reaching the goal? |
| `test/e2e/e2e-structure.md` | Does a spec hold a locator or a login, or does a test leave its data behind when it fails? |

If the change alters the UI, use the skill `design:review` on the rendered screen when it is available. Without it, say that the visual review was not done.

## When principles conflict

1. **Correct behavior** (green tests, handled errors).
2. **Readability** (names, functions, guard clauses).
3. **Root rule, KISS and YAGNI**: less code, less concept.
4. **Measured performance**: only a gain above the noise, with the comparison in the commit.
5. **DRY**: only when the duplication is of the same knowledge. Duplication is cheaper than the wrong abstraction: wait for the third repetition.
6. **Extensibility (O, D, I of SOLID)**: only when the variation already exists, or at an I/O boundary that needs a test double.

Separating responsibilities does not mean chopping the code into ten one-line classes. If the parts always change together, they are one responsibility.
