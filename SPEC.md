# SPEC - `env-guard-check`

## 1. Objetivo
Construir una herramienta de línea de comandos (CLI) en TypeScript/Node.js que audite un archivo `.env` frente a una plantilla `.env.example`, verificando presencia de variables, claves sobrantes y tipos declarados mediante anotaciones en comentarios, sin dependencias externas ni acceso a red.

## 2. Alcance y restricciones
- **Entorno:** Node.js (módulos ESM) + TypeScript estricto (`strict: true`).
- **Dependencias:** Cero librerías externas en runtime; solo módulos nativos de Node (`node:fs`, `node:path`, `node:process`, `node:test`, `node:assert`).
- **Permisos:** Lectura exclusiva de los archivos `.env` y `.env.example` indicados por argumento. Sin escrituras en disco ni llamadas en red.
- **Formato `.env` soportado:**
  - Pares `CLAVE=valor` (ignorando espacios alrededor del `=`).
  - Valores entrecomillados con comillas simples (`'...'`) o dobles (`"..."`), eliminando las comillas exteriores.
  - Líneas vacías y comentarios `# ...` ignorados como variables.
  - Anotación de tipo opcional en la línea inmediatamente anterior a una variable con formato `# @type:<tipo>`, donde `<tipo>` puede ser `string` (por defecto), `number`, `boolean` o `url`.

## 3. Requisitos funcionales
- **R1 - Entrada por CLI:** Aceptar `--env <ruta>` (por defecto `.env`), `--example <ruta>` (por defecto `.env.example`) y el flag opcional `--json`.
- **R2 - Variables faltantes o vacías:** Detectar toda clave definida en `.env.example` que no exista en `.env` o cuyo valor tras hacer `.trim()` sea cadena vacia `""`.
- **R3 - Variables sobrantes:** Detectar toda clave presente en `.env` que no está definida en `.env.example`.
- **R4 - Validación de tipos:** Validar el valor de cada variable presente en `.env` según su anotación `@type` en `.env.example`:
  - `string`: cualquier cadena no vacía.
  - `number`: cadena convertible a número finito (`!Number.isNaN(Number(val))` y `val.trim() !== ''`).
  - `boolean`: `'true'`, `'false'`, `'1'`, o `'0'` (insensible a mayúsculas).
  - `url`: cadena válida parseable con `new URL(val)` cuyo protocolo sea `http:` o `https:`.
- **R5 - Salida y códigos de estado:**
  - Con `--json`, imprimir un único objeto JSON con el contrato definido en la sección 4.
  - Sin `--json`, imprimir un resumen legible por secciones (`Faltantes`, `Tipos inválidos`, `Sobrantes` o mensaje de validación correcta).
  - Códigos de salida:
    - `0`: sin errores (`missing` vacío e `invalidType` vacío). aunque existan advertencias en extra.
    - `1`: existe al menos una variable en `missing` o en `invalidType`.
    - `2`: error en ejecución o entrada (archivo `.env` o `.env.example` inexistente/ilegible o flag desconocido).

## 4. Contrato de salida `--json`
```json
{
    "ok": false,
    "missing": ["API_KEY"],
    "invalidType": [
        {
            "key": "PORT",
            "expected": "number",
            "actual": "abc"
        }
    ],
    "extra": ["DEBUG_LOCAL"]
}
```

## 5. Criterios de aceptación
- **CA1 - Archivos ausentes (código `2`):** Si `--env` o `--example` apunta a una ruta que no existe, la CLI escribe un mensaje descriptivo en `stderr` y termina con código de salida `2`.
- **CA2 - Variables faltantes o vacías (código `1`):** Si `.env.example` define `DB_HOST` y `API_KEY`, y `.env` omite `API_KEY` o tiene `DB_HOST=`, ambos nombres aparecen en `missing` y la CLI termina con código `1`.
- **CA3 - Variables sobrantes como advertencia (código `0`):** Si todas las variables requeridas están presentes y válidas, pero `.env` contiene `UNUSED_VAR=1`, extra incluye `"UNUSED_VAR"`, `ok` es `true` y la CLI termina con código `0`.
- **CA4 - Validación de tipos `@type` (código `1`):** Si `.env.example` declara `# @type:number` antes de `PORT=3000` y `# @type:url` antes de `WEBHOOK_URL=https://example.com`, y `.env` contiene `PORT=abc` y `WEBHOOK_URL=no-es-url`, `invalidType` reporta ambas claves con su tipo esperado y valor recibido, y la CLI termina con código `1`.
- **CA5 - Validación existosa (código `0`):** Si todas las variables de `.env.example` existen en `.env`, no están vacías y cumplen sus anotaciones `@type`, `ok` es `true`, `missing` e `invalidType` están vacíos y la CLI termina con código `0`.

## 6. Plan de tareas (implementación incremental)
1. **Tarea 1 - Parser (`src/parser.ts`):** Implementar el parseo de `.env` y `.env.example` con extracción de claves, valores sin comillas y metadatos `@type`.
2. **Tarea 2 - Validador (`src/validator.ts`):** Implementar la comparación entre plantilla y entorno para generar `{ok, missing, invalidType, extra}`.
3. **Tarea 3 - CLI (`src/cli.ts`):** Parsear argumentos (`--env`, `--example`, `--json`), gestionar errores de lectura y emitir salida humana/JSON con códigos `0`, `1` y `2`.
4. **Tarea 4 - Pruebas (`test/*.test.ts`):** Cubrir explícitamente `CA1` a `CA5` mediante tests automatizados ejecutables con `npm test`.