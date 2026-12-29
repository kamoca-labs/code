import { deny, readActiveInput, splitHeredocs } from '../../../lib.ts'

const E2E_RUNNER = /\b(playwright\s+test|cypress\s+(run|open)|artisan\s+dusk)\b/
const IN_CONTAINER = /\bdocker(\s+compose|-compose)?\s+(run|exec)\b/

const RUNS_TEXT = new RegExp([
  /(^|[\s;&|(/"'])((ba|z|da|k)?sh|ssh|source|eval|xargs|chmod|npm|pnpm|yarn|bun|make)(?=[\s;&|<>)"']|$)/,
  /(^|[;&|(\n])\s*(\w+=\S*\s+)*(\.\s|["']?\$|\S+\.(ba|z)?sh\b)/,
].map((pattern) => pattern.source).join('|'))
const STARTS_PROCESS = /\b(subprocess|child_process|os\.(system|popen|exec\w*|spawn\w*))\b/

function withoutHeredocData(text: string): string {
  const { outer, bodies } = splitHeredocs(text)
  const mayRun = RUNS_TEXT.test(outer) || bodies.some((body) => body.substitutes || STARTS_PROCESS.test(body.text))
  return mayRun ? text : outer
}

const input = readActiveInput()
const command = withoutHeredocData(input.tool_input.command || '')

if (E2E_RUNNER.test(command) && !IN_CONTAINER.test(command)) {
  deny('e2e-container', input)
}
