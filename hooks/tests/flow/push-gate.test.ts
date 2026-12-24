import assert from 'node:assert'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { injected, repo, rulePath } from '../helpers.ts'
import { bashRun, codeEdit, gitProject, runIn } from '../transcript.ts'

test('with checks in the setup, the push waits for each check to be green on the current files', () => {
  const box = repo({ 'src/a.ts': 'one', '.claude/code.json': JSON.stringify({ setup: 'done', checks: { coverage: { run: 'true', watch: ['src'] } } }) })
  const pushed = () => box.hook('push-gate', { tool_name: 'Bash', tool_input: { command: 'git push' } })
  box.write('src/a.ts', 'two')
  assert.match(pushed().stderr, /coverage never ran/)
  box.cli('check', 'run', 'coverage')
  assert.strictEqual(pushed().status, 0)
  box.write('src/a.ts', 'three')
  assert.match(pushed().stderr, /coverage stale/)
})

test('a check that got no answer does not deny the push, and the message says that it is not verified', () => {
  const advisories = { run: 'echo no network; exit 1', watch: ['src'], verdict: '^advisories (ok|FAILED)', maxAgeHours: 24 }
  const box = repo({ 'src/a.ts': 'one', '.claude/code.json': JSON.stringify({ setup: 'done', checks: { advisories, lint: { run: 'true', watch: ['src'] } } }) })
  const pushed = () => box.hook('push-gate', { tool_name: 'Bash', tool_input: { command: 'git push' } })
  box.cli('check', 'run', 'advisories')
  const denied = pushed()
  assert.strictEqual(denied.status, 2)
  assert.match(denied.stderr, /Found: lint never ran\./)
  box.cli('check', 'run', 'lint')
  assert.match(injected(pushed()) ?? '', /advisories.*not verified/)
})

const CHECKED = { 'src/upload.ts': 'a', '.claude/code.json': JSON.stringify({ setup: 'done', checks: { coverage: { run: 'true', watch: ['src'] } } }) }

function pushWithChecks(ahead: Record<string, string>, uncommitted: Record<string, string>, command: string) {
  const dir = gitProject(CHECKED, ahead)
  for (const [file, content] of Object.entries(uncommitted)) fs.writeFileSync(path.join(dir, file), content)
  return spawnSync('node', [rulePath('push-gate')], { cwd: dir, encoding: 'utf8', input: JSON.stringify({ cwd: dir, tool_name: 'Bash', tool_input: { command } }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir, HOOK_CASES_LOG: path.join(dir, '..', 'cases.jsonl') } }).status
}

test('a push of documents passes while code that it does not send is not committed', () => {
  assert.strictEqual(pushWithChecks({ 'notes.md': 'x' }, { 'src/upload.ts': 'b' }, 'git push'), 0)
})

test('code that the same command commits and pushes waits for the checks', () => {
  assert.strictEqual(pushWithChecks({}, { 'src/upload.ts': 'b' }, 'git add -A && git commit -m x && git push'), 2)
  assert.strictEqual(pushWithChecks({ 'src/upload.ts': 'b' }, {}, 'git push'), 2)
})

const TESTS = { 'tests/upload.test.ts': 'test', 'src/upload.ts': 'a' }
const CODE_CHANGE = { 'src/upload.ts': 'b' }
const push = (project: string, transcript: string[] = [], command = 'git push -u origin feat/change') => runIn('push-gate', project, { command }, transcript)

test('with tests, no CI and a code change that is not green, it tells Claude to run the suite and asks nothing', () => {
  for (const command of ['git push', 'git push -u origin feat/change', 'gh pr create --fill', 'glab mr create --fill']) {
    const result = push(gitProject(TESTS, CODE_CHANGE), [], command)
    assert.strictEqual(result.status, 2, command)
    assert.match(result.stderr, /\[code:push-gate\].*Run the full suite now/)
    assert.doesNotMatch(result.stderr, /AskUserQuestion/)
  }
})

test('with a CI that runs the suite, it passes: a local run would only repeat it', () => {
  for (const ci of ['.github/workflows/ci.yml', '.gitlab-ci.yml', 'bitbucket-pipelines.yml', '.circleci/config.yml', 'Jenkinsfile', 'azure-pipelines.yml', '.drone.yml', '.woodpecker.yml']) {
    assert.strictEqual(push(gitProject({ ...TESTS, [ci]: 'ci' }, CODE_CHANGE)).status, 0, ci)
  }
})

test('without any test in the project, it passes', () => {
  assert.strictEqual(push(gitProject({ 'src/upload.ts': 'a' }, CODE_CHANGE)).status, 0)
})

test('when the commits to push have no code change, it passes', () => {
  assert.strictEqual(push(gitProject(TESTS, { 'docs/notes.md': 'notes' })).status, 0)
  assert.strictEqual(push(gitProject(TESTS)).status, 0)
})

test('when the full suite was green after the last code edit, it passes', () => {
  assert.strictEqual(push(gitProject(TESTS, CODE_CHANGE), [codeEdit('src/upload.ts'), bashRun('npm test')]).status, 0)
})

test('a green run before the last code edit, a failed run or a filtered run does not count', () => {
  const project = gitProject(TESTS, CODE_CHANGE)
  assert.strictEqual(push(project, [bashRun('npm test'), codeEdit('src/upload.ts')]).status, 2)
  assert.strictEqual(push(project, [codeEdit('src/upload.ts'), bashRun('npm test', true)]).status, 2)
  assert.strictEqual(push(project, [codeEdit('src/upload.ts'), bashRun('node --test tests/upload.test.ts')]).status, 2)
})

test('a command that is not a push or a PR/MR passes', () => {
  assert.strictEqual(push(gitProject(TESTS, CODE_CHANGE), [], 'git status').status, 0)
})
