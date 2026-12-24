# Lint, dependencies and advisories by stack

Read this when you configure the linter and the check of the dependencies.

## Lint rules

| Stack | Tool | Rules |
|---|---|---|
| JS/TS | ESLint (flat config, `eslint.config.js`) | `max-lines-per-function`, `max-lines`, `max-params`, `max-depth`, `complexity` |
| PHP | PHPMD (`phpmd.xml`) + Pint for style | `ExcessiveMethodLength`, `ExcessiveClassLength`, `ExcessiveParameterList`, `CyclomaticComplexity`, `NPathComplexity` |
| Python | Ruff (`pyproject.toml`) | `max-args`, `max-statements`, `max-branches`, `max-nested-blocks`, `mccabe.max-complexity` (select `PLR`, `C90`) |
| Go | golangci-lint (`.golangci.yml`) | `funlen`, `gocyclo`, `nestif`, `lll` |
| Rust | `cargo fmt` + Clippy (`clippy.toml`, `[lints.clippy]`) | `too-many-lines-threshold`, `too-many-arguments-threshold`, `excessive-nesting-threshold`, `cognitive-complexity-threshold`, group `pedantic` |

Playwright E2E in a JS/TS project: add `eslint-plugin-playwright` (`flat/recommended`) for the files of `e2e/**` and `@typescript-eslint/no-floating-promises`. Read the rules of the installed version in `playwright.configs['flat/recommended']`, because the set changes between versions. The size limits do not apply to `e2e/**` specs (a `describe` is long by nature).

## Unused packages and licenses

They depend only on the files, so they are part of `lint`, after the linter.

| Stack | Unused package | License outside the list |
|---|---|---|
| JS/TS | `knip --dependencies` | `license-checker-rseidelsohn --production --excludePrivatePackages --onlyAllow "MIT;ISC"` |
| PHP | `composer-dependency-analyser` (package `shipmonk/composer-dependency-analyser`) | `license-checker check --no-dev` (package `madewithlove/license-checker`, list in `.license-checker.yml`) |
| Python | `deptry .` | `pip-licenses --ignore-packages <the project> --allow-only "MIT;MIT License"`, in the environment of the project |
| Go | `go mod tidy -diff` | `go-licenses check ./... --ignore <module of the project> --allowed_licenses=MIT,Apache-2.0` |
| Rust | `cargo machete` | `cargo deny check licenses bans sources` (list in `deny.toml`) |

- The list of licenses is a decision of the user. Show in the plan the licenses that the project has today, and propose the permissive ones. Write each name as the tool prints it: `MIT` and `MIT License` are two names.
- A package that the tool cannot see in use (a plugin, a macro, a dynamic import) goes to the ignore list of the tool, with the reason in the report. Never turn off the rule.

## Known vulnerabilities

The check `advisories`. One command per check, and the `verdict` of its tool:

```json
{
  "npm": { "run": "npm audit", "verdict": "^(found 0|\\d+) .*vulnerabilit" },
  "pnpm": { "run": "pnpm audit", "verdict": "^(No known|\\d+) vulnerabilit(y|ies) found" },
  "Composer": { "run": "composer audit --locked", "verdict": "^(No|Found \\d+) security vulnerability advisor" },
  "Python": { "run": "pip-audit -r requirements.txt", "verdict": "^(No|Found \\d+) known vulnerabilit" },
  "Go": { "run": "govulncheck ./...", "verdict": "^(No vulnerabilities found|Your code is affected by)" },
  "Rust": { "run": "cargo deny check advisories", "verdict": "^advisories (ok|FAILED)" }
}
```

- Another tool or another version: run it once with the network and once without (`HTTPS_PROXY=http://127.0.0.1:9`). The `verdict` must match the first output and not the second.
- Never use a flag that turns a network error into a pass, such as `--ignore-registry-errors` or `--ignore-unreachable`.
- An advisory without a fix goes to the ignore list of the tool, by its id and with the reason. The user decides it.

## Rust

`lint` is one command, with every warning as an error:

```bash
cargo fmt --check && cargo clippy --all-targets --all-features -- -D warnings && cargo machete && cargo deny check licenses bans sources
```

A threshold of `clippy.toml` does nothing while its lint is off: `too_many_lines` is in `pedantic`, and `cognitive_complexity` is in no group that is on. In `Cargo.toml` (in a workspace, `[workspace.lints.clippy]`, and `lints.workspace = true` in each crate):

```toml
[lints.clippy]
pedantic = { level = "warn", priority = -1 }
cognitive_complexity = "warn"
```

- Exceptions to `pedantic` are few, one line each in the same table, and each one has its reason in the plan. Without the lower `priority` of the group, an exception has no effect.
- `deny.toml` refuses every license that `[licenses] allow` does not list. For a crate that is not published: `publish = false` in `Cargo.toml` and `private = { ignore = true }` in `[licenses]`.
- `cargo-deny` and `cargo-machete` are binaries, not dependencies: install them with `cargo install --locked` in the image or on the machine. If the newest version does not compile with the toolchain of the project, use the version before it.

## Mutation testing

Never a check, and never in the plan of the setup: it runs the tests once per change that it makes in the code. Offer it only on demand, for one file with business rules whose tests are in doubt. In Rust: `cargo mutants -f src/<rule>.rs`.
