import { projectRoot, readConfig, runnableChecks } from '../../checks.ts'
import { deny, expandVariablesWithOneValue, launchedCommands, readActiveInput, shellCommands, suiteRequired, testFileCount, testRunsArguments, unfiltered } from '../../lib.ts'

const SMALL_SUITE = 10
const TEST_RUNNER_AGENT = 'code:test:runner'
const CHECK_RUN = /\bcheck\.ts['"]?\s+run\b/
const SUITE_NAME = /cover|test|suite|unit|e2e/i
const CONTAINER_PREFIX = /^(docker|podman)[\s-]compose\s+(exec|run)\s+(-\S+\s+)*\S+\s+/
const PACKAGE_SCRIPT = /\b(npm|pnpm|yarn|bun)\s+run\s+/
const E2E_RUN = /\bplaywright\s+test\b(.*)/
const E2E_FILTER = /(^|\s)(-g|--grep|--list|--last-failed|--only-changed)(\s|=|$)/

const input = readActiveInput()
const root = projectRoot(input.cwd)
const command = expandVariablesWithOneValue(input.tool_input.command || '')
const checks = runnableChecks(readConfig(root))
const launched = launchedCommands(command)

function smallSuite(): boolean {
  const tests = testFileCount(root)
  return tests > 0 && tests <= SMALL_SUITE
}

const script = (segment: string) => segment.replace(CONTAINER_PREFIX, '').replace(PACKAGE_SCRIPT, '$1 ').replace(/\s+/g, ' ').trim()
const suiteScripts = checks.filter(([name]) => SUITE_NAME.test(name)).flatMap(([, check]) => launchedCommands(check.run).slice(-1).map(script))

function runsSuiteCheck(segment: string): boolean {
  const run = script(segment)
  return suiteScripts.some((suite) => (run === suite || run.startsWith(`${suite} `)) && !/^\s*\w/.test(run.slice(suite.length)) && unfiltered(run.slice(suite.length)))
}

function runsWholeE2e(segment: string): boolean {
  const args = E2E_RUN.exec(segment)?.[1]
  return args !== undefined && !E2E_FILTER.test(args) && unfiltered(args)
}

const fullSuite = (testRunsArguments(command).some(unfiltered) || launched.some(runsSuiteCheck)) && !smallSuite()
const fullCheck = shellCommands(command).some((segment) => CHECK_RUN.test(segment))

if (input.agent_id && (fullSuite || launched.some(runsWholeE2e) || (fullCheck && input.agent_type !== TEST_RUNNER_AGENT))) deny('full-suite-subagent', input)
if (fullSuite && checks.length > 0) deny('full-suite-runner', input)
if (fullSuite && !suiteRequired(root, input.transcript_path)) deny('filtered-tests', input)
