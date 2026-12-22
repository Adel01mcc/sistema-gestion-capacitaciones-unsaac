# Qué rama permite ver la capacitación del 1 de enero de 2027

> **Registro previo a la integración.** Los problemas identificados se resolvieron en `8601775`. Consulta la [guía del Sprint 3](SPRINT_3_ENTREGA.md) para el estado integrado.

Revisión técnica del 22 de diciembre de 2026 · HU-06, HU-11 y dependencias del Sprint 3

**La base recomendada para integrar es `origin/integracion/pruebas-equipo` en
`f22b18e`.** Contiene los cambios de Adel, Brenda y Daniela, además de los
commits publicados de Franshesco. Faltan los cambios locales de Sprint 3.
Se descargaron los commits y se revisaron copias independientes del código.
La rama activa se mantuvo en `dev/franshesco` y se conservaron los cambios sin
confirmar. No hubo fusión, publicación ni modificaciones en Supabase o Render.

## Por qué la lista aparece vacía

La captura corresponde a **Capacitaciones**. Esta pantalla lista las actividades
accesibles a la cuenta. **Vista general** muestra como máximo cinco actividades
planificadas o programadas a partir de la fecha de Lima. En las dos consultas,
el commit `198b417` aplica el filtro SQL `0=1` a un participante sin otros roles.
El filtro está en `server/services/training-service.js`, función `accessFilter`.
Esa versión tampoco expone la ruta para inscribir.

En `f22b18e`, el filtro consulta `enrollments` y exige que coincidan la actividad,
el participante con sesión iniciada y el estado `inscrito`. Es el alcance de
[HU-11](../BACKLOG.md#hu-11--consultar-capacitaciones-inscritas). Programar una
actividad y asignarla a una persona son operaciones distintas.

La consulta pública a Render devolvió `v1-working-increment` y PostgreSQL.
El nombre del recurso `/assets/index-eBWJYDX6.js` coincide con la compilación
de `198b417` que figura en la captura de Render. La interfaz publicada carece
de «Mis inscripciones». El valor de versión por sí solo no distingue las ramas.
No se consultó la inscripción real ni se accedió a una cuenta del servicio.

## Verificación por rama

La comparación usa el commit local `198b417`. La columna «Adicionales» cuenta
los commits de la referencia ausentes en esa base. Los conteos se superponen
porque las ramas comparten historia. Los nombres con `origin/` corresponden a
las referencias descargadas.

| Referencia remota | Commit | Adicionales | Qué se verificó |
|---|---|---:|---|
| `origin/AD-1-registro-usuarios` | `ee5dd9b` | 0 | Solo README inicial. |
| `origin/BrendaPro` | `cf6e720` | 0 | Referencia local antigua. Ya no aparece en GitHub según `ls-remote`. Conserva documentación. |
| `origin/dev/franshesco` | `198b417` | 0 | PostgreSQL 001 y 002, Render y filtro que deja vacía la consulta del participante. |
| `origin/docs/daniela-diseno-calidad` | `cf6e720` | 0 | Contrato y documentos de coordinación. Sin aplicación ejecutable. |
| `origin/feature/adel-refactor-backend` | `8106489` | 2 | Participantes, inscripciones, asistencia, cupos y autorización. Tiene dos commits propios y le faltan dos de la base. |
| `origin/feature/brenda-mayhuire` | `4b75869` | 24 | Menús de participación, asistencia, interfaz de resultados y avisos. Su contenido coincide con integración. |
| `origin/feature/daniela-refactor-capacitaciones` | `ca6fe01` | 15 | Catálogos, instructores, sesiones, fechas y pruebas de interfaz. Conserva el filtro antiguo en el servidor. |
| `origin/integracion/pruebas-equipo` | `f22b18e` | 25 | Reúne los tres aportes. Permite inscribir y consultar la capacitación desde el navegador. |
| `origin/main` | `99736e7` | 0 | Versión de SQLite anterior a PostgreSQL. La base de Franshesco la supera por tres commits. |

`origin/HEAD` apunta a `origin/main`. GitHub publicó ocho ramas al consultar
`git ls-remote --symref origin HEAD 'refs/heads/*'`. No había ramas remotas
`dev/adel`, `dev/brenda` ni `dev/daniela`.

| Rama local | Commit | Estado comprobado |
|---|---|---|
| `a-` | `eb00464` | Versión histórica de SQLite. Se excluyeron la configuración y los datos antiguos al extraer el código. |
| `dev/adel` | `ee5dd9b` | Solo README inicial. |
| `dev/brenda` | `ee5dd9b` | Solo README inicial. |
| `dev/daniela` | `ee5dd9b` | Solo README inicial. |
| `dev/franshesco` | `198b417` | Mismo commit que GitHub. El trabajo de Sprint 3 aún está fuera de ese commit y se probó por separado. |
| `develop` | `ee5dd9b` | Solo README inicial. |
| `feature/adel-refactor-backend` | `f74a071` | SQLite. Está 16 commits detrás de su remota. |
| `integracion/pruebas-equipo` | `7a470d2` | SQLite. Está 29 commits detrás de su remota. |
| `main` | `b4b434c` | SQLite. Está siete commits detrás de su remota. |

Los 29 commits se cuentan desde la **integración local**. Los 25 se cuentan desde
**Franshesco**. Todos los commits de punta revisados están en la historia de
`f22b18e`. Los árboles de `4b75869` y `f22b18e` son idénticos, con identificador
`8d0c6b8c3e6d415bb0cb656beb6e40175b578500`. Basta partir de integración para
recuperar los cambios de los tres compañeros.

## Prueba del 01/01/2027 con datos ficticios

Se creó una actividad programada de 09:00 a 11:00. Se consultaron el listado,
el filtro exacto de fecha y estado, la agenda y el detalle usando una sesión
de participante separada de la sesión de coordinación.

| Versión PostgreSQL | Sin inscripción | Con inscripción activa | Después de cancelar |
|---|---|---|---|
| Franshesco publicado en Git y Daniela | Oculta | Oculta incluso creando la inscripción en la base de prueba. La ruta de alta devolvió 404. | Oculta |
| Adel, Brenda e integración | Oculta | Visible en los cuatro controles. Alta HTTP 201 y detalle 200. | Oculta y detalle 404 |
| Trabajo local de Sprint 3 | Oculta | Visible en los cuatro controles. Alta HTTP 201 y detalle 200. | Oculta y detalle 404 |

También se ejecutó una prueba en memoria en cada una de las cinco referencias
SQLite. El administrador pudo abrir la capacitación, el participante obtuvo
cero filas en listado y agenda y la ruta de alta devolvió 404.

En Chromium se comprobó este recorrido en la copia de integración, sin simular
respuestas HTTP para el caso de enero.

1. El participante abre **Capacitaciones** y encuentra el listado vacío.
2. Coordinación abre **Inscripciones**, selecciona la capacitación y la persona
   y pulsa **Inscribir participante**.
3. Al volver a consultar, el participante ve la actividad en **Vista general**,
   **Capacitaciones** y **Mis inscripciones**.
4. Coordinación cancela la inscripción. Al consultar de nuevo desaparece del
   listado y la API impide abrir el detalle.

Las capturas locales están en `.verification/ramas-equipo/enero-*.png`. El registro
de ejecución está en [PRUEBAS.md](../PRUEBAS.md). Las copias de trabajo y los
datos de prueba quedan fuera de Git.

## Qué resolver antes de publicar

- **SQL.** La tabla `enrollments` ya existe en `001_schema.sql`. La visibilidad
  de la capacitación se corrige en la consulta y con la inscripción. Para unir
  los dos incrementos hay que conservar `server/migrations/postgresql/003_attendance.sql`
  de Adel y preparar una migración posterior, por ejemplo `004_sprint3.sql`,
  con evaluaciones, certificados y cambios de avisos y certificación.
  El archivo local `003_sprint3.sql` vuelve a crear `attendance` y exige
  `training_id` donde el equipo usa validaciones por disparadores. En PostgreSQL
  aislado se reprodujo el error `42P07` incluso al renombrar el archivo a 004.
  Hay que adaptar las consultas y pruebas. Si una base ya registró alguna de
  esas versiones, revisar su historial antes de decidir la migración de avance.
  El arranque aplica automáticamente los archivos pendientes por nombre y
  comprueba sus sumas de verificación.
- **Rutas.** `participation.js` y el archivo local `learning.js` implementan
  las mismas cuatro operaciones de alta y cambio de inscripción y lectura y
  escritura de asistencia. Conviene conservar una implementación que mantenga
  los controles de permisos, cupos y asistencia propia, y conectar los avisos
  de inscripción y reactivación de HU-26.
- **Resultados y certificados.** La propuesta de Brenda está en
  `f22b18e:docs/CONTRATOS_API_BRENDA_SPRINT3.md`. Al probar el cliente con
  la API local, su nota en texto recibió HTTP 422 y la nota numérica recibió
  200. El validador del cliente también rechazó la respuesta real de resultados
  porque exige `enrollment_id`, porcentaje y un formato de documento diferente.
  La opción «constancia» carece de reglas acordadas. Las pruebas del equipo
  que simulan estas respuestas sirven para comprobar la interfaz.
- **Integración y CI.** De los 330 archivos que difieren entre `198b417` y
  `f22b18e`, 20 coincidían con cambios locales al hacer la comparación. Esa
  coincidencia indica revisión pendiente. Conviene conservar la detección
  de todos los `*.spec.ts` del equipo, los controles de CI locales y
  `autoDeployTrigger: checksPass`. El Blueprint apunta a `dev/franshesco`.
  Descargar las ramas no cambia el servicio. Tras resolver las incompatibilidades,
  probar migraciones y recorrido completo con PostgreSQL aislado antes de publicar.
