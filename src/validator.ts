// src/validator.ts
import type { ParseEnvVar, EnvType } from './parser.js';

export interface InvalidTypeReport {
  key: string;
  expected: EnvType;
  actual: string;
}

export interface ValidationResult {
  ok: boolean;
  missing: string[];
  invalidType: InvalidTypeReport[];
  extra: string[];
}

/**
 * Valida las variables de entorno contra la plantilla ejemplo.
 * @param env Array parseado del .env actual
 * @param example Array parseado del .env.example
 * @returns ValidationResult según el SPEC.md
 */
export function validateEnv(
  env: ParseEnvVar[],
  example: ParseEnvVar[]
): ValidationResult {
  // Diccionarios para acceso rápido
  const envMap = new Map(env.map(v => [v.key, v.value]));
  const envRawMap = new Map(env.map(v => [v.key, v]));
  const exampleMap = new Map(example.map(v => [v.key, v]));

  // Variables faltantes: definidas en example pero ausentes o vacías en env
  const missing: string[] = [];
  for (const v of example) {
    const raw = envMap.get(v.key);
    if (raw === undefined || raw.trim() === '') {
      missing.push(v.key);
    }
  }

  // Variables extra: presentes en env pero no en example
  const extra: string[] = [];
  for (const v of env) {
    if (!exampleMap.has(v.key)) {
      extra.push(v.key);
    }
  }

  // Variables con tipo inválido
  const invalidType: InvalidTypeReport[] = [];
  for (const v of example) {
    const envVar = envRawMap.get(v.key);
    if (!envVar) continue; // solo valida si existe (falta ya está en 'missing')
    if (envVar.value.trim() === '') continue; // vacío ya está en 'missing'
    if (!isTypeValid(envVar.value, v.type)) {
      invalidType.push({
        key: v.key,
        expected: v.type,
        actual: envVar.value
      });
    }
  }

  // ok: true si no faltan variables ni hay tipos inválidos
  const ok = missing.length === 0 && invalidType.length === 0;

  return { ok, missing, invalidType, extra };
}

// Función de validación por tipo (de acuerdo a SPEC.md)
function isTypeValid(val: string, type: EnvType): boolean {
  switch (type) {
    case 'string':
      return val.trim() !== '';
    case 'number':
      return val.trim() !== '' && !Number.isNaN(Number(val)) && Number.isFinite(Number(val));
    case 'boolean': {
      const v = val.trim().toLowerCase();
      return v === 'true' || v === 'false' || v === '1' || v === '0';
    }
    case 'url':
      try {
        const url = new URL(val);
        return url.protocol === 'http:' || url.protocol === 'https:';
      } catch {
        return false;
      }
    default:
      return false;
  }
}
