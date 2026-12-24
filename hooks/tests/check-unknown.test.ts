import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { repo, type Repo } from './helpers.ts'

const HOUR = 3_600_000
const LONG_AGO = '2020-01-01T00:00:00.000Z'
const NETWORK_DOWN = 'echo could not reach the advisory database; exit 1'
const SAFE = 'echo advisories ok'
const VULNERABLE = 'echo advisories FAILED; exit 1'
const VERDICT = { verdict: '^advisories (ok|FAILED)', maxAgeHours: 24 }
const RESULT = '.claude/local/code/advisories.json'

function project(run: string, extra: object = VERDICT): Repo {
  const checks = { advisories: { run: `echo run >> runs.log; ${run}`, watch: ['src'], ...extra } }
  return repo({ 'src/a.ts': 'one', '.claude/code.json': JSON.stringify({ setup: 'done', checks }) })
}

const run = (box: Repo, ...flags: string[]) => box.cli('check', 'run', 'advisories', ...flags)
const status = (box: Repo) => box.cli('check', 'status').stdout
const runs = (box: Repo) => fs.readFileSync(path.join(box.dir, 'runs.log'), 'utf8').trim().split('\n').length
const dateResult = (box: Repo, at: string) => box.write(RESULT, JSON.stringify({ ...JSON.parse(box.read(RESULT)), at }))
const ageResult = (box: Repo, hours: number) => dateResult(box, new Date(Date.now() - hours * HOUR).toISOString())

test('a run without the verdict of the tool is unknown, whatever its exit code', () => {
  for (const command of [NETWORK_DOWN, 'echo no answer; exit 0']) {
    const box = project(command)
    const result = run(box)
    assert.strictEqual(result.status, 75)
    assert.match(result.stdout, /^UNKNOWN advisories/m)
    assert.doesNotMatch(result.stdout, /GREEN|RED/)
    assert.match(status(box), /advisories\s+unknown/)
  }
})

test('an unknown result is never reused, so the next run tries again', () => {
  const box = project(NETWORK_DOWN)
  run(box)
  run(box)
  assert.strictEqual(runs(box), 2)
})

test('with the verdict in the output, the exit code decides between green and red', () => {
  assert.match(run(project(SAFE)).stdout, /GREEN advisories/)
  assert.match(run(project(VULNERABLE)).stdout, /RED advisories/)
})

test('the colors of the output do not hide the verdict', () => {
  assert.match(run(project("printf '\\033[32madvisories ok\\033[0m\\n'")).stdout, /GREEN advisories/)
})

test('a result older than maxAgeHours is stale and runs again, green or red', () => {
  for (const command of [SAFE, VULNERABLE]) {
    const box = project(command)
    run(box)
    ageResult(box, 23)
    run(box)
    assert.strictEqual(runs(box), 1)
    ageResult(box, 25)
    assert.match(status(box), /advisories\s+stale/)
    run(box)
    assert.strictEqual(runs(box), 2)
  }
})

test('an unknown result counts for one hour only', () => {
  const box = project(NETWORK_DOWN)
  run(box)
  ageResult(box, 2)
  assert.match(status(box), /advisories\s+stale/)
})

test('an unknown result does not replace a red one of the same files', () => {
  const box = project('if [ -f offline ]; then echo no network; else echo advisories FAILED; fi; exit 1')
  run(box)
  box.write('offline', '')
  const result = run(box, '--force', 'try again')
  assert.strictEqual(result.status, 75)
  assert.match(result.stdout, /last answer was red/)
  assert.match(status(box), /advisories\s+red/)
})

test('a check of an older setup, without the new fields, never expires and is never unknown', () => {
  const box = project('exit 1', {})
  assert.match(run(box).stdout, /RED advisories/)
  dateResult(box, LONG_AGO)
  assert.match(status(box), /advisories\s+red/)
})
