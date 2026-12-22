import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { rulePath, sandbox } from './helpers.ts'

const SCOPED = ['test-first', 'test-skip', 'english-code', 'test-id', 'e2e-container', 'e2e-spec', 'filtered-tests', 'push-gate', 'research-first', 'refactor-on-green']
const FOCUSED_TEST = `${'it'}.only('splits', () => {})`
const rule = (name: string) => fs.readFileSync(rulePath(name), 'utf8')

test('every scoped rule reads its input only in a project whose setup is done', () => {
  for (const name of SCOPED) assert.match(rule(name), /readActiveInput\(\)/, name)
})

test('an E2E run on the host is denied after the setup and allowed before it', () => {
  const command = { command: 'npx playwright test' }
  assert.strictEqual(sandbox().pre('e2e-container', 'Bash', command).status, 2)
  assert.strictEqual(sandbox({ setup: false }).pre('e2e-container', 'Bash', command).status, 0)
})

test('a focused test is denied after the setup and allowed before it', () => {
  const edit = { file_path: 'src/split.test.ts', new_string: FOCUSED_TEST }
  assert.strictEqual(sandbox().pre('test-skip', 'Edit', edit).status, 2)
  assert.strictEqual(sandbox({ setup: false }).pre('test-skip', 'Edit', edit).status, 0)
})

test('a declined setup and a broken config turn the hooks off', () => {
  for (const content of [JSON.stringify({ setup: 'declined', quote: 'no' }), '{']) {
    const box = sandbox()
    fs.writeFileSync(path.join(box.projectDir, '.claude', 'code.json'), content)
    assert.strictEqual(box.pre('e2e-container', 'Bash', { command: 'npx playwright test' }).status, 0)
  }
})
