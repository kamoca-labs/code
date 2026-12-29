import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { injected, repo, type Repo } from '../helpers.ts'
import { toolUse, userText } from '../transcript.ts'

const project = (files: Record<string, string> = {}) => repo({ '.claude/code.json': JSON.stringify({ setup: 'done' }), ...files })

function edit(box: Repo, file: string, { transcript = [], ...extra }: { transcript?: string[], agent_id?: string, session_id?: string } = {}) {
  box.write('.claude/local/transcript.jsonl', [userText('fix the split of the bill'), ...transcript].join('\n'))
  return injected(box.hook('test-first', { tool_name: 'Edit', transcript_path: `${box.dir}/.claude/local/transcript.jsonl`, tool_input: { file_path: `${box.dir}/${file}` }, ...extra }))
}

test('a production edit without a related test passes, with the question about the behavior', () => {
  const reminder = edit(project(), 'src/billing/split.ts')
  assert.match(reminder ?? '', /\[code:test-first\].*src\/billing\/split\.ts.*behavior/)
  assert.match(reminder ?? '', /reason/)
})

test('a changed test of the same subject needs no reminder, whoever wrote it', () => {
  for (const testFile of ['tests/split.test.ts', 'src/billing/split.spec.ts', 'tests/Feature/SplitTest.php', 'tests/test_split.py']) {
    const box = project()
    box.write(testFile, 'x')
    assert.strictEqual(edit(box, 'src/billing/split.ts'), null, testFile)
  }
})

test('a changed test of another subject does not replace the related one', () => {
  const box = project()
  box.write('tests/cart.test.ts', 'x')
  assert.ok(edit(box, 'src/billing/split.ts'))
})

test('a file with a generic name takes the subject from its folder', () => {
  const box = project()
  box.write('tests/login.test.tsx', 'x')
  assert.strictEqual(edit(box, 'src/login/page.tsx'), null)
  assert.ok(edit(box, 'src/search/page.tsx'))
})

test('the reminder comes once per file for each session and agent', () => {
  const box = project()
  assert.ok(edit(box, 'src/split.ts'))
  assert.strictEqual(edit(box, 'src/split.ts'), null)
  assert.ok(edit(box, 'src/other.ts'))
  assert.ok(edit(box, 'src/split.ts', { agent_id: 'a1' }))
  assert.ok(edit(box, 'src/split.ts', { session_id: 'another' }))
})

test('a test, a translation file or a file that is not code gets no reminder', () => {
  for (const file of ['tests/split.test.ts', 'src/locales/es.ts', 'src/i18n/en.ts', 'src/badge.css', 'package.json']) assert.strictEqual(edit(project(), file), null, file)
})

test('the visual flow, loaded by Claude or typed by the user, needs no reminder', () => {
  const typed = '<command-message>design:style</command-message>\n<command-name>/design:style</command-name>\n<command-args>x</command-args>'
  for (const line of [toolUse('Skill', { skill: 'design:style' }).line, userText('<command-name>/design:style</command-name>'), userText(typed)]) {
    assert.strictEqual(edit(project(), 'src/Badge.tsx', { transcript: [line] }), null, line)
  }
})

test('a mention of the visual flow or a denied call does not load it', () => {
  const use = toolUse('Skill', { skill: 'design:style' })
  const denied = JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: use.id, is_error: true }] } })
  for (const transcript of [[userText('Example: <command-name>/design:style</command-name>')], [use.line, denied], ['{"type":']]) assert.ok(edit(project(), 'src/split.ts', { transcript }))
})

test('a scratch file outside the project gets no reminder', () => {
  const box = project()
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'code-scratch-'))
  assert.strictEqual(injected(box.hook('test-first', { tool_name: 'Write', tool_input: { file_path: path.join(scratch, 'probe.ts') } })), null)
})

test('without git the edit still passes, with the reminder', () => {
  const box = project()
  fs.rmSync(`${box.dir}/.git`, { recursive: true })
  assert.ok(edit(box, 'src/split.ts'))
})
