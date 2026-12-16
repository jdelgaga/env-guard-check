# env-guard

CLI sin dependencias externas en tiempo de ejecución para auditar archivos `.env` frente a una plantilla `.env.example`, validando variables faltantes, sobrantes y tipos anotados mediante comentarios (`# @type:number`, `# @type:boolean`, `# @type:url`).

## Requisitos

- Node.js >= 22

## Instalación y compilación

```bash
npm install
npm run build
```

## Uso

```bash
# Validar .env frente a .env.example (rutas por defecto)
node dist/cli.js

# Especificar rutas y salida estructurada en JSON
node dist/cli.js --env .env --example .env.example --json
```

### Flags disponibles

| Flag | Descripción | Valor por defecto |
| :--- | :--- | :--- |
| `--env <ruta>` | Ruta al archivo `.env` a auditar | `.env` |
| `--example <ruta>` | Ruta a la plantilla `.env.example` | `.env.example` |
| `--json` | Emite el resultado en formato JSON puro por `stdout` | `false` |

### Formato de `.env.example` y anotaciones `@type`

Las anotaciones de tipo se declaran en la línea inmediatamente anterior a cada variable:

```env
API_KEY=changeme

# @type:number
PORT=3000

# @type:boolean
DEBUG=false

# @type:url
WEBHOOK_URL=https://example.com/hook
```

### Ejemplo de salida (`--json`)

```json
{
  "ok": false,
  "missing": ["API_KEY"],
  "extra": ["UNUSED_VAR"],
  "invalidType": [
    {
      "key": "PORT",
      "expected": "number",
      "received": "abc"
    }
  ]
}
```

### Códigos de salida

- `0`: Validación correcta (sin variables faltantes ni errores de tipo; puede incluir advertencias por variables sobrantes).
- `1`: Error de validación (variables obligatorias ausentes/vacías o valores que no cumplen su anotación `@type`).
- `2`: Error de uso o ejecución (flags desconocidos, argumentos posicionales no permitidos o archivos inaccesibles).

## Estructura del proyecto

```text
├── SPEC.md             # Especificación funcional, requisitos y criterios CA1–CA5
├── src/
│   ├── parser.ts       # Parseo puro de archivos .env y metadatos @type
│   ├── validator.ts    # Lógica pura de comparación y validación de tipos
│   └── cli.ts          # Punto de entrada CLI, lectura de disco y códigos de salida
├── tests/              # Pruebas automatizadas con node:test (CA1–CA5)
├── package.json
├── tsconfig.json
└── tsconfig.test.json
```

## Criterios de aceptación (CA)

CA1–CA5 están definidos en [SPEC.md](SPEC.md). A continuación se listan con su verificación manual (carpeta `.tmp-val`) y evidencias.

| Criterio | Estado | Evidencia |
| :--- | :--- | :--- |
| **CA1** · Archivo ausente o flag inválido | ✅ Cumplido | `node dist/cli.js --env no-existe.env` → error descriptivo por `stderr` y `exit code 2`. |
| **CA2** · Variable faltante o vacía | ✅ Cumplido | `API_KEY=` devuelve `"ok": false`, `"missing": ["API_KEY"]` y `exit code 1`. |
| **CA3** · Variable sobrante como advertencia | ✅ Cumplido | `UNUSED_VAR=1` devuelve `"ok": true`, `"extra": ["UNUSED_VAR"]` y `exit code 0`. |
| **CA4** · Validación de tipos `@type` | ✅ Cumplido | `PORT=abc` y `WEBHOOK_URL=no-es-url` devuelven `"ok": false` en `"invalidType"` y `exit code 1`. |
| **CA5** · Validación exitosa | ✅ Cumplido | Variables completas y tipadas devuelven resumen OK sin errores y `exit code 0`. |

Suite automatizada ejecutada mediante `npm test` (`node --test`) con cobertura verificada para `CA1`–`CA5`.

## Log de commits (git)

```text
c92c494 fix(cli): reemplazar require.main por detección de entrypoint ESM
56b761b test: se añaden ejemplos para la validación de la funcionalidad
01bc264 test: cubrir criterios de aceptacion de CA1 a CA5
a682038 feat(cli): añadir interfaz de linea de comandos y códigos de salida
6356091 feat(validator): implementar validación de faltantes, sobrantes y tipos
67beaee feat(parser): implementar parseo de archivos .env metadatos @type
fb97ce1 docs: añadir especificación funcional y criterios de aceptación en SPEC.md
1bf4912 chore: inicializar repositorio y entorno base de pruebas
```

## Evidencias

Archivos disponibles en `evidences/`:

- Evidencia de ejecución con archivos de prueba (`evidences/functional-evidence.png`)
  ![Evidencia de ejecución con archivos de prueba](./evidences/functional-evidence.png)
- Evidencia de ejecución de tests(`evidences/tests-evidence.png`)
  ![Evidencia de ejecución de tests](./evidences/tests-evidence.png)

## Lecciones aprendidas

- **Definir la especificación para establecer las reglas:** Para evitar repetir en los prompts reglas de negocio ya definidas está el archivo `SPEC.md` que mantuvo limpio el contexto del agente y acotó cada iteración exclusivamente al archivo y tarea que fui asignandole.
- **Revisión y validación manual más allá de los tests generados:** Aunque la batería de pruebas automatizadas generada por el agente pasaba en verde, ejecutar manualmente (`node dist/cli.js`) reveló fallos en tiempo de ejecución provocados porque el agente usó variables que no existen en ESM. Por lo que sigue siendo muy importante la revisión manual.
- **Configuración del entorno TypeScript antes de generar código:** Separar `tsconfig.json` (compilación de `src/` hacia `dist/`) y `tsconfig.test.json` mediante *Project References* evitó conflictos entre `rootDir`, el tipado de `node:*` en `tests/` y la resolución de extensiones `.js` en ESM.
