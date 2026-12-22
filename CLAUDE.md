This plugin owns how code is written. The plugin `craft` owns how the work moves. A plugin never links a file of another plugin: it calls the skill by name, and works without it.

Names, docs, hook messages and tests are in English. The replies of Claude follow the language of the user, so no skill or hook forces a reply language. Code review is "PR/MR" in all text.

Claude does the work, and the user decides and approves. A skill, a hook or a doc never tells the user to do by hand what Claude can do.

Layout:

- `skills/<name>/SKILL.md` stays short and decides what to read. The knowledge is in `skills/code/references/<folder>/<name>.md`, one subject per file: `flow`, `principles`, `clean-code`, `language`, `test` and `test/e2e`. File names are unique across the folders. A reference names a file of its own folder by the name, and any other by the path from `references/`. `flow/screening.md` lists every principle, and `SKILL.md` links every flow reference.
- The skills are visible to Claude, because a workflow calls them by name. A description has 300 characters or fewer, says when to use the skill and when not to, and has no colon followed by a space.
- `agents/<side>/<role>.md` has one role, and everything that tests is in `agents/test/`. The folder is part of the name (`code:backend:coder`). The common rules are only in `references/flow/agents.md`.
- A rule that a tool can check becomes a hook or a script, not one more line of text. Written rules alone did not reduce the repeated coverage runs.
- A hook decides from the disk and from git first. The transcript of a subagent does not show what another agent did.
- No comment in code: explain through names, or in the docs.

A hook rule is in `hooks/rules/<folder>/<rule>.ts` and its test in the same folder of `hooks/tests/`: `flow`, `language`, `test` and `test/e2e`, the names of the reference folders. The name of the rule is the file name, without the folder.

A decision about the plugin lives in this repo, with a relative path. After a change, run `node --test 'hooks/tests/**/*.test.ts'` and `node scripts/skill-budget.ts`.
