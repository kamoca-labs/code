import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { type Check, type Config, configFile, projectRoot, readConfig } from '../hooks/checks.ts'

const USAGE = 'usage: setup.ts done --plan <file> | setup.ts decline --quote "<words of the user>" | setup.ts status'
const REQUIRED = ['lint', 'coverage']
const root = projectRoot()

function fail(text: string): never {
  process.stderr.write(`${text}\n`)
  process.exit(2)
}

function save(config: Config) {
  fs.mkdirSync(path.dirname(configFile(root)), { recursive: true })
  fs.writeFileSync(configFile(root), `${JSON.stringify(config, null, 2)}\n`)
  process.stdout.write(`setup ${config.setup}: ${path.relative(root, configFile(root))}\n`)
}

const covers = (name: string, required: string) => name === required || name.endsWith(`-${required}`)

function problems(checks: Record<string, Check>): string[] {
  const missing = REQUIRED.filter((required) => !Object.keys(checks).some((name) => covers(name, required)))
    .map((required) => `no check named "${required}" or "<package>-${required}". Add it, or {"none": "<why the project cannot have it>"}`)
  const incomplete = Object.entries(checks).filter(([, check]) => !check.none?.trim() && (!check.run?.trim() || !check.watch?.length))
    .map(([name]) => `"${name}" needs "run" and at least one folder in "watch"`)
  return [...missing, ...incomplete]
}

function done(plan: string) {
  const { checks = {} } = JSON.parse(fs.readFileSync(plan, 'utf8')) as Config
  const found = problems(checks)
  if (found.length) fail(found.join('\n'))
  save({ setup: 'done', date: new Date().toISOString().slice(0, 10), checks })
}

function decline(quote: string) {
  if (readConfig(root)?.setup === 'done') fail('the setup of this project is done. A refusal does not replace it.')
  save({ setup: 'declined', date: new Date().toISOString().slice(0, 10), quote })
}

const { positionals: [action], values } = parseArgs({ allowPositionals: true, options: { plan: { type: 'string' }, quote: { type: 'string' } } })
if (action === 'done' && values.plan) done(values.plan)
else if (action === 'decline' && values.quote?.trim()) decline(values.quote.trim())
else if (action === 'status') process.stdout.write(`${readConfig(root)?.setup ?? 'missing'}\n`)
else fail(USAGE)
