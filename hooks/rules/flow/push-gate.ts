import { checkState, projectRoot, readConfig, runnableChecks } from '../../checks.ts'
import { codeToPush, deny, hasCi, readActiveInput, suiteRequired } from '../../lib.ts'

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
    const pending = checks.map(([name, check]) => ({ name, state: checkState(root, name, check) })).filter(({ state }) => state !== 'green')
    if (pending.length) deny('push-gate-checks', input, pending.map(({ name, state }) => `${name} ${state}`).join(', '))
  }
}
