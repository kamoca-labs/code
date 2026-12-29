import assert from 'node:assert'
import { test } from 'node:test'
import { sandbox } from '../../helpers.ts'

const bash = (command: string) => sandbox().pre('e2e-container', 'Bash', { command })

test('denies an E2E runner on the host', () => {
  for (const command of ['npx playwright test', 'pnpm exec playwright test tests/e2e', 'npx cypress run', 'yarn cypress run --spec items.cy.ts', 'php artisan dusk']) {
    const result = bash(command)
    assert.strictEqual(result.status, 2, command)
    assert.match(result.stderr, /\[code:e2e-container\].*docker compose run/)
  }
})

test('allows an E2E runner inside a container', () => {
  for (const command of ['docker compose run --rm e2e npx playwright test', 'docker compose exec -T e2e npx cypress run', 'docker run --rm -v .:/app mcr.microsoft.com/playwright:v1.56.0-noble npx playwright test', 'docker exec e2e php artisan dusk']) {
    assert.strictEqual(bash(command).status, 0, command)
  }
})

const RUN = 'npx playwright test'
const heredoc = (opening: string, body = RUN) => `${opening} <<'E'\n${body}\nE\n`

test('allows the words of a run inside the text of a heredoc', () => {
  for (const command of [
    heredoc('cat > /tmp/x/dig.py', "WORDS = [r'playwright test', r'cypress run']"),
    `${heredoc('cat > /tmp/x/dig.py', "WORDS = [r'playwright test']")}python3 -I /tmp/x/dig.py`,
    heredoc('python3 -', "print('playwright test')"),
    heredoc('cat > /tmp/x/e2e.sh'),
    `cat > /tmp/x/a.md <<'A' && cat > /tmp/x/b.md <<-B\n${RUN}\nA\n${RUN}\n\tB\nls /tmp/x`,
  ]) assert.strictEqual(bash(command).status, 0, command)
})

test('allows a heredoc that a shell reads inside a container', () => {
  assert.strictEqual(bash(heredoc('docker compose exec -T e2e bash')).status, 0)
})

test('denies a heredoc that a shell of the host runs', () => {
  for (const command of [
    heredoc('bash'), heredoc('sh'), heredoc('zsh -e'), heredoc('/bin/bash -s'), heredoc('sudo bash'),
    `cat <<'E' | bash\n${RUN}\nE`,
    `cat > /tmp/x/note.md <<E\n$(${RUN})\nE`,
  ]) assert.strictEqual(bash(command).status, 2, command)
})

test('denies a script that the same command writes and then runs', () => {
  const written = heredoc('cat > /tmp/x/e2e.sh')
  for (const command of [
    `${written}bash /tmp/x/e2e.sh`, `${written}chmod +x /tmp/x/e2e.sh && /tmp/x/e2e.sh`, `${written}CI=1 /tmp/x/e2e.sh`, `${written}. /tmp/x/e2e.sh`,
    `F=/tmp/x/e2e\n${heredoc('cat > "$F"')}"$F"`,
    `${heredoc('cat > package.json', '{ "scripts": { "e2e": "playwright test" } }')}npm run e2e`,
    `${heredoc('cat > /tmp/x/run.py', "import subprocess\nsubprocess.run('npx playwright test', shell=True)")}python3 /tmp/x/run.py`,
  ]) assert.strictEqual(bash(command).status, 2, command)
})

test('denies a host run next to a heredoc', () => {
  for (const command of [
    `cat > /tmp/x/a.md <<'E' && ${RUN}\ntext\nE`,
    `${heredoc('cat > /tmp/x/a.md', 'text')}${RUN}`,
    `cat > /tmp/x/a.md <<'E'\nE\n${RUN}`,
    `cat <<< E\n${RUN}\nE`,
    `cat > /tmp/x/a.md <<'E'\n${RUN}`,
    `${heredoc('cat > /tmp/x/a.md', 'docker compose run --rm e2e')}${RUN}`,
  ]) assert.strictEqual(bash(command).status, 2, command)
})

test('denies a wrapper script, because the command does not show a container', () => {
  assert.strictEqual(bash(`$S/prod.sh run --rm -T e2e ${RUN} tests/login.spec.ts`).status, 2)
})

test('allows commands that do not run E2E tests', () => {
  for (const command of ['npx playwright install chromium', 'pnpm vitest run src/upload.test.ts', 'grep playwright package.json']) {
    assert.strictEqual(bash(command).status, 0, command)
  }
})
