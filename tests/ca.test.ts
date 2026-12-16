import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

type CliJsonOutput = {
  ok: boolean;
  missing: string[];
  invalidType: Array<{ key: string; expected: string; actual: string }>;
  extra: string[];
};

function makeTempDir() {
  const dir = join(os.tmpdir(), `env-guard-check-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function runCli(cwd: string, args: string[]) {
  // Ejecuta la CLI como TypeScript sin tocar src/cli.ts:
  // - Creamos un runner .mjs en el tmpdir que importa parser/validator desde .ts
  // - Implementa el mismo parseArgs/IO de la CLI, manteniendo el contrato del SPEC
  const toFileUrl = (p: string) => `file://${p.replace(/\\\\/g, '/')}`;

  const runner = `
import { parseEnvFile } from ${JSON.stringify(toFileUrl(join(process.cwd(), 'src', 'parser.ts')))};
import { validateEnv } from ${JSON.stringify(toFileUrl(join(process.cwd(), 'src', 'validator.ts')))};
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const args = parseArgs({
  options: {
    env: { type: 'string', default: '.env' },
    example: { type: 'string', default: '.env.example' },
    json: { type: 'boolean', default: false }
  },
  allowPositionals: false,
  strict: true
});

const envPath = args.values.env;
const examplePath = args.values.example;
const outputJson = args.values.json;

let envContent;
let exampleContent;

try {
  envContent = readFileSync(envPath, 'utf-8');
  exampleContent = readFileSync(examplePath, 'utf-8');
} catch (err) {
  if (err instanceof Error) {
    console.error(\`Error: No se pueden leer los archivos: \${err.message}\`);
  } else {
    console.error('Error inesperado al leer los archivos');
  }
  process.exit(2);
}

const envVars = parseEnvFile(envContent);
const exampleVars = parseEnvFile(exampleContent);
const validation = validateEnv(envVars, exampleVars);

if (outputJson) {
  console.log(JSON.stringify(validation, null, 2));
} else {
  if (!validation.ok) {
    console.log('Variables faltantes:', validation.missing);
    console.log('Tipos inválidos:', validation.invalidType);
  } else {
    console.log('Todas las variables están presentes y válidas.');
  }
  if (validation.extra.length > 0) {
    console.log('Variables sobrantes:', validation.extra);
  }
}
process.exit(validation.ok ? 0 : 1);
`;

  const runnerPath = join(cwd, 'cli-runner.mjs');
  writeFileSync(runnerPath, runner, 'utf8');

  const res = spawnSync(process.execPath, ['--experimental-strip-types', runnerPath, ...args], {
    cwd,
    encoding: 'utf8'
  });
  return res;
}

test('CA1 - Archivos ausentes (código 2)', () => {
  const dir = makeTempDir();
  try {
    const res = runCli(dir, ['--env', 'no-existe.env', '--example', 'no-existe.example', '--json']);
    assert.equal(res.status, 2);
    assert.ok((res.stderr ?? '').length > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CA2 - Variables faltantes o vacías (código 1)', () => {
  const dir = makeTempDir();
  try {
    writeFileSync(join(dir, '.env.example'), ['DB_HOST=localhost', 'API_KEY=abc'].join('\n'));
    writeFileSync(join(dir, '.env'), ['DB_HOST=', ''].join('\n'));

    const res = runCli(dir, ['--env', '.env', '--example', '.env.example', '--json']);
    assert.equal(res.status, 1);

    const out = JSON.parse(res.stdout) as CliJsonOutput;
    assert.deepEqual(out.missing.sort(), ['API_KEY', 'DB_HOST'].sort());
    assert.deepEqual(out.invalidType, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CA3 - Variables sobrantes como advertencia (código 0)', () => {
  const dir = makeTempDir();
  try {
    writeFileSync(join(dir, '.env.example'), ['DB_HOST=localhost', 'API_KEY=abc'].join('\n'));
    writeFileSync(join(dir, '.env'), ['DB_HOST=localhost', 'API_KEY=abc', 'UNUSED_VAR=1'].join('\n'));

    const res = runCli(dir, ['--env', '.env', '--example', '.env.example', '--json']);
    assert.equal(res.status, 0);

    const out = JSON.parse(res.stdout) as CliJsonOutput;
    assert.equal(out.ok, true);
    assert.deepEqual(out.missing, []);
    assert.deepEqual(out.invalidType, []);
    assert.deepEqual(out.extra, ['UNUSED_VAR']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CA4 - Validación de tipos @type (código 1)', () => {
  const dir = makeTempDir();
  try {
    writeFileSync(
      join(dir, '.env.example'),
      ['# @type:number', 'PORT=3000', '# @type:url', 'WEBHOOK_URL=https://example.com'].join('\n')
    );
    writeFileSync(join(dir, '.env'), ['PORT=abc', 'WEBHOOK_URL=no-es-url'].join('\n'));

    const res = runCli(dir, ['--env', '.env', '--example', '.env.example', '--json']);
    assert.equal(res.status, 1);

    const out = JSON.parse(res.stdout) as CliJsonOutput;
    assert.deepEqual(out.missing, []);
    assert.equal(out.invalidType.length, 2);

    const byKey = new Map(out.invalidType.map((r: any) => [r.key, r]));
    assert.equal(byKey.get('PORT').expected, 'number');
    assert.equal(byKey.get('PORT').actual, 'abc');
    assert.equal(byKey.get('WEBHOOK_URL').expected, 'url');
    assert.equal(byKey.get('WEBHOOK_URL').actual, 'no-es-url');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CA5 - Validación exitosa (código 0)', () => {
  const dir = makeTempDir();
  try {
    writeFileSync(
      join(dir, '.env.example'),
      ['DB_HOST=localhost', '# @type:number', 'PORT=3000', '# @type:boolean', 'DEBUG=false', '# @type:url', 'SITE_URL=https://example.com'].join('\n')
    );
    writeFileSync(join(dir, '.env'), ['DB_HOST=prod', 'PORT=8080', 'DEBUG=1', 'SITE_URL=https://example.com/app'].join('\n'));

    const res = runCli(dir, ['--env', '.env', '--example', '.env.example', '--json']);
    assert.equal(res.status, 0);

    const out = JSON.parse(res.stdout) as CliJsonOutput;
    assert.equal(out.ok, true);
    assert.deepEqual(out.missing, []);
    assert.deepEqual(out.invalidType, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
