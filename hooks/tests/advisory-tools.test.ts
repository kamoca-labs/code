import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { ROOT } from './helpers.ts'

type Tool = { run: string, verdict: string }
type Outputs = { answers: string[], silence: string }

const stacks = fs.readFileSync(path.join(ROOT, 'skills/setup/references/stacks.md'), 'utf8')
const tools = JSON.parse(stacks.match(/```json\n([\s\S]*?)```/)?.[1] ?? '{}') as Record<string, Tool>

const REAL_OUTPUTS: Record<string, Outputs> = {
  npm: {
    answers: ['found 0 vulnerabilities', '1 high severity vulnerability', '5 vulnerabilities (2 moderate, 3 high)'],
    silence: 'npm warn audit request to https://registry.npmjs.org/-/npm/v1/security/advisories/bulk failed, reason: connect ECONNREFUSED\nnpm error audit endpoint returned an error',
  },
  pnpm: {
    answers: ['No known vulnerabilities found', '1 vulnerabilities found', '1 vulnerability found', '5 vulnerabilities found\nSeverity: 2 moderate | 3 high'],
    silence: 'client error (Connect)\ntcp connect error\nConnection refused (os error 61)',
  },
  Composer: {
    answers: ['No security vulnerability advisories found.', 'Found 1 security vulnerability advisory affecting 1 package:', 'Found 7 security vulnerability advisories affecting 1 package:'],
    silence: 'Failed to connect to packagist.org:443\nCould not connect to server\naudit [--no-dev] [-f|--format FORMAT] [--locked]',
  },
  Python: {
    answers: ['No known vulnerabilities found', 'Found 12 known vulnerabilities in 1 package'],
    silence: "requests.exceptions.ProxyError: HTTPSConnectionPool(host='pypi.org', port=443): Max retries exceeded",
  },
  Go: {
    answers: ['No vulnerabilities found.', 'Your code is affected by 1 vulnerability from 1 module.'],
    silence: 'govulncheck: fetching vulnerabilities: Get "https://vuln.go.dev/index/modules.json.gz": connect: connection refused',
  },
  Rust: {
    answers: ['advisories ok', 'advisories FAILED'],
    silence: '[ERROR] failed to fetch advisory database https://github.com/RustSec/advisory-db with cli: failed to fetch latest changes',
  },
}

test('every tool of stacks.md has a verdict that matches its answers and not its network error', () => {
  assert.deepStrictEqual(Object.keys(tools).sort(), Object.keys(REAL_OUTPUTS).sort())
  for (const [name, { answers, silence }] of Object.entries(REAL_OUTPUTS)) {
    const verdict = new RegExp(tools[name].verdict, 'm')
    for (const answer of answers) assert.match(`first line\n${answer}\n`, verdict, name)
    assert.doesNotMatch(silence, verdict, name)
  }
})
