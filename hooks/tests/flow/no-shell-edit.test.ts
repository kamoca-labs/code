import assert from 'node:assert'
import { test } from 'node:test'
import { sandbox } from '../helpers.ts'

const bash = (command: string, options = {}) => sandbox(options).pre('no-shell-edit', 'Bash', { command })

function assertDenied(commands: string[]) {
  for (const command of commands) {
    const result = bash(command)
    assert.strictEqual(result.status, 2, command)
    assert.match(result.stderr, /\[code:no-shell-edit\]/, command)
  }
}

function assertAllowed(commands: string[]) {
  for (const command of commands) {
    const result = bash(command)
    assert.strictEqual(result.status, 0, `${command}\n${result.stderr}`)
  }
}

test('denies an in-place editor', () => {
  assertDenied([
    "sed -i 's/a/b/' app/X.php",
    "sed -i.bak 's/a/b/' app/X.php",
    "sed -ni '1,5p' app/X.php",
    "sed --in-place 's/a/b/' app/X.php",
    "perl -i -pe 's/a/b/' app/X.php",
    "perl -pi -e 's/a/b/' app/X.php",
    "perl -i.bak -ne 'print' app/X.php",
    "awk -i inplace '{ print }' app/X.php",
    "ruby -i -pe '$_.upcase!' app/X.php",
    "ruby -pi -e 'sub(/a/, \"b\")' app/X.php",
    'ed -s app/X.php',
    'ex -s app/X.php',
  ])
})

test('denies tee, truncate, dd and install that write a file', () => {
  assertDenied([
    'ls | tee saida.txt',
    'ls | tee -a saida.txt',
    'echo x | sudo tee /etc/hosts',
    'truncate -s 0 storage/logs/laravel.log',
    'dd if=a.bin of=b.bin',
    'install -m 644 a.conf /etc/a.conf',
  ])
})

test('denies a redirect to a file', () => {
  assertDenied([
    'echo texto >> README.md',
    'echo texto > README.md',
    "printf '%s\\n' texto > README.md",
    'cat a.txt >| b.txt',
    'composer test 2> erros.log',
    'composer test &> saida.log',
    'cd app && echo x > f',
    "cat > docs/a.md <<'EOF'\n# titulo\ntexto\nEOF",
    'cat > docs/a.md <<EOF\n# titulo\nEOF',
    "cat <<'EOF' > docs/a.md\ntexto\nEOF",
    'docker compose exec -T backend vendor/bin/pest > relatorio.txt',
  ])
})

test('denies a script that writes a file', () => {
  assertDenied([
    "python3 - <<'EOF'\nimport pathlib\npathlib.Path('f').write_text('x')\nEOF",
    'python3 -c "open(\'f\', \'w\').write(\'x\')"',
    'python3 -c "open(\'f\', \'a\')"',
    'python3 -c "open(\'f\', \'x\')"',
    'python3 -c "open(\'f\', \'r+\')"',
    'python3 -c "open(\'f\', mode=\'w\')"',
    'python3 -c "import pathlib; pathlib.Path(\'f\').write_bytes(b\'x\')"',
    'python3 -c "import pathlib; pathlib.Path(\'f\').open(\'w\')"',
    'python3 -c "import pathlib; pathlib.Path(\'f\').touch()"',
    'python3 -c "import shutil; shutil.copy(\'a\', \'b\')"',
    'python3 -c "import shutil; shutil.move(\'a\', \'b\')"',
    'python3 -c "import os; os.rename(\'a\', \'b\')"',
    'python3 -c "import os; os.replace(\'a\', \'b\')"',
    'python -c "import os; os.replace(\'a\', \'b\')"',
    `node -e "require('fs').writeFileSync('f','x')"`,
    `node -e "require('fs').appendFileSync('f','x')"`,
    `node -e "require('fs').writeFile('f','x',()=>{})"`,
    "node - <<'EOF'\nrequire('fs').writeFileSync('f', 'x')\nEOF",
    `ruby -e "File.write('f', 'x')"`,
    `perl -e 'open(my $fh, ">", "f"); print $fh "x"'`,
    `echo "import pathlib; pathlib.Path('f').write_text('x')" | python3 -`,
    "cat <<'EOF' | python3 -\nimport pathlib\npathlib.Path('f').write_text('x')\nEOF",
  ])
})

test('denies the editor inside a wrapper command', () => {
  assertDenied([
    "docker compose exec -T backend sed -i 's/a/b/' app/X.php",
    "grep -rl foo app | xargs sed -i 's/foo/bar/'",
    "find . -name '*.php' -exec sed -i 's/a/b/' {} +",
    "sudo sed -i 's/a/b/' /etc/hosts",
    'docker compose exec -T backend python3 -c "open(\'f\', \'w\')"',
  ])
})

test('allows a redirect to /dev/null and to a descriptor', () => {
  assertAllowed([
    'grep -rn foo app 2>&1 | head',
    'docker compose exec -T backend vendor/bin/pest > /dev/null',
    'composer test 1>/dev/null',
    'composer test 1>/dev/null 2>&1',
    'composer test &>/dev/null',
    'composer test >/dev/null 2>&1',
    'echo erro >&2',
    'echo erro 1>&2',
    'composer test 2> /dev/null',
    'echo x > /dev/stderr',
    'echo "a > b"',
    "git log --format='%h > %s'",
    'ls # > comentario',
  ])
})

test('allows a heredoc or stdin that only feeds a command', () => {
  assertAllowed([
    "git commit -F - <<'EOF'\nfeat: adiciona a regra\n\nUsa a > b no texto.\nEOF",
    "gh pr create --title 'feat: x' --body-file - <<'EOF'\n## Resumo\ntexto > x\nEOF",
    'glab mr create --title "feat: x" --description "$(cat <<\'EOF\'\n## Resumo\ntexto com "aspas" e > sinal\nEOF\n)"',
    'git commit -m "$(cat <<\'EOF\'\nfeat: x\nEOF\n)"',
    "cat <<'EOF'\ntexto > x\nEOF",
    'git commit -m "a > b"',
  ])
})

test('allows a script that only reads and processes', () => {
  assertAllowed([
    `python3 -c "import yaml; yaml.safe_load(open('f.yml'))"`,
    `python3 -c "import json; print(json.load(open('f.json')))"`,
    `python3 -c "print(open('f').read())"`,
    `python3 -c "open('f', 'r').read()"`,
    `python3 -c "open('f', 'rb').read()"`,
    `python3 -c "import sys; sys.stdout.write('x')"`,
    `python3 -c "import sys; sys.stderr.write('x')"`,
    "python3 - <<'EOF'\nimport json\nprint(json.load(open('f.json')))\nEOF",
    `curl -s https://example.com/a.json | python3 -c "import sys, json; print(json.load(sys.stdin))"`,
    `node -e "console.log(require('fs').readFileSync('f', 'utf8'))"`,
    `node -e "process.stdout.write('x')"`,
    'python3 script.py',
    'node script.js',
  ])
})

test('allows commands that write as the normal effect of the tool', () => {
  assertAllowed([
    'composer lint:fix',
    'vendor/bin/pint',
    'vendor/bin/rector process',
    'php artisan make:model Item',
    'git add -A',
    'git mv a b',
    'git rm a',
    'mv a b',
    'cp a b',
    'rm -rf cache',
    'mkdir -p storage/cache',
    'vendor/bin/pest --coverage',
    'install -d storage/cache',
    'npm install',
    'docker compose exec -T backend composer install',
    "sed 's/a/b/' app/X.php",
    "sed -n '1,5p' app/X.php",
    "perl -pe 's/a/b/' app/X.php",
    "awk '{ print $1 }' app/X.php",
    'ls | tee',
    'ls | tee /dev/null',
    'dd if=a.bin of=/dev/null',
  ])
})

test('allows a scratch file in a temporary folder, by its path or by a variable of the same command', () => {
  assertAllowed([
    'npm run build > /tmp/build.log 2>&1',
    'ls | tee /private/tmp/claude-501/list.txt',
    'S=/tmp/scratch; mkdir -p $S && echo x > $S/a.json',
    'S="/tmp/scratch"\nL=${S}/logs\necho x >> "$L/a.log"',
    'echo x > "$TMPDIR/a.txt"',
    'D=$(mktemp -d) && echo x > "$D/a.txt"',
  ])
})

test('allows a scratch file with the name of a loop that lists plain names', () => {
  assertAllowed([
    'for n in lint coverage; do node check.ts run $n > /tmp/out-$n.txt 2>&1; done',
    'for n in a b\ndo echo $n > "/tmp/logs/${n}.txt"\ndone',
  ])
  assertDenied([
    'for n in ../src/a b; do echo x > /tmp/$n; done',
    'for n in a ..; do echo x > /tmp/$n/src; done',
    'for n in *.ts; do echo x > /tmp/$n; done',
    'for n in $(ls); do echo x > /tmp/$n; done',
    'for n in a b; do n=../src; echo x > /tmp/$n/c; done',
    'for n in a b; do read n; echo x > /tmp/$n; done',
    'for n in a b; do echo x > src/$n.ts; done',
    'for n in a b; do echo $n; done; for n in ../src; do echo x > /tmp/$n; done',
  ])
})

test('a file of the project stays denied, even when the project is in a temporary folder', () => {
  const box = sandbox()
  for (const target of [`${box.projectDir}/src/a.ts`, '/tmp/../etc/hosts', '/tmp/$NAME', '/etc/hosts']) {
    assert.strictEqual(box.pre('no-shell-edit', 'Bash', { command: `echo x > ${target}` }).status, 2, target)
  }
  assertDenied(['S=/tmp/a; S=src; echo x > $S/a.ts'])
})

test('allows a relative target after a cd to a scratch folder', () => {
  assertAllowed([
    'cd /tmp && echo x > a.ts',
    'cd /tmp/x; echo x > a.ts',
    'cd /tmp/x\necho x >> logs/a.log',
    'cd "/private/tmp/x" && ls | tee out.txt',
    'cd /tmp/x && echo x > ../a.ts',
    'S=/tmp/x; mkdir -p $S && cd $S\necho x > a.ts',
    "cd /tmp/x && cat > a.py <<'EOF'\nprint(1)\nEOF\necho y > b",
    'ls && cd /tmp/x && echo x > a',
    'S=/tmp/x && cd $S; echo a > f',
  ])
})

test('denies a relative target when the folder is not surely a scratch folder', () => {
  assertDenied([
    'cd /tmp/x && echo a > ../../etc/f',
    'cd /tmp/x && echo a > ~/f',
    'cd /tmp/x && echo a > {b,../../etc/f}',
    'cd /tmp/x && echo a > `echo /etc/f`',
    'cd /etc && echo a > f',
    'cd /tmp/x && cd /etc && echo a > f',
    'cd /tmp/x && cd src && echo a > f',
    'cd /tmp/x && cd "$UNKNOWN" && echo a > f',
    'cd /tmp/x && cd && echo a > f',
    'cd /tmp/x; pushd /etc; echo a > f',
    'cd /tmp/x; eval "cd /etc"; echo a > f',
    'cd /tmp/x; command cd /etc; echo a > f',
    'cd /tmp/x || echo a > f',
    'cd /tmp/x && false || echo a > f',
    'false || cd /tmp/x && echo a > f',
    '(cd /tmp/x); echo a > f',
    '(cd /tmp/x && ls); echo a > f',
    'ls $(true; cd /tmp/x; true); echo a > f',
    'cd /tmp/x | cat; echo a > f',
    'ls | cd /tmp/x; echo a > f',
    'ls |\ncd /tmp/x\necho a > f',
    'cd /tmp/x & echo a > f',
    'cd /tmp/x && sleep 1 & echo a > f',
    'false && cd /tmp/x; echo a > f',
    'if false; then\ncd /tmp/x\nfi\necho a > f',
    'false && {\ncd /tmp/x\n}\necho a > f',
    'cd /tmp/x && docker compose exec -T app tee f',
    'CI=1 npm test && cd /tmp/x; echo a > f',
    'CI=1 npm test && cd /tmp/x\necho a > f',
    'cd /tmp/x && \\cd /etc && echo a > f',
    'cd /tmp/x; chdir /etc; echo a > f',
  ])
})

test('allows an in-place editor when every file is scratch', () => {
  assertAllowed([
    "sed -i 's/a/b/' /tmp/a.ts",
    "sed -i '' 's/a/b/' /tmp/a.ts /private/tmp/b.ts",
    "sed -i.bak -e 's/a/b/' -e 's/c/d/' /tmp/a.ts",
    "sed --in-place 's/a/b/' /tmp/a.ts 2>/dev/null",
    "cd /tmp/x && sed -i 's/a/b/' a.ts",
    "perl -pi -e 's/a/b/' /tmp/a.ts",
    "cd /tmp/x && perl -i.bak -pe 's/a/b/' a.ts",
  ])
})

test('denies an in-place editor when a file is not surely scratch', () => {
  assertDenied([
    "sed -i 's/a/b/' /tmp/a.ts /etc/hosts",
    "sed -i src/a.ts -e 's/a/b/' /tmp/a.ts",
    "sed -i 's/a/b/'",
    "sed -i 's/a/b/' /tmp/*.ts",
    "sed -i 's/a/b/' /tmp/$NAME",
    "sed -i 's/a/b/' a.ts",
    "sed -i --follow-symlinks 's/a/b/' /tmp/a.ts",
    "cd /tmp/x && sed -i 's/a/b/' ~/a.ts",
    "ls | xargs sed -i 's/a/b/' /tmp/a.ts",
    "docker compose exec -T app sed -i 's/a/b/' /tmp/a.ts",
    'perl -pi script.pl /tmp/a.ts',
    "perl -pi -e 's/a/b/' /tmp/a.ts src/a.ts",
    `perl -pi -e 'open(F, ">", "f")' /tmp/a.ts`,
  ])
})

test('takes the default of TMPDIR as the temporary folder', () => {
  assertAllowed([
    'echo a > ${TMPDIR:-/tmp}/out.txt',
    'S="${TMPDIR:-/tmp}/x"; echo a > $S/out.txt',
    'cd "${TMPDIR:-/tmp}" && echo a > out.txt',
  ])
  assertDenied([
    'TMPDIR=src; echo a > ${TMPDIR:-/tmp}/out.txt',
    'echo a > ${OUT:-/tmp}/out.txt',
  ])
})

test('after a cd to scratch, a file of a project in a temporary folder stays denied', () => {
  const box = sandbox()
  const commands = [
    `cd ${box.projectDir} && echo x > a.ts`,
    `cd /tmp && echo x > ${box.projectDir}/a.ts`,
    `sed -i 's/a/b/' ${box.projectDir}/a.ts`,
  ]
  for (const command of commands) assert.strictEqual(box.pre('no-shell-edit', 'Bash', { command }).status, 2, command)
})

test('allows a command that it cannot interpret', () => {
  assertAllowed(['echo "texto sem fim > f', "echo 'texto sem fim > f", 'echo "$(cat > f"', ''])
})

test('acts in every session, with or without the setup of the project', () => {
  assert.strictEqual(bash('echo x > f', { setup: false }).status, 2)
  assert.strictEqual(bash('echo x > /dev/null', { setup: false }).status, 0)
})

test('the message says what to use instead', () => {
  const { stderr } = bash('echo x > f')
  assert.match(stderr, /\bWrite\b/)
  assert.match(stderr, /\bEdit\b/)
})
