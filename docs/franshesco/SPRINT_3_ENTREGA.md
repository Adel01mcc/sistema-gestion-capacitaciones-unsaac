# Sprint 3 de Franshesco: backend, interfaz de demostración y CI/CD

Fecha: 22/12/2026. Rama comprobada: `dev/franshesco`. Implementación asistida por
Codex. El usuario informa que ya desplegó la aplicación en
https://paz-sur-capacitaciones.onrender.com. Esta entrega es local; no se ha
publicado un commit, ejecutado un push ni confirmado un nuevo despliegue remoto.
El archivo preexistente no rastreado `SPRINT_2_GUIA_Y_CONTRATO.md` se conserva.

> **Antes de publicar**, revisa el [análisis de las ramas del 22/12/2026](REVISION_RAMAS_2026-12-22.md).
> Integración ya incluye inscripciones, asistencia y otra migración que crea
> `attendance`. Se reprodujo el error de tabla duplicada en PostgreSQL local.
> La guía describe la versión de trabajo y queda pendiente conciliarla con
> `f22b18e`, incluida la API de resultados, antes de usar la base compartida.

## Qué incluye

| Historia | Implementación | Verificación principal |
|---|---|---|
| HU-09 | Evaluación 0 a 20 y observación; instructor asignado o gestor de capacitaciones; actualización auditada y transaccional | Extremos, cero frente a pendiente, nota inválida, instructor ajeno, CSRF y estado cerrado |
| HU-10 | Emisión por `certificates.manage`, reglas de elegibilidad, código único y snapshot histórico con PDF en PostgreSQL | Umbrales 14/80, incompletos, sin certificación y dos emisiones simultáneas |
| HU-12 | Consulta paginada de resultados y detalle; participante exclusivamente sus datos | Inscripción propia/ajena, asistencia pendiente frente a cero, filtros y dashboard |
| HU-18 | Descarga autenticada de PDF vigente por titular o gestor de certificados | MIME, contenido PDF, bytes estables, datos históricos, titular ajeno y anulado |
| HU-26 | Inscritos como destinatarios, aviso al inscribir/reactivar, recordatorio interno en ventana de 24 h y reintentos automáticos | Idempotencia, entrega fallida, reprogramación, cancelación y reinicio del procesador |
| Dependencias HU-06/08 | Inscribir/cancelar/reactivar con control de cupos; consultar y registrar asistencia por sesión | Lote atómico, duplicados, asignación y restricciones de integridad |
| CI/CD | GitHub Actions, PostgreSQL efímero, pruebas, build y Chromium; evidencia en fallos; Render conserva `checksPass` | Evidencia local en `docs/PRUEBAS.md`; ejecución remota pendiente de publicar |

No se presentan estas historias como «Hechas» según la DoD: faltan revisión
humana, validación de negocio e integración/publicación remotas comprobadas.

## Archivos y arquitectura

- `server/migrations/postgresql/003_sprint3.sql`: ampliación aditiva; no cambia
  los checksums ni el SQL de 001/002. Añade `attendance`, `evaluations`,
  `certificates`, certificación opcional y deduplicación de recordatorios.
- `server/validation/learning-validation.js`, `server/authorization/learning-policy.js`,
  `server/repositories/learning-repository.js`, `server/services/learning-service.js`
  y `server/routes/learning.js`: entradas, autorización, SQL, negocio y HTTP.
- `server/services/certificate-pdf.js`: PDFKit 0.21.0, única dependencia nueva de
  producción. Resuelve formato PDF, ajuste de líneas y caracteres españoles;
  se descartó escribir un generador PDF manual o depender de Python en Render.
- `server/services/reminder-service.js`, módulos de eventos y notificaciones e
  `server/index.js`: recordatorios persistentes y procesamiento al arrancar y
  cada minuto. No se solapan ciclos del mismo proceso.
- `src/Learning.tsx`: gestión en el detalle de capacitación y vista paginada
  «Resultados y certificados». Se reutilizan estilos y sesión de la aplicación.
- `tests/sprint3-learning.test.js` y `tests/ui.spec.ts`: integración PostgreSQL y
  recorrido real del navegador. Se adaptan dos fixtures históricos a la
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

## Publicación después de resolver la integración

1. Revisa el diff y valida las reglas anteriores con el equipo. Los cambios ya
   están en tu rama local; no hace falta crear otra rama ni repetir el alta del
   servicio de Render. Revisa también por separado tu guía no rastreada del Sprint 2.
2. Antes de aplicar la migración a los datos compartidos, prepara un respaldo o
   punto de recuperación de Supabase con el procedimiento disponible en tu cuenta.
3. Crea el commit de los archivos de esta entrega y súbelo a `dev/franshesco`.
   Selecciona los archivos explícitamente después de `git status --short` y
   `git diff`; no incluyas `.env`, certificados de conexión, bases, dependencias,
   `.verification` ni documentos ajenos sin revisarlos. Comandos finales, una
   vez seleccionados los archivos: `git commit -m "feat: completa Sprint 3 de Franshesco"`
   y `git push origin dev/franshesco`.
4. Comprueba en GitHub → Actions el workflow «Verificación de Paz Sur con
   PostgreSQL» del **mismo commit**. Deben pasar backend, compilación e interfaz.
   No necesita secretos de Supabase: crea una base ficticia de CI.
5. En el servicio **existente** de Render, revisa rama `dev/franshesco`, build
   `npm ci --include=dev && npm run build`, arranque `npm start`, health
   `/api/health` y Auto-Deploy **After CI Checks Pass**. `render.yaml` ya lo
   declara; si creaste el servicio manualmente, el YAML no demuestra que el
   Dashboard tenga aplicado ese valor. No se necesita un deploy hook.
6. Conserva la configuración privada de PostgreSQL y el Secret File que ya
   funciona. No se agregan claves de email ni variables obligatorias nuevas.
   Al arrancar, el servidor aplica las migraciones pendientes automáticamente.
   No combines las dos definiciones de `attendance` ni ejecutes los archivos
   manualmente en Supabase. **No ejecutes `db:seed` en producción.** Si la
   migración falla, revisa permisos de la conexión y logs; no edites 001/002 ni
   borres `schema_migrations`.
7. Espera a que Render muestre `Live` para ese commit y ejecuta en tu equipo
   `npm run verify:deployment`. Comprueba health, versión Sprint 3, HTML y JS.
   Después inicia sesión y demuestra el recorrido siguiente. Registra el enlace
   de Actions y el commit desplegado como evidencia, sin credenciales.

`checksPass` es el mecanismo de CD existente documentado por
[Render](https://render.com/docs/blueprint-spec#autodeploytrigger).
El [plan gratuito](https://render.com/docs/free#spinning-down-on-idle) suspende el
proceso tras 15 minutos sin tráfico: ningún temporizador interno puede ejecutar
recordatorios mientras está suspendido. Al despertar, el proceso reintenta los
pendientes y busca actividades que aún no comienzan. No promete anticipación
exacta durante suspensión. Para exigir puntualidad continua hay que acordar una
ejecución siempre activa; no se contrató infraestructura ni se creó un cron externo.

## Guion de demostración

1. Administrador/coordinador: crear capacitación programada con instructor y
   certificación habilitada. Abrir «Ver detalle» e inscribir un participante
   existente. Para crear cuentas, usar el administrador y la pantalla Usuarios.
2. En el detalle, registrar sesiones dentro del intervalo de la capacitación.
   Instructor asignado o gestor: seleccionar cada sesión y registrar marcas.
3. Guardar evaluación y observación. Participante: abrir «Resultados y
   certificados» y comprobar sus datos. La nota 0 se muestra como 0, no pendiente.
4. Gestor: pasar a «En curso» y después «Finalizada» cuando las marcas y notas
   estén completas. Abrir «Resultados y certificados» y emitir. Descargar como
   titular; repetir la emisión conserva el registro y el mismo PDF.
5. Revisar «Avisos» como participante. Para mostrar un recordatorio, usar una
   capacitación futura cuyo inicio esté dentro de las próximas 24 h y mantener
   el servidor activo al menos un ciclo. Reprogramar y comprobar que desaparece
   el recordatorio anterior; no modificar datos reales para pruebas negativas.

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
