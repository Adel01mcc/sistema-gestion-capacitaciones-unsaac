# Cómo documentar PostgreSQL, Supabase y la integración continua

Fecha: **17/12/2026, America/Lima**. Tarea técnica AD76 y soporte HU01/02/16,
HU05/15/17/19/20/21/28. La conexión cloud y el administrador real todavía
requieren el proyecto y los datos que proporcionará el equipo.

## Qué se está integrando

El frontend React mantiene sus formularios, login y consumo de `/api`.
Express conserva cookies HttpOnly, CSRF, autorización y servicios. Los
repositorios ejecutan SQL parametrizado en PostgreSQL mediante `pg`.
Supabase será el proveedor de esa base; la CI usa PostgreSQL efímero local al
runner, sin necesitar la cuenta compartida ni sus secretos.

No confundir tres comprobaciones: una prueba de servicio aislado demuestra una
regla concreta; una integración API/servicios/SQL demuestra comunicación entre
capas; una ejecución aprobada de GitHub Actions demuestra que el commit de su
run supera los controles configurados. Se registran por separado.

## Archivos que deben mantenerse

| Documento o archivo | Qué registrar | Evidencia concreta |
|---|---|---|
| DECISIONES_TECNICAS.md | Fecha, cambio a PostgreSQL/Supabase, alternativas y límites | Decisión del usuario del17/12; no acta inventada |
| IMPLEMENTATION_CONTRACT.md y API.md | Conexión de servidor y JSON/roles del frontend | Rutas ejecutables y pruebas API |
| SUPABASE_POSTGRESQL.md | Configuración privada, migraciones, alta inicial y responsabilidades | Comandos reales y estado cloud pendiente/validado |
| server/migrations/postgresql/ | Tablas, constraints, índices, RLS y triggers versionados | SQL real con checksum; cambios nuevos en otra versión |
| ARQUITECTURA.md y diagramas | React→Express→repositorios→PostgreSQL privado | Referencias a fuentes actuales |
| PRUEBAS.md | Comando, fecha, motor, aprobadas/fallidas/omitidas y exit code | Salida íntegra bajo evidencias/postgresql |
| TRAZABILIDAD.md | HU→criterio→código→API→prueba→resultado | Nombres reales de casos y sus archivos |
| .github/workflows/ci.yml | Servicio PG, instalación, tests, build y navegador | URL/run ID/commit SHA al ejecutar en GitHub |
| docs/latex/ y bitacora.tex | Explicación técnica, fragmentos reales y límites | Sin afirmar PDF o revisión humana inexistentes |

## Flujo de integración del equipo

1. Trabajar en la rama individual conservando avances; revisar `git status` y
   `git diff`. Relacionar cada cambio con HU o tarea técnica.
2. Registrar la decisión y el contrato antes de introducir campos o permisos
   que afecten a otro integrante. La empresa/equipo confirma datos y supuestos.
3. Escribir o adaptar pruebas significativas para entradas válidas, inválidas,
   fronteras, permisos y rollback. Una migración del motor cambia el dialecto,
   pero conserva la intención de las comprobaciones anteriores.
4. Ejecutar los controles locales con PostgreSQL de pruebas. Capturar comando,
   fecha y código de salida. Conservar fallos reales y su corrección.
5. Preparar el PR a main con descripción del comportamiento, migraciones,
   controles, dependencias y enlaces a evidencias. Publicar únicamente con la
   autorización Git correspondiente.
6. GitHub Actions ejecutará el workflow sobre el commit publicado. Guardar el
   enlace exacto del run, SHA y resultado real; si falla, corregir y enlazar
   ambos runs. No editar logs ni eliminar aserciones para conseguir verde.
7. Otro integrante realiza revisión humana y registra sus observaciones.
   Integrar cuando esté autorizado y comprobar el resultado en main.

## Qué ejecuta el workflow preparado

La configuración usa `postgres:17.12`, una base `paz_sur_tests` con credenciales
ficticias del runner y un healthcheck `pg_isready`. Después:

```text
npm ci
npm run check
npx playwright install --with-deps chrome
npm run test:ui
```

`check` ejecuta Node Test Runner y TypeScript/Vite. Las fixtures crean esquemas
aleatorios y solo limpian el nombre que generaron. La cuenta y base de la
aplicación, el proyecto Supabase y ADMIN_PASSWORD no intervienen en CI.
Playwright usa un servidor y datos ficticios propios. El job guarda capturas y
resultados como artefacto incluso si hay fallos.

El workflow está preparado en el repositorio; no se ejecutó remotamente ni
se publicó un PR desde esta tarea. La verificación de una sesión local no
permite escribir «GitHub Actions aprobado».

## Registro reproducible de una ejecución

Ejemplo para PowerShell. Elegir un nombre nuevo para conservar resultados
anteriores. El código se lee del proceso original, sin ocultarlo con una tubería.

```powershell
& npm.cmd run check *> docs/evidencias/postgresql/mi-ejecucion-check.txt
$testExitCode = $LASTEXITCODE
"Fecha: $((Get-Date).ToString('o'))`nComando: npm.cmd run check`nExitCode: $testExitCode" |
  Set-Content docs/evidencias/postgresql/mi-ejecucion-check-estado.txt
if ($testExitCode -ne 0) { throw 'El control falló; revisar la salida conservada.' }
```

No guardar URLs con contraseña, cookies, hashes, `.env`, claves Supabase,
datos personales ni volcados. En capturas del proveedor ocultar credenciales
y datos de empresa. Los ejemplos y pruebas de esta entrega son ficticios.

## Plantilla de informe para el docente

| Campo | Contenido que completa el equipo |
|---|---|
| Fecha y responsable | Fecha real y persona que ejecutó o revisó |
| HU/tarea y criterio | Identificador y comportamiento esperado |
| Referencia de código | Rama y SHA real; si no hay commit, indicar cambios locales |
| Entorno | Versión de PostgreSQL/Node y base ficticia aislada |
| Comando o run | Comando local exacto o URL de Actions |
| Resultado | Aprobadas, fallidas, omitidas y código de salida reales |
| Defecto y corrección | Reproducción, causa y archivo modificado |
| Evidencia | Ruta de log, captura real o artefacto del run |
| Revisión e integración | Revisor humano, observaciones y PR/merge si ocurrieron |
| Límite | Qué falta verificar o integrar |

Un ejemplo de redacción válido: «El17/12 se ejecutó npm run check contra
PostgreSQL17.12 local con esquemas ficticios:153 pruebas aprobadas,0 fallidas,
0 omitidas y build correcto, salida0. La conexión real a Supabase y la revisión
humana siguen pendientes». Esos números pertenecen a esta ejecución, no son una
plantilla fija para futuras pruebas.

## Alta del administrador y aceptación de negocio

El equipo crea su correo Google y cuenta/proyecto de Supabase. Después guarda
la conexión de servidor y los campos ADMIN_* en `.env.supabase.local`, aplica
`npm run db:migrate` y ejecuta `npm run db:admin`. Registrar que se creó una
cuenta en la aplicación y comprobar en el frontend: login, vista de usuarios,
roles, cierre de sesión y rechazo sin permisos. La cuenta del proveedor no
obtiene por sí sola el rol administrador de Paz Sur.

No registrar la contraseña ni afirmar que la empresa aceptó el flujo sin una
validación real. La DoD requiere revisión humana e integración además de pruebas
aprobadas. El docente puede verificar código y evidencia sin acceder a secretos.

## Entrega integrada del Sprint 2 — 19/12/2026

El workflow ahora descubre todos los `*.spec.ts`: conserva las 14 regresiones y añade siete casos de personas, catálogos y participación. Adjunta las capturas nuevas sin reemplazar las históricas. PostgreSQL efímero y variables `PG_TEST_*` continúan separados de la configuración privada de Supabase.

La comprobación local ejecutada aprobó 167 pruebas backend, build y 21 casos de navegador, salida cero. Guardar una fila de evidencia por ejecución con fecha/comando/resultado/log; los registros de esta entrega están en `docs/evidencias/cierre-sprint2/`. Al integrar, añadir URL de run y SHA reales, nombre de revisor humano/observaciones y PR/merge si se autorizan y ejecutan. Sin esos registros, el estado es verificado localmente, no CI remota aprobada ni historia Hecha. [Guía de entrega y pasos cloud](CIERRE_SPRINT_2.md).
