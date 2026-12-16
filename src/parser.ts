// src/parser.ts

// Tipos exportados
export type EnvType = 'string' | 'number' | 'boolean' | 'url';

export interface ParseEnvVar {
  key: string;
  value: string;
  type: EnvType;
}

/**
 * Parsea el contenido de un archivo .env o .env.example
 * - Ignora líneas vacías y comentarios
 * - Extrae pares clave=valor
 * - Elimina comillas exteriores en el valor
 * - Detecta anotaciones @type
 * @param src Contenido del archivo .env
 * @returns Array de variables parseadas con su tipo
 */
export function parseEnvFile(src: string): ParseEnvVar[] {
  const lines = src.split(/\r?\n/);
  const result: ParseEnvVar[] = [];
  let pendingType: EnvType | undefined;

  for (const line of lines) {
    const rawLine = line.trim();
    if (!rawLine || rawLine.startsWith('#')) {
      // Anotación de tipo: # @type:<tipo>
      const typeMatch = /^#\s*@type\s*:\s*(string|number|boolean|url)\s*$/i.exec(rawLine);
      if (typeMatch?.[1]) {
        pendingType = typeMatch[1].toLowerCase() as EnvType;
      }
      continue;
    }
    // Par CLAVE=valor
    const eqIdx = rawLine.indexOf('=');
    if (eqIdx === -1) continue; // línea inválida

    const key = rawLine.slice(0, eqIdx).trim();
    let value = rawLine.slice(eqIdx + 1).trim();

    // Eliminar comillas exteriores (si existen)
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    const type = pendingType ?? 'string';
    pendingType = undefined; // reset para la próxima oración
    if (key) {
      result.push({ key, value, type });
    }
  }
  return result;
}
