import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { configFile, projectRoot, readConfig } from '../../checks.ts'
import { CODE_FILE, deny, readInput, TEST_FILE } from '../../lib.ts'

const MANIFESTS = ['package.json', 'composer.json', 'pyproject.toml', 'requirements.txt', 'go.mod', 'Cargo.toml', 'Gemfile', 'pom.xml', 'build.gradle', 'build.gradle.kts']
const TOOL_CONFIG = /(^|\/)[^/]*(\.config|rc)\.\w+$/
const REFUSAL = /\bsetup\.ts['"]?\s+decline\b/

const input = readInput()
const root = fs.existsSync(projectRoot(input.cwd)) ? fs.realpathSync(projectRoot(input.cwd)) : projectRoot(input.cwd)

function insideGit(): boolean {
  try {
    execFileSync('git', ['rev-parse', '--git-dir'], { cwd: root, stdio: 'ignore', timeout: 3000 })
    return true
  } catch {
    return false
  }
}

function hasManifest(file: string): boolean {
  let folder = path.dirname(file)
  while (folder.startsWith(root)) {
    if (MANIFESTS.some((manifest) => fs.existsSync(path.join(folder, manifest)))) return true
    if (folder === root) return false
    folder = path.dirname(folder)
  }
  return false
}

function productionCode(file: string): boolean {
  const relative = path.relative(root, file)
  return !relative.startsWith('..') && CODE_FILE.test(relative) && !TEST_FILE.test(relative) && !TOOL_CONFIG.test(relative)
}

if (input.agent_id && REFUSAL.test(input.tool_input.command || '')) deny('setup-refusal', input)

const file = input.tool_input.file_path ? path.resolve(root, input.tool_input.file_path) : ''
if (file && [root, projectRoot(input.cwd)].some((folder) => file === configFile(folder))) deny('setup-state', input)
if (file && productionCode(file) && !readConfig(root)?.setup && hasManifest(file) && insideGit()) deny('setup-first', input)
