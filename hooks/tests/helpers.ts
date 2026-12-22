import assert from 'node:assert'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const RULES = path.join(import.meta.dirname, '..', 'rules')
export const ROOT = path.join(import.meta.dirname, '..', '..')

export function rulePath(rule: string): string {
  const file = fs.readdirSync(RULES, { recursive: true, encoding: 'utf8' }).find((entry) => path.basename(entry) === `${rule}.ts`)
  if (!file) throw new Error(`no rule named ${rule} in hooks/rules`)
  return path.join(RULES, file)
}

export type ToolRun = { command: string, stdout?: string, stderr?: string }

export const SESSION = 'test-session'

export function setupProject(projectDir: string, checks: object = {}) {
  fs.mkdirSync(path.join(projectDir, '.claude'), { recursive: true })
  fs.writeFileSync(path.join(projectDir, '.claude', 'code.json'), JSON.stringify({ setup: 'done', checks }))
}

export type Sandbox = {
  casesLog: string
  projectDir: string
  run: (rule: string, toolRun: ToolRun) => SpawnSyncReturns<string>
  pre: (rule: string, toolName: string, toolInput: object) => SpawnSyncReturns<string>
}

export function sandbox({ setup = true } = {}): Sandbox {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'code-hooks-'))
  const casesLog = path.join(dir, 'cases.jsonl')
  const projectDir = path.join(dir, 'project')
  if (setup) setupProject(projectDir)
  const execute = (rule: string, input: object) =>
    spawnSync('node', [rulePath(rule)], {
      input: JSON.stringify({ session_id: SESSION, ...input }),
      encoding: 'utf8',
      env: { ...process.env, HOOK_CASES_LOG: casesLog, CLAUDE_PLUGIN_ROOT: ROOT, CLAUDE_PROJECT_DIR: projectDir },
    })
  const run = (rule: string, { command, stdout = '', stderr = '' }: ToolRun) =>
    execute(rule, { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, tool_response: { stdout, stderr } })
  const pre = (rule: string, toolName: string, toolInput: object) =>
    execute(rule, { hook_event_name: 'PreToolUse', tool_name: toolName, tool_input: toolInput })
  return { casesLog, projectDir, run, pre }
}

export function injected(result: SpawnSyncReturns<string>): string | null {
  assert.strictEqual(result.status, 0, result.stderr)
  if (!result.stdout.trim()) return null
  return JSON.parse(result.stdout).hookSpecificOutput.additionalContext
}

export type Repo = {
  dir: string
  write: (file: string, content: string) => void
  read: (file: string) => string
  cli: (script: string, ...args: string[]) => SpawnSyncReturns<string>
  hook: (rule: string, input: object) => SpawnSyncReturns<string>
}

const git = (cwd: string, ...args: string[]) => spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8' })

export function repo(files: Record<string, string> = {}): Repo {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'code-repo-')))
  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), content)
  }
  for (const [file, content] of Object.entries({ 'package.json': '{}', ...files })) write(file, content)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', 'base')
  const env = { ...process.env, CLAUDE_PROJECT_DIR: dir, CLAUDE_PLUGIN_ROOT: ROOT, HOOK_CASES_LOG: path.join(os.tmpdir(), `code-cases-${process.pid}.jsonl`) }
  return {
    dir,
    write,
    read: (file) => fs.readFileSync(path.join(dir, file), 'utf8'),
    cli: (script, ...args) => spawnSync('node', [path.join(ROOT, 'scripts', `${script}.ts`), ...args], { cwd: dir, encoding: 'utf8', env }),
    hook: (rule, input) => spawnSync('node', [rulePath(rule)], { cwd: dir, input: JSON.stringify({ session_id: SESSION, cwd: dir, ...input }), encoding: 'utf8', env }),
  }
}
