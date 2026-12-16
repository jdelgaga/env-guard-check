// src/cli.ts

import { parseEnvFile } from './parser.js';
import { validateEnv } from './validator.js';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

function main() {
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

  let envContent: string;
  let exampleContent: string;

  try {
    envContent = readFileSync(envPath, 'utf-8');
    exampleContent = readFileSync(examplePath, 'utf-8');
  } catch (err) {
    if (err instanceof Error) {
      console.error(`Error: No se pueden leer los archivos: ${err.message}`);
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
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main();
}
