import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { checkState, fingerprint, logFile, projectRoot, readConfig, readResult, resultsDir, runnableChecks, saveResult, watchWithoutFiles } from '../hooks/checks.ts'

const USAGE = 'usage: check.ts run <name> [--force "<reason>"] | check.ts status'
const BUSY = 3
const TAIL_LINES = 30
const root = projectRoot()
const checks = new Map(runnableChecks(readConfig(root)))

function fail(text: string, code = 2): never {
  process.stderr.write(`${text}\n`)
  process.exit(code)
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

function takeLock(resource: string, name: string): () => void {
  const file = path.join(resultsDir(root), 'locks', `${resource.replace(/[^\w-]/g, '_')}.json`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const claim = () => fs.writeFileSync(file, JSON.stringify({ pid: process.pid, check: name }), { flag: 'wx' })
  try {
    claim()
  } catch {
    const owner = JSON.parse(fs.readFileSync(file, 'utf8')) as { pid: number, check: string }
    if (alive(owner.pid)) fail(`BUSY ${owner.check} is running on "${resource}" (process ${owner.pid}). Do other work and run this check after it ends.`, BUSY)
    fs.rmSync(file, { force: true })
    claim()
  }
  return () => fs.rmSync(file, { force: true })
}

function report(name: string, exit: number, note: string): never {
  const log = logFile(root, name)
  const tail = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trimEnd().split('\n').slice(-TAIL_LINES).join('\n') : ''
  const next = exit === 0 ? '' : '\nFix the cause, run only the failed test files with a filter, and run this check again when they pass. If the cause was the environment (a service was down), restore it and run again with --force "<reason>".'
  process.stdout.write(`${tail}\n${exit === 0 ? 'GREEN' : 'RED'} ${name}: ${note}\nLOG ${path.relative(root, log)}${next}\nEXIT=${exit}\n`)
  process.exit(exit)
}

function execute(command: string, name: string): number {
  const output = fs.openSync(logFile(root, name), 'w')
  const { status } = spawnSync('sh', ['-c', command], { cwd: root, stdio: ['ignore', output, output] })
  fs.closeSync(output)
  return status ?? 1
}

function run(name: string, forced: boolean) {
  const check = checks.get(name)
  if (!check) fail(`unknown check "${name}". Checks of .claude/code.json: ${[...checks.keys()].join(', ') || 'none'}`)
  const empty = watchWithoutFiles(root, check.watch)
  if (empty.length) fail(`"${name}" watches ${empty.join(', ')}, where git sees no file. A change there would never make the check run again. Correct "watch" with setup.ts done --plan <file>.`)
  const before = fingerprint(root, check)
  const saved = readResult(root, name)
  if (!forced && saved?.fingerprint === before) report(name, saved.exit, `saved result of ${saved.at}. No watched file changed since then, so it did not run again.`)
  fs.mkdirSync(resultsDir(root), { recursive: true })
  fs.writeFileSync(path.join(root, '.claude', 'local', '.gitignore'), '*\n')
  const release = takeLock(check.uses ?? 'default', name)
  const start = Date.now()
  let exit: number
  try {
    exit = execute(check.run, name)
  } finally {
    release()
  }
  const seconds = Math.round((Date.now() - start) / 1000)
  const unchanged = fingerprint(root, check) === before
  saveResult(root, name, { exit, fingerprint: unchanged ? before : '', at: new Date().toISOString(), seconds })
  report(name, exit, `ran in ${seconds} s.${unchanged ? '' : ' A watched file changed during the run, so the result is not reusable.'}`)
}

function status() {
  for (const [name, check] of checks) {
    const result = readResult(root, name)
    process.stdout.write(`${name.padEnd(24)} ${checkState(root, name, check)}${result ? ` (${result.at}, ${result.seconds} s) LOG ${path.relative(root, logFile(root, name))}` : ''}\n`)
  }
}

const [action, name, flag, reason] = process.argv.slice(2)
if (action === 'status') status()
else if (action !== 'run' || !name || (flag && (flag !== '--force' || !reason?.trim()))) fail(USAGE)
else run(name, flag === '--force')
