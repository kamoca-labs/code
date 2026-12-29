import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { projectRoot } from '../../checks.ts'
import { blocks, CODE_FILE, inject, isScratch, message, readActiveInput, readTranscript, TEST_FILE, TRANSLATION_FOLDER, uncommittedFiles } from '../../lib.ts'

const VISUAL_FLOW = 'design:style'
const TYPED_VISUAL_FLOW = /^(<command-message>[^<]*<\/command-message>\n)?<command-name>\/design:style<\/command-name>/
const GENERIC_NAME = /^(index|main|mod|page|route|layout|view|handler|controller|service|types)$/i
const REMINDERS = path.join(os.tmpdir(), 'code-test-first')

const input = readActiveInput()
const root = projectRoot(input.cwd)
const file = path.resolve(root, input.tool_input.file_path || '')
const shown = path.relative(root, file)

function visualFlow(): boolean {
  const entries = readTranscript(input.transcript_path || '')
  const failed = new Set(entries.flatMap(blocks).filter((block) => block.type === 'tool_result' && block.is_error).map((block) => block.tool_use_id))
  return entries.some((entry) => {
    const typed = entry.type === 'user' && typeof entry.message?.content === 'string' && TYPED_VISUAL_FLOW.test(entry.message.content)
    return typed || (entry.type === 'assistant' && blocks(entry).some((block) => block.type === 'tool_use' && block.name === 'Skill' && block.input?.skill === VISUAL_FLOW && !failed.has(block.id)))
  })
}

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '')

function subject(): string {
  const { name, dir } = path.parse(file)
  return plain(GENERIC_NAME.test(name) ? path.basename(dir) : name)
}

function relatedTestChanged(): boolean {
  return uncommittedFiles(root).some((changed) => TEST_FILE.test(changed) && CODE_FILE.test(changed) && plain(path.parse(changed).name).includes(subject()))
}

function firstTime(): boolean {
  const key = createHash('sha256').update([input.session_id, input.agent_id, file].join('\0')).digest('hex')
  try {
    fs.mkdirSync(REMINDERS, { recursive: true })
    fs.writeFileSync(path.join(REMINDERS, key), '', { flag: 'wx' })
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'EEXIST'
  }
}

const production = CODE_FILE.test(shown) && !TEST_FILE.test(shown) && !TRANSLATION_FOLDER.test(shown) && !isScratch(file, root)

if (production && !visualFlow() && !relatedTestChanged() && firstTime()) {
  inject('test-first', input, message('context.test-first', { file: shown }), 'PreToolUse')
}
