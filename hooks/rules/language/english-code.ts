import path from 'node:path'
import { projectRoot } from '../../checks.ts'
import { addedText, CODE_FILE, deny, isScratch, readActiveInput, TEST_FILE, TRANSLATION_FOLDER } from '../../lib.ts'

const NON_ASCII_LETTER = /(?![\x00-\x7F])\p{L}/u

const input = readActiveInput()
const file = input.tool_input.file_path || ''
const root = projectRoot(input.cwd)

const isChecked = CODE_FILE.test(file) && !TRANSLATION_FOLDER.test(file) && !TEST_FILE.test(file) && !isScratch(path.resolve(root, file), root)

if (isChecked && NON_ASCII_LETTER.test(addedText(input))) {
  deny('english-code', input)
}
