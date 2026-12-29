import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { repo, type Repo } from '../helpers.ts'

const edit = (box: Repo, file: string) => box.hook('setup-first', { tool_name: 'Write', tool_input: { file_path: path.join(box.dir, file), content: 'x' } })
const OLDER_CHECKS = { lint: { run: 'npm run lint', watch: ['src'] }, coverage: { run: 'npm run test:coverage', watch: ['src'] } }
const ADVISORIES = { run: 'npm audit', watch: ['package.json'], verdict: 'vulnerabilit', maxAgeHours: 24 }
const CHECKS = { ...OLDER_CHECKS, advisories: ADVISORIES }

function plan(box: Repo, checks: object): string {
  const file = path.join(os.tmpdir(), `code-plan-${path.basename(box.dir)}.json`)
  fs.writeFileSync(file, JSON.stringify({ checks }))
  return file
}

test('production code in a project without setup is denied, and the message gives both ways out', () => {
  const result = edit(repo(), 'src/a.ts')
  assert.strictEqual(result.status, 2)
  assert.match(result.stderr, /\[code:setup-first\]/)
  assert.match(result.stderr, /code:setup/)
  assert.match(result.stderr, /setup\.ts decline/)
})

test('a package of a monorepo without a root manifest is a project too', () => {
  const box = repo({ 'backend/package.json': '{}' })
  fs.rmSync(path.join(box.dir, 'package.json'))
  assert.strictEqual(edit(box, 'backend/src/a.ts').status, 2)
})

test('a test, a config, a document and a file outside the project pass', () => {
  const box = repo()
  for (const file of ['tests/a.test.ts', 'eslint.config.js', 'vitest.config.ts', 'README.md', '../elsewhere.ts']) assert.strictEqual(edit(box, file).status, 0, file)
})

test('a folder with no manifest or no git is not a project', () => {
  const noManifest = repo()
  fs.rmSync(path.join(noManifest.dir, 'package.json'))
  assert.strictEqual(edit(noManifest, 'a.py').status, 0)
  const noGit = repo()
  fs.rmSync(path.join(noGit.dir, '.git'), { recursive: true })
  assert.strictEqual(edit(noGit, 'a.ts').status, 0)
})

test('after the setup is recorded, the edit passes', () => {
  const box = repo()
  const done = box.cli('setup', 'done', '--plan', plan(box, CHECKS))
  assert.strictEqual(done.status, 0, done.stderr)
  assert.strictEqual(JSON.parse(box.read('.claude/code.json')).setup, 'done')
  assert.strictEqual(edit(box, 'src/a.ts').status, 0)
})

test('a setup without lint or without coverage is refused, unless the plan says why', () => {
  const box = repo()
  const missing = box.cli('setup', 'done', '--plan', plan(box, { lint: CHECKS.lint, advisories: ADVISORIES }))
  assert.notStrictEqual(missing.status, 0)
  assert.match(missing.stderr, /coverage/)
  assert.strictEqual(box.cli('setup', 'done', '--plan', plan(box, { ...CHECKS, coverage: { none: 'the stack has no coverage tool' } })).status, 0)
})

test('a new setup without the advisories check is refused, unless the plan says why', () => {
  const box = repo()
  const missing = box.cli('setup', 'done', '--plan', plan(box, OLDER_CHECKS))
  assert.notStrictEqual(missing.status, 0)
  assert.match(missing.stderr, /advisories/)
  for (const accepted of [{ 'backend-advisories': ADVISORIES }, { advisories: { none: 'the project has no dependencies' } }]) {
    const fresh = repo()
    assert.strictEqual(fresh.cli('setup', 'done', '--plan', plan(fresh, { ...OLDER_CHECKS, ...accepted })).status, 0)
  }
})

test('an older setup without the advisories check is recorded again with a notice, and it cannot lose the check later', () => {
  const box = repo({ '.claude/code.json': JSON.stringify({ setup: 'done', checks: OLDER_CHECKS }) })
  const again = box.cli('setup', 'done', '--plan', plan(box, OLDER_CHECKS))
  assert.strictEqual(again.status, 0, again.stderr)
  assert.match(again.stdout, /no "advisories" check/)
  assert.strictEqual(box.cli('setup', 'done', '--plan', plan(box, CHECKS)).status, 0)
  assert.notStrictEqual(box.cli('setup', 'done', '--plan', plan(box, OLDER_CHECKS)).status, 0)
})

test('an advisories check needs a valid verdict and a valid age', () => {
  const box = repo()
  for (const change of [{ verdict: undefined }, { maxAgeHours: undefined }, { verdict: '(' }, { maxAgeHours: 0 }, { maxAgeHours: '24' }]) {
    const result = box.cli('setup', 'done', '--plan', plan(box, { ...CHECKS, advisories: { ...ADVISORIES, ...change } }))
    assert.notStrictEqual(result.status, 0, JSON.stringify(change))
    assert.match(result.stderr, /"advisories" needs/)
  }
})

test('an invalid verdict is refused in any check', () => {
  const box = repo()
  assert.notStrictEqual(box.cli('setup', 'done', '--plan', plan(box, { ...CHECKS, lint: { ...CHECKS.lint, verdict: '(' } })).status, 0)
})

test('a check without a command or without watched folders is refused', () => {
  const box = repo()
  assert.notStrictEqual(box.cli('setup', 'done', '--plan', plan(box, { ...CHECKS, lint: { run: '', watch: ['src'] } })).status, 0)
  assert.notStrictEqual(box.cli('setup', 'done', '--plan', plan(box, { ...CHECKS, lint: { run: 'x', watch: [] } })).status, 0)
})

test('the refusal needs the words of the user, and then the edit passes', () => {
  const box = repo()
  assert.notStrictEqual(box.cli('setup', 'decline').status, 0)
  assert.strictEqual(edit(box, 'src/a.ts').status, 2)
  assert.strictEqual(box.cli('setup', 'decline', '--quote', 'no setup here').status, 0)
  const saved = JSON.parse(box.read('.claude/code.json'))
  assert.strictEqual(saved.setup, 'declined')
  assert.strictEqual(saved.quote, 'no setup here')
  assert.strictEqual(edit(box, 'src/a.ts').status, 0)
})

test('a refusal does not replace a setup that is done', () => {
  const box = repo()
  box.cli('setup', 'done', '--plan', plan(box, CHECKS))
  assert.notStrictEqual(box.cli('setup', 'decline', '--quote', 'no').status, 0)
  assert.strictEqual(JSON.parse(box.read('.claude/code.json')).setup, 'done')
})

test('a subagent cannot record the refusal', () => {
  const box = repo()
  const command = 'node /plugins/code/scripts/setup.ts decline --quote "no"'
  assert.strictEqual(box.hook('setup-first', { tool_name: 'Bash', agent_id: 'a1', tool_input: { command } }).status, 2)
  assert.strictEqual(box.hook('setup-first', { tool_name: 'Bash', tool_input: { command } }).status, 0)
})

test('nobody writes the state of the setup by hand: the script checks it and keeps the words of the user', () => {
  for (const agent of [{}, { agent_id: 'a1' }]) {
    const box = repo()
    const result = box.hook('setup-first', { tool_name: 'Write', tool_input: { file_path: path.join(box.dir, '.claude/code.json'), content: '{"setup":"declined"}' }, ...agent })
    assert.strictEqual(result.status, 2)
    assert.match(result.stderr, /\[code:setup-state\].*setup\.ts done --plan/)
  }
})
