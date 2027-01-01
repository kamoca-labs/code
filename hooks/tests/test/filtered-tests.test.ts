import assert from 'node:assert'
import { test } from 'node:test'
import { repo } from '../helpers.ts'
import { bashRun, codeEdit, gitProject, runIn, runRule, toolUse } from '../transcript.ts'

const bash = (command: string, transcript: string[] = []) => runRule('filtered-tests', { command }, transcript)
const CHECK = { coverage: { run: 'pnpm test:coverage', watch: ['src'] } }
const withChecks = () => repo({ '.claude/code.json': JSON.stringify({ setup: 'done', checks: CHECK }), ...Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`tests/t${index}.test.ts`, 'x'])) })
const runInChecks = (command: string, agent?: string, agentType?: string) => withChecks().hook('filtered-tests', { tool_name: 'Bash', tool_input: { command }, agent_id: agent, agent_type: agentType })

test('only the test runner agent runs a full check, and only through the check runner', () => {
  const check = 'node /plugins/code/scripts/check.ts run coverage'
  assert.strictEqual(runInChecks(check, 'agent-1', 'code:test:runner').status, 0)
  assert.strictEqual(runInChecks('pnpm vitest run --coverage', 'agent-1', 'code:test:runner').status, 2)
  for (const other of ['code:backend:coder', 'code:test:e2e', 'other:test:runner']) assert.strictEqual(runInChecks(check, 'agent-1', other).status, 2, other)
})

test('a subagent never runs the full suite or a full check, and still runs its own tests with their coverage', () => {
  for (const command of ['docker compose exec backend pnpm test:coverage', 'pnpm vitest run --coverage', 'node /plugins/code/scripts/check.ts run coverage']) {
    const result = runInChecks(command, 'agent-1')
    assert.strictEqual(result.status, 2, command)
    assert.match(result.stderr, /\[code:full-suite-subagent\]/)
  }
  assert.strictEqual(runInChecks('pnpm vitest run test/a.test.ts --coverage --coverage.include=src/a.ts', 'agent-1').status, 0)
})

const NAMED = { 'backend-coverage': { run: 'docker compose exec -T backend pnpm run coverage', watch: ['src'] }, lint: { run: 'pnpm lint', watch: ['src'] } }
const runNamed = (command: string, agent?: string) => repo({ '.claude/code.json': JSON.stringify({ setup: 'done', checks: NAMED }), ...Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`tests/t${index}.test.ts`, 'x'])) }).hook('filtered-tests', { tool_name: 'Bash', tool_input: { command }, agent_id: agent }).status

test('the command of a suite check counts as the full suite, with any name and any container prefix', () => {
  for (const command of ['pnpm run coverage', 'pnpm coverage', 'docker compose exec backend pnpm run coverage', 'cd backend && pnpm run coverage']) {
    assert.strictEqual(runNamed(command, 'agent-1'), 2, command)
    assert.strictEqual(runNamed(command), 2, command)
  }
  for (const command of ['pnpm run coverage src/a.test.ts', 'pnpm lint', 'pnpm run coverage-report', 'cat coverage.txt']) assert.strictEqual(runNamed(command, 'agent-1'), 0, command)
})

test('a subagent runs the E2E only with a filter', () => {
  for (const command of ['docker compose run --rm e2e npx playwright test', 'docker compose run --rm e2e pnpm exec playwright test --project=chromium']) assert.strictEqual(runInChecks(command, 'agent-1').status, 2, command)
  for (const command of ['docker compose run --rm e2e npx playwright test specs/login.spec.ts', 'docker compose run --rm e2e npx playwright test -g login', 'docker compose run --rm e2e npx playwright test --list']) assert.strictEqual(runInChecks(command, 'agent-1').status, 0, command)
  assert.strictEqual(runInChecks('docker compose run --rm e2e npx playwright test').status, 0)
})

test('a variable does not hide the check runner', () => {
  for (const command of ['C=/plugins/code/scripts/check.ts; node $C run coverage', 'C="/plugins/code/scripts/check.ts" && node "${C}" run coverage']) assert.strictEqual(runInChecks(command, 'agent-1').status, 2, command)
})

test('with checks in the setup, the main session runs the full suite only through the runner', () => {
  const direct = runInChecks('docker compose exec backend pnpm test:coverage')
  assert.strictEqual(direct.status, 2)
  assert.match(direct.stderr, /check\.ts run/)
  assert.strictEqual(runInChecks('node /plugins/code/scripts/check.ts run coverage').status, 0)
})

test('denies the full suite when nothing requires it', () => {
  for (const command of ['pnpm vitest run', 'npx jest', 'php artisan test', 'vendor/bin/pest', 'pytest', 'go test ./...', 'cargo test', 'node --test', 'pnpm test', 'npm run test', 'composer test']) {
    const result = bash(command)
    assert.strictEqual(result.status, 2, command)
    assert.match(result.stderr, /\[code:filtered-tests\]/)
  }
})

test('allows a filtered run', () => {
  const commands = [
    'pnpm vitest related src/upload.ts --run',
    'pnpm vitest run tests/upload',
    'npx jest --findRelatedTests src/upload.ts',
    'php artisan test --filter Upload',
    'docker compose exec -T app php artisan test tests/Feature/Protocol',
    'pytest tests/upload -k limit',
    'pytest tests/test_upload.py::test_limit',
    'go test ./upload/...',
    'go test -run TestLimit ./...',
    'cargo test limit -p upload',
    'node --test tests/a.test.ts',
    'pnpm test -- src/upload.test.ts',
  ]
  for (const command of commands) {
    assert.strictEqual(bash(command).status, 0, command)
  }
})

test('cargo takes a test name or a test file as a filter', () => {
  const filtered = [
    'cargo test updater', 'docker compose exec -T backend cargo test the_pc_knows 2>&1 | tail', 'cargo test --test phone',
    'cargo test --workspace -j 2 dimming', 'sh -c "cargo test --workspace k_01"', 'cargo nextest run updater', 'cargo test --bin=server',
  ]
  const whole = [
    'cargo test --workspace', 'cargo test -j 2', 'cargo test --target x86_64-pc-windows-gnu', 'cargo test --features updater',
    'cargo test --lib', 'sh -c "cargo test"', 'cargo test > out.log', 'cargo test $NAME', 'cargo test -- --nocapture', 'cargo test --test',
  ]
  for (const command of filtered) assert.strictEqual(bash(command).status, 0, command)
  for (const command of whole) assert.strictEqual(bash(command).status, 2, command)
})

test('checks every test run in a compound command', () => {
  for (const separator of [' && ', '; ', '\n', ' || ']) {
    assert.strictEqual(bash(`node --test tests/a.test.ts${separator}npm test`).status, 2, separator)
    assert.strictEqual(bash(`node --test tests/a.test.ts${separator}node --test tests/b.test.ts`).status, 0, separator)
  }
})

test('allows the full suite when the push needs it: tests, no CI, and a code change that is not green', () => {
  const project = gitProject({ 'tests/upload.test.ts': 'test', 'src/upload.ts': 'a', 'tests/b.test.ts': 'x', 'tests/c.test.ts': 'x', 'tests/d.test.ts': 'x', 'tests/e.test.ts': 'x', 'tests/f.test.ts': 'x', 'tests/g.test.ts': 'x', 'tests/h.test.ts': 'x', 'tests/i.test.ts': 'x', 'tests/j.test.ts': 'x', 'tests/k.test.ts': 'x' }, { 'src/upload.ts': 'b' })
  assert.strictEqual(runIn('filtered-tests', project, { command: 'pnpm vitest run' }).status, 0)
  assert.strictEqual(runIn('filtered-tests', project, { command: 'pnpm vitest run' }, [codeEdit('src/upload.ts'), bashRun('pnpm vitest run')]).status, 2)
})

test('the pending call of the full suite is not a green run', () => {
  const project = gitProject({ 'src/upload.ts': 'a', ...Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`tests/t${index}.test.ts`, 'x'])) }, { 'src/upload.ts': 'b' })
  const pending = toolUse('Bash', { command: 'pnpm vitest run' }).line
  assert.strictEqual(runIn('filtered-tests', project, { command: 'pnpm vitest run' }, [codeEdit('src/upload.ts'), pending]).status, 0)
})

test('denies the full suite in a project with CI, where the CI runs it', () => {
  const files = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`tests/t${index}.test.ts`, 'x']))
  const project = gitProject({ ...files, '.github/workflows/ci.yml': 'ci', 'src/upload.ts': 'a' }, { 'src/upload.ts': 'b' })
  assert.strictEqual(runIn('filtered-tests', project, { command: 'pnpm vitest run' }).status, 2)
})

test('runner text inside a heredoc or a quoted string is not a test run', () => {
  const commands = [
    'git commit -m "fix: make npm test faster"',
    "git commit -m \"$(cat <<'EOF'\nfix: run pytest in CI\nEOF\n)\"",
    'echo "run pnpm vitest run"',
    'cat > notes.md <<EOF\nnpm test\nEOF',
  ]
  for (const command of commands) {
    assert.strictEqual(bash(command).status, 0, command)
  }
})

test('a quoted test path still counts as a filter', () => {
  assert.strictEqual(bash("node --test 'hooks/tests/*.test.ts'").status, 0)
})

test('a full suite inside sh -c is still denied', () => {
  assert.strictEqual(bash('docker compose exec -T app sh -c "npm test"').status, 2)
})

test('a command that only reads, installs or asks for help is not a test run', () => {
  const commands = [
    'cat jest.config.js', 'cat vitest.config.ts', 'cat phpunit.xml', 'cat pytest.ini', 'cat /tmp/jest.log',
    'npm install -D vitest', 'pnpm add -D vitest', 'pip install pytest', 'composer require --dev pestphp/pest',
    'pytest --version', 'which vitest', 'npx vitest --help',
  ]
  for (const command of commands) {
    assert.strictEqual(bash(command).status, 0, command)
  }
})

test('denies the full suite in monorepo, wrapper and JVM forms', () => {
  const commands = [
    'pnpm --filter api test', 'pnpm -r test', 'npm -w api test', 'npm --prefix api test', 'yarn workspace api test',
    'npx turbo run test', 'make test', 'npm t', './gradlew test', './mvnw test', 'mvn clean test', 'mvn verify',
    'npx mocha', 'python -m unittest', 'cargo nextest run', 'cargo +nightly test', 'deno test', 'dotnet test',
    'bundle exec rspec', 'cd api && CI=1 npm test', 'docker compose exec app bash -lc "php artisan test"',
  ]
  for (const command of commands) {
    assert.strictEqual(bash(command).status, 2, command)
  }
})

test('a flag value, a redirect or the whole test folder is not a filter', () => {
  const commands = [
    'go test -p 4 ./...', 'pytest -p no:cacheprovider', 'npx vitest run --config ./vitest.config.ts',
    'npm test > /tmp/out.log', 'pytest tests/', 'phpunit -c app/phpunit.xml',
  ]
  for (const command of commands) {
    assert.strictEqual(bash(command).status, 2, command)
  }
})

test('allows a filtered run of the JVM, mocha, unittest and rspec runners', () => {
  const commands = [
    './gradlew test --tests UploadTest', 'mvn test -Dtest=UploadTest', 'npx mocha test/upload.test.js',
    'python -m unittest tests.test_upload', 'bundle exec rspec spec/upload_spec.rb',
  ]
  for (const command of commands) {
    assert.strictEqual(bash(command).status, 0, command)
  }
})


test('a project with a small suite can run it in full', () => {
  const small = Array.from({ length: 3 }, (_, index) => `tests/case-${index}.test.ts`)
  const large = Array.from({ length: 11 }, (_, index) => `tests/case-${index}.test.ts`)
  const inRepo = (files: string[]) => {
    const result = runRule('filtered-tests', { command: 'npm test' }, [], files, {}, true)
    return result.status
  }
  assert.strictEqual(inRepo(small), 0)
  assert.strictEqual(inRepo(large), 2)
  assert.strictEqual(inRepo([]), 2)
})
