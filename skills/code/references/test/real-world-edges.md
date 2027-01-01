# Real-world edges

Code that works only with perfect data breaks in the hands of the user. In step 1 of ATDD, compare each edge in this list with the feature:

| Edge | Example |
|---|---|
| Empty text and very long text | empty name, description with 5,000 characters |
| Emoji and accent | `Zoë 🚀` in the name field |
| Large number | value in the billions |
| Very large list | 10,000 items in the listing |
| Network drops or times out | the API does not answer in 30 s |
| Response 401, 403, 404 and 500 | expired session, item already deleted, server error |
| No permission | user without the editor role opens the edit screen |
| Double submit | two quick clicks on the save button, or the second click that lands on what opened or closed under it |
| Slow answer | the save takes 2 s: the user changes another field, presses again, goes back or opens the same window again |
| Answers out of order | the answer of the first change arrives after the second one and covers it |
| Save refused | the disk is full or the file is read-only: the screen shows the real value, tells it and lets the user try again |
| Something vanishes while it is open | the item, the device or the session of an open window goes away |
| Concurrent operation | two people edit the same item |

- Write one scenario for each edge that the feature has.
- A feature that saves or sends something always has the double submit, the slow answer and the refused save. Send only the field that changed: a whole object carries old values over a newer change.
- Give the fake of the boundary a delay and a failure that the test chooses, so each of these scenarios is one line.
- An edge that the feature does not have does not become a scenario. Example: a rule with no network has no timeout edge.
- The edge scenario follows the loop like the others: one per turn.

`unit-tests.md` uses this same list to find the equivalence classes.
