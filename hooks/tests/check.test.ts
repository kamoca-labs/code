import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { repo, type Repo } from './helpers.ts'

const COUNT_THE_RUN = 'echo run >> runs.log'
const DEAD_PID = 99_999_999
const config = (run: string) => JSON.stringify({ setup: 'done', checks: { coverage: { run, watch: ['src'] } } })
const project = (run = COUNT_THE_RUN) => repo({ 'src/a.ts': 'one', '.claude/code.json': config(run) })
const runs = (box: Repo) => fs.existsSync(path.join(box.dir, 'runs.log')) ? box.read('runs.log').trim().split('\n').length : 0

test('a check runs, keeps its output in a file and prints the exit code', () => {
  const box = project(`${COUNT_THE_RUN}; echo 12 passed`)
  const result = box.cli('check', 'run', 'coverage')
  assert.strictEqual(result.status, 0, result.stderr)
  assert.match(result.stdout, /GREEN coverage/)
  assert.match(result.stdout, /EXIT=0/)
  assert.match(box.read('.claude/local/code/coverage.log'), /12 passed/)
})

test('a green check does not run again while no watched file changed', () => {
  const box = project()
  box.cli('check', 'run', 'coverage')
  const again = box.cli('check', 'run', 'coverage')
  assert.strictEqual(again.status, 0)
  assert.match(again.stdout, /saved result/)
  assert.strictEqual(runs(box), 1)
})

test('a changed, a new or a deleted watched file makes the check run again', () => {
  const box = project()
  box.cli('check', 'run', 'coverage')
  box.write('src/a.ts', 'two')
  box.cli('check', 'run', 'coverage')
  box.write('src/new.ts', 'x')
  box.cli('check', 'run', 'coverage')
  fs.rmSync(path.join(box.dir, 'src/a.ts'))
  box.cli('check', 'run', 'coverage')
  assert.strictEqual(runs(box), 4)
})

test('a change outside the watched folders does not make the check run again', () => {
  const box = project()
  box.cli('check', 'run', 'coverage')
  box.write('docs/README.md', 'text')
  box.cli('check', 'run', 'coverage')
  assert.strictEqual(runs(box), 1)
})

test('a changed command makes the check run again', () => {
  const box = project()
  box.cli('check', 'run', 'coverage')
  box.write('.claude/code.json', config(`${COUNT_THE_RUN}; true`))
  box.cli('check', 'run', 'coverage')
  assert.strictEqual(runs(box), 2)
})

test('a red check returns the saved failure until a file changes, with the exit code of the command', () => {
  const box = project(`${COUNT_THE_RUN}; echo 1 failed; exit 7`)
  const first = box.cli('check', 'run', 'coverage')
  assert.strictEqual(first.status, 7)
  assert.match(first.stdout, /RED coverage/)
  const again = box.cli('check', 'run', 'coverage')
  assert.strictEqual(again.status, 7)
  assert.match(again.stdout, /1 failed/)
  assert.match(again.stdout, /failed test files/)
  assert.strictEqual(runs(box), 1)
})

test('--force runs again only with a reason', () => {
  const box = project()
  box.cli('check', 'run', 'coverage')
  assert.notStrictEqual(box.cli('check', 'run', 'coverage', '--force').status, 0)
  assert.strictEqual(runs(box), 1)
  assert.strictEqual(box.cli('check', 'run', 'coverage', '--force', 'the database was down').status, 0)
  assert.strictEqual(runs(box), 2)
})

test('a file that changes during the run leaves no reusable result', () => {
  const box = project(`${COUNT_THE_RUN}; echo changed >> src/a.ts`)
  assert.match(box.cli('check', 'run', 'coverage').stdout, /changed during the run/)
  box.cli('check', 'run', 'coverage')
  assert.strictEqual(runs(box), 2)
})

test('two runs that use the same resource do not overlap, and a dead run does not hold the lock', () => {
  const box = project()
  const locks = path.join(box.dir, '.claude', 'local', 'code', 'locks')
  const owner = (pid: number) => fs.writeFileSync(path.join(locks, 'default.json'), JSON.stringify({ pid, check: 'lint' }))
  fs.mkdirSync(locks, { recursive: true })
  owner(process.pid)
  const busy = box.cli('check', 'run', 'coverage')
  assert.strictEqual(busy.status, 3)
  assert.match(busy.stderr, /lint is running/)
  assert.strictEqual(runs(box), 0)
  owner(DEAD_PID)
  assert.strictEqual(box.cli('check', 'run', 'coverage').status, 0)
  assert.ok(!fs.existsSync(path.join(locks, 'default.json')))
})

test('status says which checks are green, red, stale or never ran', () => {
  const box = project()
  assert.match(box.cli('check', 'status').stdout, /coverage\s+never ran/)
  box.cli('check', 'run', 'coverage')
  assert.match(box.cli('check', 'status').stdout, /coverage\s+green/)
  box.write('src/a.ts', 'two')
  assert.match(box.cli('check', 'status').stdout, /coverage\s+stale/)
})

test('status gives the path of the log of each check that ran', () => {
  const box = project()
  assert.doesNotMatch(box.cli('check', 'status').stdout, /\.log/)
  box.cli('check', 'run', 'coverage')
  assert.match(box.cli('check', 'status').stdout, /\.claude\/local\/code\/coverage\.log/)
})

test('a red result names the way to run again when the environment was the cause', () => {
  assert.match(project('exit 1').cli('check', 'run', 'coverage').stdout, /--force "<reason>"/)
})

test('a watched folder with no file is refused, because its changes would never be seen', () => {
  const box = repo({ 'src/a.ts': 'one', '.claude/code.json': JSON.stringify({ setup: 'done', checks: { coverage: { run: COUNT_THE_RUN, watch: ['src', 'typo'] } } }) })
  const result = box.cli('check', 'run', 'coverage')
  assert.strictEqual(result.status, 2)
  assert.match(result.stderr, /typo/)
  assert.strictEqual(runs(box), 0)
})

test('a saved green of a check without watched files is stale', () => {
  const box = project()
  box.cli('check', 'run', 'coverage')
  box.write('.claude/code.json', JSON.stringify({ setup: 'done', checks: { coverage: { run: COUNT_THE_RUN, watch: ['typo'] } } }))
  assert.match(box.cli('check', 'status').stdout, /coverage\s+stale/)
})

test('an unknown check lists the names that exist', () => {
  const result = project().cli('check', 'run', 'lint')
  assert.strictEqual(result.status, 2)
  assert.match(result.stderr, /coverage/)
})

test('the results stay out of git', () => {
  const box = project()
  box.cli('check', 'run', 'coverage')
  assert.strictEqual(box.read('.claude/local/.gitignore').trim(), '*')
})
