# A test is also code

**Rule**: the test is the executable specification. It is **readable as a sentence**, tests **one behavior**, has no logic, and fails for one reason only, with a message that says which. Each behavior stays in the **lowest layer** that covers it.

## Layers

Choose the layer of each test before you write it. Then read the reference of the layer.

| Layer | What it covers | Skill |
|---|---|---|
| Unit, component, integration | the business rule and all its edge cases, through the public interface | `unit-tests.md` |
| E2E | only the user journey: the user can reach the goal in the real system. It enters only with the feature ready and runs only in a container | `test/e2e/e2e-tests.md` |

- Most tests stay in unit and integration. E2E has few tests, one for each critical journey.
- The acceptance tests of ATDD stay in unit and integration. E2E comes after, with the feature ready.
- An edge case never moves up to E2E.

## Behavior, not appearance

This section owns the rule for every test layer. The other skills only point here.

- A functional test (unit, component, integration, E2E) checks behavior: what the user can do, and the result that the user gets.
- Behavior includes these outcomes: an action works, content appears, input stays after an error, a rule disables a control, focus moves to the right element, and the element has the correct accessible role and name.
- Appearance is not behavior, so no functional test checks it. Review the appearance on the rendered screen with `design:review`.
- Sign of a violation in an existing test: the assert reads a style, a CSS class or a pixel size. Replace it with the behavior that it was meant to prove, or delete it.
- A screenshot comparison suite exists only when the user asks for it. It stays separate from the functional suite.

## Why

- When the test fails, you read the test, not the code. The test must explain what was expected.
- A test with logic can have its own bug and pass wrongly.
- A test coupled to the implementation breaks on every refactor, and then the refactor stops happening.
- A test in the wrong layer costs a lot: an edge case in E2E makes the suite slow and fragile.

## Signs of violation

- `if`, `for`, a calculation, or a call to the tested function itself to produce the expected value.
- Vague name: `test('works')`, `test('case 2')`.
- Several behaviors in one test: arrange, act, assert, act, assert...
- Setup of 40 lines with data that the test never reads.
- Tests that depend on the execution order or on shared state.
- `Date.now()`, `Math.random()`, real network.
- Assert on an internal call (`expect(repo.save).toHaveBeenCalledWith(...)`) when the observable result is enough.
- Test in the wrong layer: an edge case in E2E, or a business rule that only E2E covers.

## How to apply

1. **Layer**: choose from the [Layers](#layers) table and load its skill.
2. **Name** = expected behavior, as a sentence: `'attachment above 10 MB is rejected with 422'`.
3. **Arrange / Act / Assert structure**, each part visible, separated by a blank line.
4. **Literal expected value**: `assert.equal(total, 95)`, not `assert.equal(total, 100 * 0.95)`.
5. **Show only the relevant data**. The rest stays in a test builder with defaults (`makeTicket({ status: 'closed' })`).
6. **One behavior per test**. Several asserts are fine if they describe the same result.
7. **Deterministic**: inject the clock and randomness (`principles/dependency-inversion.md`).
8. **Test what is seen from outside**: return value, persisted state, HTTP response, what the user sees. Mock only at the boundary.
9. **DRY in moderation**: repeating a value in the test to keep it readable is better than hiding it in a helper (`principles/dry.md`).

## Example

```ts
// before
test('discount', () => {
  for (const total of [50, 100, 200]) {
    const expected = total >= 100 ? total * 0.9 : total
    expect(applyDiscount(total)).toBe(expected)
  }
})

// after
test('purchase of 100 or more gets a 10% discount', () => {
  expect(applyDiscount(200)).toBe(180)
})

test('purchase below 100 gets no discount', () => {
  expect(applyDiscount(50)).toBe(50)
})
```

Case tables (`test.each`) are acceptable when each row has **literal** input and output and the name interpolates the case.

## Limits

- A contract test reused across implementations (`principles/liskov-substitution.md`) can iterate over the implementations. The loop is over the target, not over the calculation of the expected value.
- An E2E test naturally has several steps. Even so, it covers one journey only (`test/e2e/e2e-tests.md`).

## Verification question

If this test fails, do the name and the message already tell me which behavior broke, without opening the code? Is the test in the lowest layer that covers this behavior?
