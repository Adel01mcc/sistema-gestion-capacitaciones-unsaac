# Sprint 3 de Franshesco · Integración de resultados, certificados y avisos

El 22/12/2026 se guardó el avance inicial en `e02f9a4` y se incorporó
`origin/integracion/pruebas-equipo` (`f22b18e`) a `dev/franshesco` en `8601775`.
La [revisión inicial](REVISION_RAMAS_2026-12-22.md) documenta los problemas
detectados antes de esa integración. Los resultados de las pruebas figuran en
[PRUEBAS.md](../PRUEBAS.md). Se conserva la configuración de Render para
`dev/franshesco`. La rama destino del PR es `integracion/pruebas-equipo`.

## Qué incluye

| Historia | Implementación | Verificación principal |
|---|---|---|
| HU-09 | Evaluación 0 a 20 y observación; instructor asignado; actualización auditada y transaccional | Extremos, cero frente a pendiente, nota inválida, instructor ajeno, CSRF y estado cerrado |
| HU-10 | Emisión por `certificates.manage`, reglas de elegibilidad, código único y snapshot histórico con PDF en PostgreSQL | Umbrales 14/80, incompletos, sin certificación y dos emisiones simultáneas |
| HU-12 | Consulta paginada de resultados y detalle; participante exclusivamente sus datos | Inscripción propia/ajena, asistencia pendiente frente a cero, filtros y dashboard |
| HU-18 | Descarga autenticada de PDF vigente por titular o gestor de certificados | MIME, contenido PDF, bytes estables, datos históricos, titular ajeno y anulado |
| HU-26 | Inscritos como destinatarios, aviso al inscribir/reactivar, recordatorio interno en ventana de 24 h y reintentos automáticos | Idempotencia, entrega fallida, reprogramación, cancelación y reinicio del procesador |
| Dependencias HU-06/08 | Inscribir/cancelar/reactivar con control de cupos; consultar y registrar asistencia por sesión | Lote atómico, duplicados, asignación y restricciones de integridad |
| CI/CD | GitHub Actions, PostgreSQL efímero, pruebas, build y Chromium; evidencias de interfaz; Render conserva `checksPass` | Evidencia local en `docs/PRUEBAS.md` y verificación remota por commit |

La revisión humana y la validación de negocio quedan a cargo del equipo según
la definición de terminado.

## Archivos y arquitectura

- `server/migrations/postgresql/003_attendance.sql` pertenece al equipo y
  conserva su integridad por disparadores. La migración `004_sprint3.sql`
  incorpora evaluaciones, documentos, certificación opcional y deduplicación.
  El servidor aplica automáticamente las versiones pendientes. El borrador
  `003_sprint3.sql` de la primera entrega se retiró antes de publicar.
- `server/routes/participation.js` conserva inscripciones y asistencia.
  `server/services/enrollment-service.js` genera avisos al inscribir y reactivar.
- `server/validation/learning-validation.js`, `server/authorization/learning-policy.js`,
  `server/repositories/learning-repository.js`, `server/services/learning-service.js`
  y `server/routes/learning.js`: entradas, autorización, SQL, negocio y HTTP.
- `server/services/certificate-pdf.js`: PDFKit 0.21.0, única dependencia nueva de
  producción. Resuelve formato PDF, ajuste de líneas y caracteres españoles;
  se descartó escribir un generador PDF manual o depender de Python en Render.
- `server/services/reminder-service.js`, módulos de eventos y notificaciones e
  `server/index.js`: recordatorios persistentes y procesamiento al arrancar y
  cada minuto. No se solapan ciclos del mismo proceso.
- `src/TrainingSessions.tsx`, `src/TrainingParticipation.tsx`, `src/ResultPanel.tsx`
  y `src/ParticipationPages.tsx` permiten gestionar sesiones y participación
  y consultar resultados por inscripción. `src/Learning.tsx` ofrece el listado
  paginado «Resultados y certificados».
- `tests/sprint3-learning.test.js` y `tests/ui.spec.ts`: integración PostgreSQL y
  recorrido real del navegador. Se adaptan los casos históricos a la
  migración aditiva, conservando sus controles de importación y recuperación.

Las escrituras bloquean la capacitación con `FOR UPDATE` y comparten una
conexión por transacción. Validar un lote precede sus escrituras; auditoría y
datos confirman o revierten juntos. Los certificados tienen unicidad por
inscripción. Se guarda el PDF en la base, sin depender del disco efímero de
Render. La descarga no vuelve a emitir ni recompone nombres modificados después.

## Supuestos que debe revisar el equipo

Se conserva la escala 0–20, aprobación desde 14 y asistencia desde 80 %;
presente y tardanza cuentan como participación. El denominador es el total de
sesiones de la capacitación. Sin marcas, el porcentaje es `null`; una ausencia
registrada produce cero. La respuesta expone sesiones totales y registradas.

Se permite un certificado o una constancia de aprobación por inscripción.
Ambos usan los mismos umbrales y no se reemplazan entre sí.
La certificación exige al menos una sesión, todas las marcas registradas,
inscripción activa, nota aprobatoria, capacitación finalizada y
`certification_enabled=true`. La certificación está habilitada por defecto;
puede deshabilitarse al crear o editar, y omitir el campo al editar conserva el
valor existente. Las evaluaciones y asistencias se completan **antes** de
finalizar: el contrato vigente bloquea cambios académicos en estados terminales.

Los resultados se consultan desde que existen, incluso si están pendientes.
Un participante conserva acceso a sus resultados históricos de una inscripción
cancelada, pero esa inscripción no le da acceso a la capacitación ni a sus avisos.
Un certificado anulado no se descarga ni se reemplaza al repetir la emisión.
La anulación por interfaz o API no forma parte del encargo: el estado se verifica
al descargar y los casos negativos se preparan únicamente en fixtures aisladas.

Los avisos son **internos**, sin correo, SMS ni WhatsApp. Se propone ventana de
24 horas en `America/Lima`, con comprobación cada minuto mientras el proceso
está activo. La entrega significa insertar el aviso en la bandeja, no que el
usuario lo haya leído. No se exige conexión del navegador para generar el aviso.
La cancelación o reprogramación invalida recordatorios anteriores; eventos
pendientes con información obsoleta se descartan antes de generar avisos.

## Verificación del despliegue

1. En GitHub Actions, buscar el SHA de la rama `dev/franshesco` y verificar
   el trabajo `check` con PostgreSQL efímero, compilación y Chromium.
2. En Render, revisar el mismo commit en el servicio `paz-sur-capacitaciones`.
   El Blueprint conserva `autoDeployTrigger: checksPass`, el comando de
   compilación `npm ci --include=dev && npm run build` y el inicio `npm start`.
   Se conserva la conexión TLS y el esquema privado. Antes de migrar datos
   compartidos conviene contar con un punto de recuperación. Evitar semillas
   y ejecución manual de SQL en producción.
3. En Git Bash, ejecutar `EXPECTED_COMMIT=$(git rev-parse HEAD) npm run verify:deployment`
   desde la revisión publicada. Comprueba PostgreSQL, la versión y el commit
   del servicio, además de HTML y JavaScript. La comprobación no usa credenciales.
4. Revisar el PR del Sprint 3 hacia `integracion/pruebas-equipo`. La publicación
   de la rama y la aprobación del PR son pasos separados.

`checksPass` es el mecanismo de CD existente documentado por
[Render](https://render.com/docs/blueprint-spec#autodeploytrigger).
El [plan gratuito](https://render.com/docs/free#spinning-down-on-idle) suspende el
proceso tras 15 minutos sin tráfico: ningún temporizador interno puede ejecutar
recordatorios mientras está suspendido. Al despertar, el proceso reintenta los
pendientes y busca actividades que aún no comienzan. No promete anticipación
exacta durante suspensión. Para exigir puntualidad continua hay que acordar una
ejecución siempre activa; no se contrató infraestructura ni se creó un cron externo.

## Guion de demostración

1. Coordinación crea una capacitación programada con instructor y certificación
   habilitada. En **Inscripciones** elige la capacitación y la persona y pulsa
   **Inscribir participante**. Para comprobar el caso del 01/01/2027, usar la
   actividad existente si ya está registrada. Verificar el estado **Inscrito**.
2. El participante abre **Capacitaciones** o **Mis inscripciones**. La agenda
   de **Vista general** limita las actividades próximas a cinco.
3. En el detalle de la capacitación, coordinación registra sesiones y marca la
   asistencia. El instructor asignado abre el detalle y selecciona la inscripción
   en **Evaluaciones y certificados**. Pulsa **Consultar resultados**, registra
   la nota y la observación y elige **Guardar evaluación**.
4. Coordinación cambia la actividad a **En curso** y después a **Finalizada**.
   En el detalle puede elegir certificado o constancia, o emitir el certificado
   desde **Resultados y certificados**.
5. El participante consulta **Mis inscripciones → Consultar resultados** y pulsa
   **Descargar PDF**. En **Avisos** comprueba las notificaciones internas.

## Comprobación local

Usa Node de `.nvmrc` y PostgreSQL de prueba dedicado según
`docs/SUPABASE_POSTGRESQL.md`. `npm ci --include=dev`, `npm run check` y
`npm run test:ui`. Para usar Chromium instalado: en Git Bash,
`PLAYWRIGHT_CHROMIUM=1 npm run test:ui`; en PowerShell,
`$env:PLAYWRIGHT_CHROMIUM='1'; npm.cmd run test:ui`.

`npm run local` compila y sirve la aplicación con tu configuración existente;
aplica migraciones en esa base al arrancar. Para ensayos utiliza una base de
demostración separada. El registro de resultados realmente ejecutados está en
`docs/PRUEBAS.md`; esta guía no acredita pruebas o despliegues remotos.
