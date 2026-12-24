import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export type Check = { run?: string, watch?: string[], uses?: string, verdict?: string, maxAgeHours?: number, none?: string }
export type Config = { setup: 'done' | 'declined', checks?: Record<string, Check>, quote?: string, date?: string }
export type Result = { exit: number, fingerprint: string, at: string, seconds: number, unknown?: boolean }
export type CheckState = 'green' | 'red' | 'unknown' | 'stale' | 'never ran'

const HOUR = 3_600_000
const UNKNOWN_HOURS = 1

export const projectRoot = (cwd?: string) => process.env.CLAUDE_PROJECT_DIR || cwd || process.cwd()
export const configFile = (root: string) => path.join(root, '.claude', 'code.json')
export const resultsDir = (root: string) => path.join(root, '.claude', 'local', 'code')
export const logFile = (root: string, name: string) => path.join(resultsDir(root), `${name}.log`)
const resultFile = (root: string, name: string) => path.join(resultsDir(root), `${name}.json`)

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

export const readConfig = (root: string) => readJson<Config>(configFile(root))
export const readResult = (root: string, name: string) => readJson<Result>(resultFile(root, name))

export function saveResult(root: string, name: string, result: Result) {
  fs.writeFileSync(resultFile(root, name), JSON.stringify(result))
}

export function runnableChecks(config: Config | null): [string, Required<Pick<Check, 'run' | 'watch'>> & Check][] {
  return Object.entries(config?.checks ?? {}).flatMap(([name, check]) => check.run && check.watch?.length ? [[name, { ...check, run: check.run, watch: check.watch }]] : [])
}

function watchedFiles(root: string, watch: string[]): string[] {
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...watch], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return [...new Set(listed.split('\0').filter(Boolean))].sort()
}

export const watchWithoutFiles = (root: string, watch: string[]) => watch.filter((folder) => watchedFiles(root, [folder]).length === 0)

export function fingerprint(root: string, check: Required<Pick<Check, 'run' | 'watch'>>): string {
  const hash = createHash('sha256').update(check.run)
  for (const file of watchedFiles(root, check.watch)) {
    const absolute = path.join(root, file)
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) continue
    hash.update(`\0${file}\0`).update(fs.readFileSync(absolute))
  }
  return hash.digest('hex')
}

export function expired(result: Result, check: Check): boolean {
  const limit = result.unknown ? UNKNOWN_HOURS : check.maxAgeHours
  return limit !== undefined && Date.now() - Date.parse(result.at) > limit * HOUR
}

export function checkState(root: string, name: string, check: Required<Pick<Check, 'run' | 'watch'>> & Check): CheckState {
  const result = readResult(root, name)
  if (!result) return 'never ran'
  if (watchWithoutFiles(root, check.watch).length || result.fingerprint !== fingerprint(root, check) || expired(result, check)) return 'stale'
  if (result.unknown) return 'unknown'
  return result.exit === 0 ? 'green' : 'red'
}
