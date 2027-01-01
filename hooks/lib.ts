import { execFileSync } from 'node:child_process'
import { projectRoot, readConfig } from './checks.ts'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export type HookInput = {
  tool_name?: string
  tool_input: {
    command?: string
    file_path?: string
    content?: string
    new_string?: string
    edits?: { new_string: string }[]
  }
  transcript_path?: string
  last_assistant_message?: string
  session_id?: string
  agent_id?: string
  agent_type?: string
  cwd?: string
  tool_response?: { stdout?: string, stderr?: string }
}

const CASES_LOG = process.env.HOOK_CASES_LOG || path.join(os.homedir(), '.claude', 'hook-cases.jsonl')
const MESSAGES: Record<string, string> = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'locales', 'en.json'), 'utf8'))

export const CODE_FILE = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte|astro|php|py|go|rs|java|kt|rb|cs)$/
export const TRANSLATION_FOLDER = /(^|\/)(lang|locales?|i18n|l10n|translations?)\//
export const TEST_FILE = /(^|\/)(tests?|__tests__|specs?)\/|[._](test|spec)\.\w+$|(^|\/)test_[^/]+\.py$/

const TEST_RUNNER = new RegExp([
  /\b(npx|pnpm( exec)?|bunx)\s+(vitest|jest|mocha)\b/,
  /(^|[\s;&|/])(vitest|jest|pest|phpunit|pytest|mocha|rspec)(?=\s|$|")/,
  /\b(npm|pnpm|yarn|bun)(\s+--?[\w-]+(\s+[^-\s]\S*)?)*\s+(run\s+)?test\b/,
  /\b(npm\s+t|composer(\s+run)?\s+test|yarn\s+workspace\s+\S+\s+(run\s+)?test)\b/,
  /\b(turbo|nx)\s+(run\s+)?test\b/,
  /\bmake\s+test\b/,
  /\bartisan\s+test\b/,
  /\bnode\s+--test\b/,
  /\bpython3?\s+-m\s+(pytest|unittest)\b/,
  /\bcargo\s+(\+\S+\s+)?(test|nextest\s+run)\b/,
  /\b(go|deno|dotnet)\s+test\b/,
  /(^|[\s;&|/])(mvnw?|gradlew?)(\s+\S+)*?\s+(test|verify)\b/,
].map((pattern) => pattern.source).join('|'))

const LAUNCHER = /^(npm|pnpm|pnpx|npx|yarn|bun|bunx|composer|php|artisan|python3?|uv|poetry|go|cargo|mvnw?|gradlew?|make|docker|podman|sh|bash|zsh|node|deno|dotnet|bundle|turbo|nx|vitest|jest|pest|phpunit|pytest|mocha|rspec)$/
const COMMAND_PREFIX = /^[\s({$"']*((\w+=\S*|env|sudo|time|exec)\s+)*/
const SETUP = /\b(npm|pnpm|yarn|bun|composer|uv|poetry)\s+(install|i|add|ci|require|remove|uninstall|update|upgrade)\b|\s--(help|version)\b|\s-[hV](\s|$)/
const SEGMENT = /&&|\|\||[;|\n]/

const HEREDOC = /<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?(\n\s*\2\s*(\n|$)|$)/g
const QUOTED = /(\s-\w*c\s+)?('[^']*'|"(?:\\.|[^"\\])*")/g

export function shellCode(command: string): string {
  return command.replace(HEREDOC, '\n').replace(QUOTED, (quoted, shellFlag) => (shellFlag || !/\s/.test(quoted) ? quoted : "''"))
}

export function shellCommands(command: string): string[] {
  return shellCode(command).split(SEGMENT).map((segment) => segment.trim()).filter(Boolean)
}

const HEREDOC_MARKER = /(?<!<)<<(-?)[ \t]*(['"\\]?)([\w.-]+)/g

export type HeredocBody = { text: string, substitutes: boolean }

export function splitHeredocs(command: string): { outer: string, bodies: HeredocBody[] } {
  const lines = command.split('\n')
  const outer: string[] = []
  const bodies: HeredocBody[] = []
  let next = 0
  while (next < lines.length) {
    const line = lines[next++]
    outer.push(line)
    for (const [, dash, quote, delimiter] of line.matchAll(HEREDOC_MARKER)) {
      const end = lines.findIndex((text, index) => index >= next && (dash ? text.replace(/^\t+/, '') : text) === delimiter)
      if (end < 0) break
      const text = lines.slice(next, end).join('\n')
      bodies.push({ text, substitutes: !quote && /\$\(|`/.test(text) })
      next = end + 1
    }
  }
  return { outer: outer.join('\n'), bodies }
}

const ASSIGNMENT =/(?:^|[\s;&|(])([A-Za-z_]\w*)=("[^"`]*"|'[^']*'|[^\s;&|()"'`]*)/g
const VARIABLE = /\$(?:\{(\w+)\}|(\w+))/g
const LOOP = /\bfor\s+([A-Za-z_]\w*)\s+in\s+([^;\n]+)/g
const PLAIN_NAME = /^\w[\w-]*(\.[\w-]+)*$/
const NEW_TEMPORARY = /\$\(mktemp[^)]*\)/g
const TEMPORARY_WITH_DEFAULT = /\$\{TMPDIR:?-\/tmp\/?\}/g

const withoutPrivate = (file: string) => file.replace(/^\/private(?=\/(tmp|var)\/)/, '')
const isInside = (file: string, folder: string) => file.startsWith(`${withoutPrivate(folder)}/`)

export function isScratch(file: string, root: string): boolean {
  if (!path.isAbsolute(file)) return false
  const resolved = withoutPrivate(path.resolve(file))
  return ['/tmp', os.tmpdir()].some((folder) => isInside(resolved, folder)) && !isInside(resolved, root)
}

export function expandVariablesWithOneValue(command: string): string {
  const text = command.replace(TEMPORARY_WITH_DEFAULT, '${TMPDIR}').replace(NEW_TEMPORARY, path.join(os.tmpdir(), 'mktemp'))
  const values = new Map<string, string | null>([['TMPDIR', os.tmpdir()]])
  const expand = (value: string) => value.replace(VARIABLE, (match, braced, bare) => values.get(braced ?? bare) ?? match)
  for (const [, name, raw] of text.matchAll(ASSIGNMENT)) {
    const value = expand(raw.replace(/^["']|["']$/g, ''))
    values.set(name, values.has(name) && values.get(name) !== value ? null : value)
  }
  return expand(text)
}

export function expandLoopNames(command: string): string {
  return [...command.matchAll(LOOP)].reduce((text, [, name, words]) => {
    const mentions = command.match(new RegExp(`(?<![\\w$.{/-])${name}\\b`, 'g')) || []
    const names = words.trim().split(/\s+/)
    if (mentions.length !== 1 || !names.every((each) => PLAIN_NAME.test(each))) return text
    return text.replace(VARIABLE, (match, braced, bare) => (braced ?? bare) === name ? names[0] : match)
  }, command)
}

export function launchedCommands(command: string): string[] {
  return shellCommands(command).map((segment) => segment.replace(COMMAND_PREFIX, '')).filter((segment) => LAUNCHER.test(segment.split(/\s/)[0].split('/').at(-1) || '') && !SETUP.test(segment))
}

export function testRunsArguments(command: string): string[] {
  return launchedCommands(command).flatMap((segment) => {
    const match = TEST_RUNNER.exec(segment)
    return match ? [segment.slice(match.index + match[0].length)] : []
  })
}

export function testRunArguments(command: string): string | null {
  return testRunsArguments(command)[0] ?? null
}

export function addedText({ tool_input }: HookInput): string {
  const edits = tool_input.edits?.map((edit) => edit.new_string) || []
  return [tool_input.content, tool_input.new_string, ...edits].filter(Boolean).join('\n')
}

export type TranscriptBlock = { type: string, id?: string, name?: string, text?: string, is_error?: boolean, tool_use_id?: string, input?: { file_path?: string, command?: string, subject?: string, description?: string, subagent_type?: string, skill?: string } }
export type TranscriptEntry = { type: string, message?: { role?: string, content?: string | TranscriptBlock[] }, toolUseResult?: { answers?: Record<string, string> } }

export function blocks(entry: TranscriptEntry): TranscriptBlock[] {
  const content = entry.message?.content
  return Array.isArray(content) ? content : []
}

export function readTranscript(transcriptPath: string): TranscriptEntry[] {
  try {
    return fs.readFileSync(transcriptPath, 'utf8').split('\n').filter(Boolean).flatMap((line) => {
      try {
        const entry = JSON.parse(line)
        return entry && typeof entry === 'object' ? [entry] : []
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}

export const isCodeEdit = (block: TranscriptBlock) => block.type === 'tool_use' && /^(Edit|MultiEdit|Write)$/.test(block.name || '') && CODE_FILE.test(block.input?.file_path || '')

export function message(key: string, params: Record<string, string> = {}): string {
  return withPluginRoot(MESSAGES[key]).replace(/\{(\w+)\}/g, (match, name) => params[name] ?? match)
}

export function readInput(): HookInput {
  return JSON.parse(fs.readFileSync(0, 'utf8'))
}

export function readActiveInput(): HookInput {
  const input = readInput()
  if (readConfig(projectRoot(input.cwd))?.setup !== 'done') process.exit(0)
  return input
}

export function output({ tool_response }: HookInput): string {
  return [tool_response?.stdout, tool_response?.stderr].filter(Boolean).join('\n')
}

function withPluginRoot(text: string): string {
  return text.replaceAll('${CLAUDE_PLUGIN_ROOT}', process.env.CLAUDE_PLUGIN_ROOT || '')
}

function capture(useCase: object) {
  try {
    fs.appendFileSync(CASES_LOG, `${JSON.stringify({ plugin: 'code', origin: 'real', ...useCase })}\n`)
  } catch {}
}

export function deny(rule: string, input: HookInput, found = ''): never {
  const reason = [found && `Found: ${found}.`, message(`deny.${rule}`)].filter(Boolean).join(' ')
  capture({ description: reason, tool_name: input.tool_name, tool_input: input.tool_input, deny: [rule] })
  process.stderr.write(`[code:${rule}] ${reason}\n`)
  process.exit(2)
}

export function inject(rule: string, input: HookInput, context: string, event = 'PostToolUse') {
  capture({
    description: message('capture.injected', { rule }),
    tool_name: input.tool_name,
    tool_input: input.tool_input,
    tool_response: input.tool_response,
    inject: [rule],
  })
  addContext(event, context)
}

export function addContext(hookEventName: string, context: string) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: context } }))
}

const FILTER_FLAG = /(^|\s)(-k|-t|-run|-p(?!\s+(\d|no:))|--filter|--group|--grep|--tests|-Dtest|--test-name-pattern|--testNamePattern|--testPathPattern|--findRelatedTests|related)(\s|=|$)|::/
const VALUE_FLAG = /^(-c|--config|--configuration|--rootdir|--root)$/
const REDIRECT = /^\d*[<>]/
const TEST_ROOT = /^(\.\/)?(tests?|specs?|__tests__)\/?$/
const PATH_LIKE = /\/|\.(test|spec)\.|_test\.|_spec\.|Test\.php|test_/

function isTestPath(token: string, previous = '') {
  return !/^[-'"]/.test(token) && !REDIRECT.test(token) && !REDIRECT.test(previous) && !VALUE_FLAG.test(previous) &&
    token !== './...' && !TEST_ROOT.test(token) && PATH_LIKE.test(token)
}

// True when the arguments of a test runner select no test: the run is the full suite.
export function unfiltered(args: string): boolean {
  if (FILTER_FLAG.test(args)) return false
  const tokens = args.trim().split(/\s+/)
  return !tokens.some((token, index) => isTestPath(token.replace(/^['"]|['"]$/g, ''), tokens[index - 1]))
}

const CARGO_RUN = /\bcargo\s+(?:\+\S+\s+)?(?:test|nextest\s+run)\b([^>]*)/
const CARGO_VALUE = /^(-[jFZ]|--(jobs|features|target|target-dir|manifest-path|profile|color|message-format|exclude|config|package))$/
const CARGO_TARGET = /^--(test|bin|example|bench)$/
const CARGO_TARGET_NAME = /^--(test|bin|example|bench)=[\w-]+$/

function cargoSelects(segment: string): boolean {
  const args = CARGO_RUN.exec(segment)?.[1].split(/\s--(?:\s|$)/)[0] ?? ''
  const tokens = args.replace(/['"]/g, ' ').trim().split(/\s+/)
  return tokens.some((token, index) => CARGO_TARGET_NAME.test(token) ||
    (/^[A-Za-z_][\w:-]*$/.test(token) && (CARGO_TARGET.test(tokens[index - 1]) || !CARGO_VALUE.test(tokens[index - 1]))))
}

export function runsFullSuite(command: string): boolean {
  return launchedCommands(command).some((segment) => testRunsArguments(segment).some(unfiltered) && !cargoSelects(segment))
}

const CI_CONFIGS =['.github/workflows', '.gitlab-ci.yml', 'bitbucket-pipelines.yml', '.circleci/config.yml', 'Jenkinsfile', 'azure-pipelines.yml', '.drone.yml', '.woodpecker.yml']
const gitOutput = (root: string, args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 })

export const hasCi = (root: string) => CI_CONFIGS.some((config) => fs.existsSync(path.join(root, config)))

export function testFileCount(root: string): number {
  try {
    return gitOutput(root, ['ls-files', '--cached', '--others', '--exclude-standard']).split('\n').filter((file) => TEST_FILE.test(file)).length
  } catch {
    return 0
  }
}

// The files of the commits that a push or a PR/MR would send. null when git cannot tell.
export function filesToPush(root: string): string[] | null {
  for (const base of ['@{upstream}', 'origin/HEAD', 'origin/main', 'origin/master']) {
    try {
      return gitOutput(root, ['diff', '--name-only', `${base}...HEAD`]).split('\n').filter(Boolean)
    } catch {}
  }
  return null
}

function trackedFiles(root: string): string[] {
  try {
    return gitOutput(root, ['ls-files']).split('\n')
  } catch {
    return []
  }
}

export function codeToPush(root: string, commitsInTheSameCommand: boolean): boolean {
  return [...(filesToPush(root) ?? trackedFiles(root)), ...(commitsInTheSameCommand ? uncommittedFiles(root) : [])].some((file) => CODE_FILE.test(file))
}

export function uncommittedFiles(root: string): string[] {
  try {
    return gitOutput(root, ['status', '--porcelain', '-z', '--untracked-files=all', '--no-renames']).split('\0').filter(Boolean).map((line) => line.slice(3))
  } catch {
    return []
  }
}

export function suiteGreenSinceLastEdit(transcriptPath: string | undefined): boolean {
  const entries = readTranscript(transcriptPath || '')
  // A run counts only with a result: the pending call that the hook judges now has none.
  const passed = new Set(entries.flatMap((entry) => blocks(entry).filter((block) => block.type === 'tool_result' && !block.is_error).map((block) => block.tool_use_id)))
  let lastEdit = -1
  let lastGreen = -1
  entries.forEach((entry, index) => {
    for (const block of blocks(entry)) {
      if (isCodeEdit(block)) lastEdit = index
      if (block.type === 'tool_use' && block.name === 'Bash' && passed.has(block.id) && runsFullSuite(block.input?.command || '')) lastGreen = index
    }
  })
  return lastGreen > lastEdit
}

// No CI, tests in the project, and code changed since the last green run of the full suite: Claude runs the suite, without a question.
export function suiteRequired(root: string, transcriptPath: string | undefined): boolean {
  if (hasCi(root) || testFileCount(root) === 0) return false
  const files = filesToPush(root)
  const changed = files ? files.some((file) => CODE_FILE.test(file)) : readTranscript(transcriptPath || '').some((entry) => blocks(entry).some(isCodeEdit))
  return changed && !suiteGreenSinceLastEdit(transcriptPath)
}
