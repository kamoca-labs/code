import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { type Check, type Config, configFile, projectRoot, readConfig } from '../hooks/checks.ts'

const USAGE = 'usage: setup.ts done --plan <file> | setup.ts decline --quote "<words of the user>" | setup.ts status'
const REQUIRED = ['lint', 'coverage']
const ADVISORIES = 'advisories'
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
const has = (checks: Record<string, Check>, required: string) => Object.keys(checks).some((name) => covers(name, required))

function validPattern(pattern: unknown): boolean {
  try {
    return typeof pattern === 'string' && pattern.trim() !== '' && Boolean(new RegExp(pattern, 'm'))
  } catch {
    return false
  }
}

const validAge = (hours: unknown) => typeof hours === 'number' && hours > 0

function answerProblems([name, check]: [string, Check]): string[] {
  if (check.none?.trim()) return []
  const required = covers(name, ADVISORIES)
  const verdict = (required || check.verdict !== undefined) && !validPattern(check.verdict) ? [`"${name}" needs "verdict": a valid regular expression that matches the output only when the tool gave an answer`] : []
  const age = (required || check.maxAgeHours !== undefined) && !validAge(check.maxAgeHours) ? [`"${name}" needs "maxAgeHours": a number above 0`] : []
  return [...verdict, ...age]
}

function problems(checks: Record<string, Check>, required: string[]): string[] {
  const missing = required.filter((kind) => !has(checks, kind))
    .map((kind) => `no check named "${kind}" or "<package>-${kind}". Add it, or {"none": "<why the project cannot have it>"}`)
  const incomplete = Object.entries(checks).filter(([, check]) => !check.none?.trim() && (!check.run?.trim() || !check.watch?.length))
    .map(([name]) => `"${name}" needs "run" and at least one folder in "watch"`)
  return [...missing, ...incomplete, ...Object.entries(checks).flatMap(answerProblems)]
}

function olderSetup(): boolean {
  const config = readConfig(root)
  return config?.setup === 'done' && !has(config.checks ?? {}, ADVISORIES)
}

function done(plan: string) {
  const { checks = {} } = JSON.parse(fs.readFileSync(plan, 'utf8')) as Config
  const older = olderSetup()
  const found = problems(checks, older ? REQUIRED : [...REQUIRED, ADVISORIES])
  if (found.length) fail(found.join('\n'))
  save({ setup: 'done', date: new Date().toISOString().slice(0, 10), checks })
  if (older && !has(checks, ADVISORIES)) process.stdout.write(`This setup has no "${ADVISORIES}" check, so nothing looks for known vulnerabilities in the dependencies. Offer it to the user.\n`)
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
