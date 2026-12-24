import { checkState, projectRoot, readConfig, runnableChecks } from '../../checks.ts'
import { codeToPush, deny, hasCi, inject, message, readActiveInput, suiteRequired } from '../../lib.ts'

const PUSH_OR_REVIEW = /\b(git\s+push|gh\s+pr\s+create|glab\s+mr\s+create)\b/
const COMMIT = /\bgit\s+(-\S+\s+(\S+\s+)?)*commit\b/

const input = readActiveInput()
const root = projectRoot(input.cwd)
const command = input.tool_input.command || ''

if (PUSH_OR_REVIEW.test(command)) {
  const checks = runnableChecks(readConfig(root))
  if (checks.length === 0) {
    if (suiteRequired(root, input.transcript_path)) deny('push-gate', input)
  } else if (!hasCi(root) && codeToPush(root, COMMIT.test(command))) {
    const states = checks.map(([name, check]) => ({ name, state: checkState(root, name, check) }))
    const pending = states.filter(({ state }) => state !== 'green' && state !== 'unknown')
    const unknown = states.filter(({ state }) => state === 'unknown').map(({ name }) => name)
    if (pending.length) deny('push-gate-checks', input, pending.map(({ name, state }) => `${name} ${state}`).join(', '))
    if (unknown.length) inject('push-gate', input, message('context.push-gate-unknown', { checks: unknown.join(', ') }), 'PreToolUse')
  }
}
