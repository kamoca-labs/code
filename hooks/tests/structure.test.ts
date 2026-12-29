import assert from 'node:assert'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { ROOT } from './helpers.ts'

const HOOKS_DIR = path.join(ROOT, 'hooks')
const SKILLS_DIR = path.join(ROOT, 'skills')
const SKILLS = ['audit', 'code', 'setup']
const AGENTS = ['backend/auditor', 'backend/coder','frontend/auditor', 'frontend/coder', 'test/backend/feature', 'test/backend/unit', 'test/e2e', 'test/frontend/feature', 'test/frontend/unit', 'test/runner']
const READ_ONLY = /^tools: Read, Bash$/m
const WRITES = /^tools: Read, Edit, Write, Bash$/m
const FOLDERS = ['clean-code', 'flow', 'language', 'principles', 'test', 'test/e2e']
const RULE_FOLDERS = ['flow', 'language', 'test', 'test/e2e']
const FLOW_REFERENCES = ['flow/agents', 'flow/atdd', 'flow/change', 'flow/checks', 'flow/screening', 'test/acceptance-criteria', 'test/e2e/e2e-container', 'test/e2e/e2e-performance', 'test/filtered-tests', 'test/real-world-edges']
const DESCRIPTION_LIMIT = 300
const SKILL_LINES = 100

const read = (...parts: string[]) => fs.readFileSync(path.join(ROOT, ...parts), 'utf8')
const skillText = (skill: string) => read('skills', skill, 'SKILL.md')
const agentText = (agent: string) => read('agents', `${agent}.md`)
const filesUnder = (folder: string, extension: string) => fs.readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith(extension)).map((file) => file.slice(0, -extension.length)).sort()
const rules = filesUnder('hooks/rules', '.ts')
const hooksJson = read('hooks', 'hooks.json')
const wired = [...hooksJson.matchAll(/rules\/([\w/-]+)\.ts/g)].map((match) => match[1])
const references = SKILLS.flatMap((skill) => {
  const dir = path.join(SKILLS_DIR, skill, 'references')
  return fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.md')).sort().map((file) => ({ skill, file, text: fs.readFileSync(path.join(dir, file), 'utf8') })) : []
})
const codeReferences = references.filter(({ skill }) => skill === 'code')
const markdownFiles = [
  ...SKILLS.map((skill) => `skills/${skill}/SKILL.md`),
  ...AGENTS.map((agent) => `agents/${agent}.md`),
  ...references.map(({ skill, file }) => `skills/${skill}/references/${file}`),
  'README.md', 'USAGE.md', 'CLAUDE.md',
]

test('every rule is wired once in hooks.json by its full path, and has its own test in the same folder', () => {
  assert.deepStrictEqual([...wired].sort(), rules)
  assert.deepStrictEqual(rules.filter((rule) => !fs.existsSync(path.join(import.meta.dirname, `${rule}.test.ts`))), [])
})

test('the rules are in folders by subject, and every rule name is unique', () => {
  assert.deepStrictEqual([...new Set(rules.map((rule) => path.dirname(rule)))].sort(), RULE_FOLDERS)
  assert.strictEqual(new Set(rules.map((rule) => path.basename(rule))).size, rules.length)
})

test('the skills are visible to Claude, because the workflow of another plugin calls them by name', () => {
  assert.deepStrictEqual(fs.readdirSync(SKILLS_DIR).filter((name) => !name.startsWith('.')).sort(), SKILLS)
  for (const skill of SKILLS) assert.doesNotMatch(skillText(skill), /^disable-model-invocation: true$/m, skill)
})

test('every skill and agent says when to use it and when not to, in 300 characters or fewer', () => {
  const described = [...SKILLS.map((skill) => ({ name: skill, text: skillText(skill) })), ...AGENTS.map((agent) => ({ name: agent, text: agentText(agent) }))]
  for (const { name, text } of described) {
    const description = text.match(/^description: (.*)$/m)?.[1] ?? ''
    assert.match(description, /Use (when|with)/, `${name}: no trigger`)
    assert.match(description, /Not (for|before)/, `${name}: no exclusion`)
    assert.ok(description.length <= DESCRIPTION_LIMIT, `${name}: ${description.length}`)
    assert.doesNotMatch(description, /: /, `${name}: a colon with a space breaks the YAML of the frontmatter`)
  }
})

test('only the runner has a fixed model, because who starts an agent chooses it by the item', () => {
  assert.deepStrictEqual(AGENTS.filter((agent) => /^model:/m.test(agentText(agent))), ['test/runner'])
  assert.match(read('skills/code/references/flow/agents.md'), /Choose the model at each start/)
})

test('the main skill stays short and leaves the detail to the references', () => {
  assert.ok(skillText('code').split('\n').length <= SKILL_LINES)
})

test('the screening lists exactly the references of the principles', () => {
  const listed = [...read('skills/code/references/flow/screening.md').matchAll(/^\| `([\w/-]+)\.md`/gm)].map((match) => match[1]).sort()
  assert.deepStrictEqual(listed, codeReferences.map(({ file }) => file.replace(/\.md$/, '')).filter((name) => !FLOW_REFERENCES.includes(name)).sort())
})

test('the references of code are in folders by subject, and every file name is unique', () => {
  assert.deepStrictEqual([...new Set(codeReferences.map(({ file }) => path.dirname(file)))].sort(), FOLDERS)
  const names = codeReferences.map(({ file }) => path.basename(file))
  assert.deepStrictEqual(names.filter((name, index) => names.indexOf(name) !== index), [])
})

test('a reference names a file of its folder by the name, and any other by the path from references', () => {
  const names = codeReferences.map(({ file }) => path.basename(file))
  for (const { file, text } of codeReferences) {
    for (const [, target] of text.matchAll(/`([\w/-]+\.md)`/g)) {
      if (!names.includes(path.basename(target))) continue
      const place = target.includes('/') ? target : path.join(path.dirname(file), target)
      assert.ok(codeReferences.some((reference) => reference.file === place), `${file} names ${target}`)
    }
  }
})

test('every other reference is linked from the skill that owns it', () => {
  for (const name of FLOW_REFERENCES) assert.ok(skillText('code').includes(`references/${name}.md`), name)
  for (const { skill, file } of references.filter((reference) => reference.skill !== 'code')) assert.ok(skillText(skill).includes(`references/${file}`), file)
})

test('there is one agent per side and role, and each one loads the common rules', () => {
  const found = fs.readdirSync(path.join(ROOT, 'agents'), { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.md')).map((file) => file.replace(/\.md$/, '')).sort()
  assert.deepStrictEqual(found, AGENTS)
  for (const agent of AGENTS) {
    assert.match(agentText(agent), new RegExp(`^name: ${path.basename(agent)}$`, 'm'))
    assert.match(agentText(agent), /references\/flow\/agents\.md/, agent)
    assert.ok(read('skills/code/references/flow/agents.md').includes(`code:${agent.replaceAll('/', ':')}`), agent)
  }
})

test('the agents keep their roles apart, and none runs the full suite or commits', () => {
  const common = read('skills/code/references/flow/agents.md')
  for (const line of [/Never write production code/, /Never run the full suite/, /Never commit/, /Never skip, focus or weaken/, /Never edit a test/]) assert.match(common, line)
  for (const agent of AGENTS.filter((name) => name.endsWith('auditor'))) assert.match(agentText(agent), READ_ONLY, agent)
})

test('every agent has only the tools of its role, so it opens with little context', () => {
  for (const agent of AGENTS.filter((name) => name !== 'frontend/coder')) assert.match(agentText(agent), /auditor$|runner$/.test(agent) ? READ_ONLY : WRITES, agent)
})

test('the front-end coder also has the browser, to look at its own screen in its own tab', () => {
  for (const line of [/^tools: Read, Edit, Write, Bash, mcp__Claude_Browser__\*$/m, /in a tab that you open and close/, /The coordinator still proves the appearance/]) assert.match(agentText('frontend/coder'), line)
})

test('the common rules say how to edit a file, and which runs belong to the coordinator', () => {
  const common = read('skills/code/references/flow/agents.md').match(/^## Rules of every agent$([\s\S]*?)^## /m)?.[1] ?? ''
  for (const line of [/`Read`, then `Edit` or `Write`, never the shell/, /literal absolute path in the temporary folder, or a relative one after a `cd` to a literal path there/, /full suite, the full coverage or the full lint/, /at the end, once, the lint and the types of your files/]) assert.match(common, line)
})

test('the runner only runs, and reads the last run before it decides', () => {
  assert.match(agentText('test/runner'), READ_ONLY)
  assert.match(agentText('test/runner'), /check\.ts status/)
  assert.match(agentText('test/runner'), /references\/flow\/checks\.md/)
})

test('the E2E tester starts from the journeys that already have a spec, and can answer that none is needed', () => {
  assert.match(agentText('test/e2e'), /NO NEW E2E/)
  assert.match(read('skills/code/references/test/e2e/e2e-tests.md'), /^## How many$/m)
})
test('every reference path named in a skill or an agent exists', () => {
  for (const skill of SKILLS) {
    for (const [, file] of skillText(skill).matchAll(/`((?:\.\.\/code\/)?references\/[\w/-]+\.md)`/g)) assert.ok(fs.existsSync(path.resolve(SKILLS_DIR, skill, file)), `${skill}: ${file}`)
  }
  for (const agent of AGENTS) {
    for (const [, file] of agentText(agent).matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w/.-]+\.md)/g)) assert.ok(fs.existsSync(path.join(ROOT, file)), `${agent}: ${file}`)
  }
})

test('no text points to a file or a skill that belongs to craft', () => {
  for (const file of [...markdownFiles, 'hooks/locales/en.json']) assert.doesNotMatch(read(file), /\.\.\/craft\/|skills\/craft\/|craft:(craft|setup|audit|atdd|i18n)\b/, file)
})

test('a reference with more than 100 lines starts with a table of contents', () => {
  for (const reference of references.filter((item) => item.text.split('\n').length > 100)) {
    assert.match(reference.text.slice(0, 600), /^## Contents$/m, `${reference.skill}/${reference.file}`)
  }
})

test('no hook injects text at the start of a session or on a prompt', () => {
  const events = Object.keys(JSON.parse(hooksJson).hooks)
  assert.deepStrictEqual(events.filter((event) => ['SessionStart', 'UserPromptSubmit'].includes(event)), [])
})

test('every relative markdown link points to a file that exists', () => {
  for (const file of markdownFiles) {
    for (const [, target] of read(file).replace(/```[\s\S]*?```/g, '').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:|#|<)/.test(target)) continue
      assert.ok(fs.existsSync(path.resolve(ROOT, path.dirname(file), target.split('#')[0])), `${file} links ${target}`)
    }
  }
})

test('every plugin path in a hook message resolves to a file that exists', () => {
  const messages = JSON.parse(read('hooks/locales/en.json')) as Record<string, string>
  const keys = Object.keys(messages).filter((key) => messages[key].includes('${CLAUDE_PLUGIN_ROOT}'))
  assert.ok(keys.length > 0)
  const script = `import { message } from ${JSON.stringify(path.join(HOOKS_DIR, 'lib.ts'))}; console.log(JSON.stringify(${JSON.stringify(keys)}.map((key) => message(key))))`
  const result = spawnSync('node', ['--input-type=module', '-e', script], { encoding: 'utf8', env: { ...process.env, CLAUDE_PLUGIN_ROOT: ROOT } })
  assert.strictEqual(result.status, 0, result.stderr)
  for (const text of JSON.parse(result.stdout) as string[]) {
    assert.doesNotMatch(text, /undefined|\$\{CLAUDE_PLUGIN_ROOT\}/, text)
    for (const [file] of text.matchAll(/\/\S+?\.(md|ts)\b/g)) if (file.startsWith(ROOT)) assert.ok(fs.existsSync(file), file)
  }
})
