# Matriz de trazabilidad y estado verificable

Fecha: **2026-11-12, America/Lima**. Los identificadores HU proceden del
encargo, no de claves verificadas de Jira. Esta matriz enlaza requisitos,
criterios, módulos y evidencia sin convertir diseño en implementación.

Cada fila remite a su tarjeta en [BACKLOG.md](BACKLOG.md) y a sus tres criterios
`CA-XX-1..3` y casos diseñados `CP-XX-V/I/L` en
[CRITERIOS_ACEPTACION.md](CRITERIOS_ACEPTACION.md). Los RNF están en
[REQUISITOS.md](REQUISITOS.md).

## Incremento V1 implementado y comprobado localmente

Las rutas y archivos de esta tabla corresponden al árbol real. `npm.cmd run
check` aprobó28 pruebas de API/persistencia y build; `npm.cmd run test:ui`
aprobó4 pruebas de Chrome. Evidencia en [PRUEBAS.md](PRUEBAS.md). Estos resultados
no cierran revisión humana, validación cliente ni integración requeridas por la DoD.

| HU | Criterios/casos | Interfaz real | API / servicio reales | Persistencia | Evidencia y estado |
| --- | --- | --- | --- | --- | --- |
| HU-01 Registrar usuarios | CA-01-1..3; CP-01-V/I/L | `src/Users.tsx`. | `/api/users`, `server/routes/users.js`, `server/services/user-service.js`. | `users`, unicidad de correo/documento y hash. | API: altas/duplicados/campos/límites; UI:alta/edición/duplicado. Probado localmente; revisión humana pendiente. |
| HU-02 Roles y permisos | CA-02-1..3; CP-02-V/I/L | `src/Users.tsx`, autorización de navegación en `src/App.tsx`. | `/api/users/:id/roles`, `/api/roles`, `/api/permissions`; servicio de usuarios y `server/security.js`. | `roles`, `permissions`, `user_roles`, `role_permissions`. | `tests/api.test.js` y `security.test.js`: último administrador, rol protegido, permiso efectivo y escalamiento directo/indirecto. UI de permisos no tiene E2E específico. |
| HU-03 Registrar capacitación | CA-03-1..3; CP-03-V/I/L | `src/Trainings.tsx`, `src/TrainingForm.tsx`, `src/trainingForm.ts`. | `/api/trainings`, `server/routes/trainings.js`, `server/services/training-service.js`. | `trainings`, referencias, unicidad de código y restricciones. | API cubre alta/consulta/errores/cupos. UI cubre horarios invertidos sin enviar, rechazo de código duplicado junto al campo y alta con cupo uno e instructor vacío. Reapertura en `tests/persistence.test.js`. |
| HU-04 Modificar capacitación | CA-04-1..3; CP-04-V/I/L | `TrainingEditor` carga el detalle por ID. `trainingForm.ts` concentra los estados editables y `TrainingForm` conserva el borrador ante errores. | `GET /api/trainings/:id` para la precarga y `PUT /api/trainings/:id` para guardar con las validaciones vigentes. | Actualización del mismo ID y responsable. La asignación cambia por sustitución o retiro explícito. | Regresiones de precarga, edición, transiciones, cierres, instructor inactivo y recuperación de errores en `tests/ui.spec.ts`. Rechazos de PUT sin cambios persistidos en `tests/api.test.js`. Resultados en `docs/PRUEBAS.md`. Cupos con inscritos requiere HU-06/19. |
| HU-16 Iniciar sesión | CA-16-1..3; CP-16-V/I/L | `src/App.tsx`, `src/api.ts`. | `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`, seguridad de sesión. | `sessions_auth`, hashes y expiración. | API:login/logout/CSRF/inactividad/revocación/límite; UI:login incorrecto/correcto/logout y cookie HttpOnly. |

Los casos CP son especificaciones; no hay equivalencia automática de una fila
CP con un test. El registro de pruebas detalla cobertura, resultados y límites.
No se afirma cobertura completa de accesibilidad, concurrencia o de las28 HU.

## Historias posteriores y apoyos parciales

Las rutas siguientes proceden del contrato o son **diseño candidato**.
No deben mostrarse como funciones disponibles si no están implementadas.

| HU | Criterios/casos | Módulo/relación de diseño | Evidencia necesaria | Estado de alcance |
| --- | --- | --- | --- | --- |
| HU-05 Asignar instructor | CA-05-1..3; CP-05-V/I/L | Capacitación + perfil instructor; `instructor_id`. | Asignación válida, rechazo de inactivos y sustitución en API y navegador. | Pendiente un caso explícito de sustitución sobre una capacitación con inscritos. |
| HU-06 Registrar participantes | CA-06-1..3; CP-06-V/I/L | Inscripciones; `/trainings/:id/enrollments`. | Persistencia, duplicado, permisos y carrera por último cupo. | Candidato V2. |
| HU-07 Consultar asignadas | CA-07-1..3; CP-07-V/I/L | Consulta de capacitaciones con alcance de instructor. | Lista/detalle propios y denegación de datos ajenos. | Candidato V2; el soporte de alcance en API V1 no prueba todo el flujo. |
| HU-08 Asistencia | CA-08-1..3; CP-08-V/I/L | Sesiones, inscripciones y `attendance`; `/sessions/:id/attendance`. | Lote válido, lote inválido atómico y corrección. | Candidato V3. |
| HU-09 Evaluaciones | CA-09-1..3; CP-09-V/I/L | `evaluations`; `/enrollments/:id/evaluation`. | Nota válida, fuera de rango y extremos acordados. | Candidato V3. |
| HU-10 Certificado | CA-10-1..3; CP-10-V/I/L | `certificates`; `/enrollments/:id/certificate`. | Elegibilidad, denegación y emisión única. | Candidato V4; opcional para el producto. |
| HU-11 Inscripciones propias | CA-11-1..3; CP-11-V/I/L | Consulta con alcance de participante y `enrollments`. | Datos propios, intento ajeno y lista vacía. | Candidato V2. |
| HU-12 Resultados | CA-12-1..3; CP-12-V/I/L | Consulta de evaluación/asistencia propias. | Resultado, aislamiento y pendiente distinto de cero. | Candidato V3. |
| HU-13 Historial | CA-13-1..3; CP-13-V/I/L | `/history`, inscripciones y resultados. | Consolidación correcta, alcance y filtro límite. | Candidato V3. |
| HU-14 Reportes | CA-14-1..3; CP-14-V/I/L | `/reports`, `/reports/export.csv`. | Cálculo conocido, permisos y denominador vacío. | Candidato V4; requiere división. |
| HU-15 Estado | CA-15-1..3; CP-15-V/I/L | Campo `status`, filtro y modelo de transiciones. | Estado persistido, ámbito del instructor y filtro inválido. | Consulta verificada; el PUT concurrente completo requiere coordinación aparte. |
| HU-17 Instructores | CA-17-1..3; CP-17-V/I/L | Identidad común + rol/especialidad; `/instructors` con proyección según permisos. | Alta, edición, desactivación y acceso al correo según permisos. | Pendiente alinear la obligatoriedad de especialidad entre formulario y API. |
| HU-18 Descargar certificado | CA-18-1..3; CP-18-V/I/L | `/certificates/:id/download`, documento PDF. | Archivo real, propiedad y legibilidad. | Candidato V4. |
| HU-19 Cupos | CA-19-1..3; CP-19-V/I/L | Capacidad y conteo de inscripciones activas. | Reducción inválida, cero cupos y concurrencia en PostgreSQL. | Gestión de capacidad y consulta verificadas; la interfaz de inscripción depende de HU-06. |
| HU-20 Marcas | CA-20-1..3; CP-20-V/I/L | Catálogo de marca y relación opcional con capacitación. | Alta, duplicado, desactivación con vínculo histórico y permisos en API y navegador. | Catálogo y asociación disponibles en Sprint 2. |
| HU-21 Campañas | CA-21-1..3; CP-21-V/I/L | Campaña con período y relación opcional. | Asociación, intervalo inválido, período de un día y permisos en API y navegador. | Consulta, alta y asociación disponibles en Sprint 2. El contrato carece de edición y borrado. |
| HU-22 Sede/área | CA-22-1..3; CP-22-V/I/L | Catálogos y pertenencia del trabajador. | Referencias, alcance y traslado según política. | Candidato V4; requiere división. |
| HU-23 Pendientes | CA-23-1..3; CP-23-V/I/L | Necesidad/población y cumplimiento por período. | Definición aprobada, conjunto conocido y vencimiento límite. | Candidato V4; incertidumbre de negocio. |
| HU-24 Por marca | CA-24-1..3; CP-24-V/I/L | Filtro sobre relación HU-20. | Resultado exacto, ID inválido y conjunto vacío. | Candidato V4. |
| HU-25 Por sede | CA-25-1..3; CP-25-V/I/L | Filtro sobre relación sede/capacitación validada. | Semántica de sede, alcance y virtual/multisede. | Candidato V4. |
| HU-26 Alertas | CA-26-1..3; CP-26-V/I/L | Notificación por canal aprobado. | Entrega real aislada, cancelación e idempotencia. | Candidato V4; canal/infraestructura no aprobados. |
| HU-27 Reprogramación | CA-27-1..3; CP-27-V/I/L | Cambios de fecha con sesiones y avisos. | Conservación de vínculos, rechazo y sesiones fuera de intervalo. | Candidato V4; editar fechas en V1 no cubre efectos futuros. |
| HU-28 Sesiones | CA-28-1..3; CP-28-V/I/L | `training_sessions`; `/trainings/:id/sessions`. | Registro, intervalo, duplicado, estados terminales y permisos en API y navegador. | Consulta y registro disponibles en Sprint 2. El contrato carece de edición y borrado. |

## Tareas técnicas transversales

| Tarea | Relación | Evidencia requerida |
| --- | --- | --- |
| Diagnóstico inicial | Todas las HU | Inventario, ramas y tecnologías reales en `DIAGNOSTICO_INICIAL.md`. |
| Migraciones y semilla | HU-01,03,16 y futuras | Arranque reproducible y datos ficticios; no credenciales reales. |
| Arquitectura y diagramas | Todas | Fuentes del modelo, diferenciando entidades actuales de candidatas. |
| Comprobaciones automáticas | V1 y regresión | Comando, salida, fecha y alcance; no inferir pruebas por tener scripts. |
| Informe LaTeX | Todas | Capítulos/bitácora con código y resultados reales; compilación solo si fue ejecutada. |
| CI | Todas | Workflow configurado y resultado remoto cuando exista; no equiparar prueba local a CI remota. |

## Registro de evidencia y cierre

Actualización de ejecución conjunta (17/11/2026, RNF-06/07/10; soporte HU-01/02/03/04/16): `package.json` añade `local` para compilar y servir web/API juntas. `vite.config.ts` alinea HOST/PORT con el backend; siete casos en `tests/dev-config.test.js` usan sólo archivos ficticios. `.env.example` queda sin contraseña. Antes de abrir la base local se creó respaldo consistente; no se sembraron cuentas ni cambiaron contraseñas. La comprobación de disponibilidad observó web, `/api/health` y dos recursos compilados con 200 en `http://127.0.0.1:3001`. La suite completa y build aprobaron 75 pruebas. Detalles de ejecución en `PRUEBAS.md`; esta operación local no constituye integración de ramas ni cierre de la DoD.

Actualización de publicación, 17/11/2026: push de `feature/adel-refactor-backend` confirmado, [PR #2 abierto como borrador hacia main](https://github.com/Adel01mcc/sistema-gestion-capacitaciones-unsaac/pull/2), documentación inicial en `2441af0`. Se publicó evidencia en AD-4 mediante el comentario `10039`; no se cambiaron estados ni datos del Sprint. [Entrega de los quince resultados](adel/ENTREGA.md). La revisión humana y la integración real continúan pendientes.

Para cada ejecución conservar: fecha Lima, comando, versión del entorno,
base/datos aislados, resultado/errores y criterios cubiertos. Un resultado de
API no demuestra automáticamente que la interfaz fue probada en navegador.
Una compilación no demuestra accesibilidad o facilidad de uso.

La revisión humana, conformidad del cliente, PR e integración se mantienen
**pendientes** hasta disponer de sus registros. No existen claves/URLs de Jira
o PR verificadas en esta matriz. El estado de la DoD no se deduce del número
de tests aprobados.

## Segunda etapa de Adel — 17 de noviembre de 2026

Este registro añade evidencia posterior sin reescribir las historias, sus puntos ni las fechas del Sprint. Referencia funcional previa: `eb004641b114d8c71f86af08b05f0f9e073baf73`. Rama creada desde `main`: `feature/adel-refactor-backend`. La rama remota de Brenda, observada en `845abe2` tras fetch, conserva sus aportes separados.

| HU / tarea | Cambio concreto | Fuentes reales | Evidencia ejecutada | Estado de aceptación |
| --- | --- | --- | --- | --- |
| HU-03, soporte backend | Extraer entradas/filtros y SQL; conservar POST, responsable desde sesión y alta/auditoría atómicas | `server/validation/training-validation.js`, `server/repositories/training-repository.js`, `server/services/training-service.js` | Campos obligatorios, calendario/horario, duplicados, respuesta 201 y rollback por fallo de auditoría en `tests/trainings.test.js`; suite final 68/68 | Verificado técnicamente para casos registrados; no declara la HU Hecha |
| HU-04, contribución principal | Separar coordinación de persistencia; conservar PUT y detalle, ID, responsable y creación | Mismos módulos; rutas existentes `server/routes/trainings.js` | Inexistentes y IDs inválidos; 25 pares de estados; duplicado sin efectos; edición por otro gestor conserva responsable; persistencia al reabrir SQLite/API | Revisión humana e integración pendientes de acreditar |
| HU-03/HU-04, TT integridad | Rechazar calendario/horario inválidos también por SQL directo | `server/migrations/002_training_dates.sql` | `tests/training-migration.test.js` y `tests/persistence.test.js`: focal 8/8, preservación/FK/personalizaciones, históricos inválidos, reversión y reaplicación | Migración comprobada sólo en bases aisladas; base de trabajo no utilizada |
| TT diseño relacionado con HU-04 | Evaluar State y conservar mapa por simplicidad de las reglas | `server/constants.js`, `updateTraining`; ADR-017 | Matriz de 25 pares con expectativas explícitas en `tests/trainings.test.js` | Decisión técnica; supuestos del cliente pendientes |
| TT seguridad | Dejar de rastrear `.env` y SQLite/WAL/SHM, conservando archivos locales | Commit real `63cdbd9`; `.gitignore` existente | Verificación de presencia local y de retiro del índice sin leer contenidos | Ejecutado; historia anterior no saneada ni reescrita |
| TT informe y exposición | Antes/después, explicación individual, Jira/Lab8 y capítulo LaTeX | `docs/adel/`, `docs/latex/capitulos/09_refactorizacion_adel.tex`, bitácora | Fuentes reales y comparación Git; compilador no disponible en entorno consultado | Fuentes preparadas para Overleaf; PDF anterior no actualizado |

**Registro de pruebas:** `npm.cmd test` antes del cambio, 28/28; nuevos casos focales antes de la extracción, 35/35; `npm.cmd run check` final, 68/68 (43 pruebas de primer nivel y 25 subcasos), TypeScript/Vite con código 0. La revisión técnica independiente asistida por IA no encontró bloqueos y ejecutó 48 pruebas focales de capacitaciones y seguridad; no equivale a revisión humana. Véase [registro actualizado](PRUEBAS.md#segunda-etapa-de-adel--17-de-noviembre-de-2026).

El primer runner UI completó cuatro casos pero quedó trabado al cerrar y se interrumpió con código 1. La repetición de `npm.cmd run test:ui` con permisos ampliados terminó: **4 aprobadas en 8,7 s, código 0**. Las capturas de prueba se conservaron en `.verification/adel-ui/`; las dos capturas históricas versionadas se restauraron exactamente desde `eb00464`.

Commits reales: `63cdbd9` (seguridad), `36b2f2d` (extracción del backend), `1440c84` (migración temporal y sus pruebas), `541a3bf` (regresión API). El preparador Overleaf se ejecutó con código 0; no equivale a compilación del PDF.

La consulta autorizada de Jira verificó **AD-4, HU-04, asignada a Adel**, con estado `Listo` ya existente. Las subtareas AD-35 a AD-39 estaban sin asignación y `Por hacer`; AD-3 corresponde a Daniela y no se atribuye a Adel. La preparación de `docs/adel/JIRA_LAB8.md` no acredita por sí misma que se haya publicado un comentario. El estado de publicación se registrará cuando exista la respuesta real del conector; no se cambian estados, puntos ni fechas para simular el trabajo.

No se considera que una historia haya cumplido la DoD por aprobar pruebas. La revisión humana, la validación de supuestos y la integración real siguen requiriendo evidencia propia. Las referencias de esta sección actualizan el estado observado el 17/11 y no alteran retrospectivamente el registro del 12/11.
# Actualización de Franshesco - 18/11/2026

Base integrada: `98f8d5a`, etiqueta `punto-inicio-fran` (Punto Inicio Fran).
Entrega en `dev/franshesco`, identificada mediante el mensaje `Punto final fran 1`.
El usuario autorizó su publicación; alcance y verificación final en
[ENTREGA.md](franshesco/ENTREGA.md). Las imágenes anteriores al cierre conservan
su rótulo histórico de cambios sin commit y se vinculan mediante hashes.

| Alcance | Implementación | Evidencia |
|---|---|---|
| HU-01 registro y perfiles | validación, user-management, user-repository | pruebas existentes + franshesco-users, altas simultáneas, atomicidad, lotes |
| HU-02 permisos/roles | user-policy, role-service, role-repository | regresión, autorización directa y revocación durante hashing |
| HU-16 autenticación | auth-service, auth-repository, credentials, login-limiter | regresión, invalidación, límite y revalidación de credenciales |
| HU-26 parcial; soporte HU-03/04 | Observer, outbox 003, consumidor, API y bandeja | franshesco-events + caso UI, fallo/reintento/reinicio/propiedad |
| Gestión de configuración | etiqueta, fuentes antes, manifiestos SHA-256 | script de verificación y capítulo individual |

No se declara completa HU-26: no incluye anticipación, inscritos ni canales
externos. Validación de destinatarios, revisión humana e integración por PR pendientes.
Detalle: [README individual](franshesco/README.md),
[tablero local](franshesco/SPRINT.md), [guion](franshesco/GUION_PROFESOR.md).

## Sprint 2 · 14/12/2026 · Brenda

| Historia o tarea | Fuente | Comprobación y límite |
|---|---|---|
| HU-03/04 | src/trainingForm.ts | tests/title.test.js, bordes de longitud tras trim |
| AD-6/8 | src/participation.ts y src/ParticipationDemo.tsx | tests/participation.test.js y tests/ui.spec.ts, CP-01/02 ficticios sin persistencia |
| AD-7 | src/Trainings.tsx | tests/ui.spec.ts, error, reintento y vacío con permisos simulados |
| AD-11/42 | CONTRATOS_API_FRANSHESCO_SPRINT2.md | pendientes de consulta propia y catálogos |
| CI | .github/workflows/ci.yml | [Resultados locales](PRUEBAS.md), ejecución remota pendiente |

## AD-74 · Actualización posterior a la primera auditoría · 14/12/2026

La [matriz de aceptación y dependencias](AUDITORIA_INTERFACES_SPRINT2.md) y las [56 filas de la matriz unitaria](MATRIZ_UNITARIAS_SPRINT2.md) corresponden al incremento actual. Los códigos AD-6, AD-7 y AD-8 del contrato histórico equivalen funcionalmente a las tareas frontend AD-66, AD-68 y AD-72 para este corte.

| Jira / HU | Unidad verificada | Pruebas de interfaz | Servicio requerido |
|---|---|---|---|
| AD-64 / HU-22 | changeSite, workerPath, workerBody, saveWorker | Filtros, alta y edición simulados | AD-63 |
| AD-66 / HU-06 | enrollmentBody, enroll | Rechazo y confirmación simulados | AD-65 y AD-53 |
| AD-68 / HU-07 | trainingRow, trainingsPath, listState | Detalle real y reintento simulado | AD-67 |
| AD-70 / HU-11 | ownPath, enrollmentRows, request | Inscripción activa y cancelada simuladas | AD-69 |
| AD-72 / HU-08 | attendanceBody, checkMarks, saveMarks, errorMessage | Corrección y consulta posterior simuladas | AD-71 y AD-59 |

El módulo [participationScenarios.ts](../tests/participationScenarios.ts) se registra en ui.spec.ts. Pruebas superadas localmente sin cierre en Jira. La CI remota y las pruebas reales pendientes siguen abiertas.

## Sprint 2 de Adel — 13/12/2026

Incremento backend sobre main integrado99736e7, sin sustituir frontend ni módulos
de compañeros. Matriz detallada CA→código→API→prueba→evidencia:
[trazabilidad de Sprint2](evidencias/sprint2/adel/TRAZABILIDAD_SPRINT2.md).

| HU / Jira aportado por encargo | Existía antes | Contribución nueva y comprobación | Estado |
|---|---|---|---|
| HU05 / AD5 / AD49 | instructor_id y elegibilidad, catálogo y cambios | CP03 API, asignación/reemplazo/desasignación/permisos | Verificada para casos; revisión humana/integración pendientes |
| HU17 / AD17 / AD51 | Identidad+roles y consulta mínima | GET detalle/POST/PUT restringidos, validaciones/historial/rollback | Backend verificado; externos sin cuenta pendiente |
| HU19 / AD19 / AD53 | Campo capacity; conteosconstantes | Conteos reales, puerto,004/triggers, CP04 SQL y concurrencia | Parcial integral: falta HU06 HTTP de Franshesco |
| HU20 / AD40 / AD55 | Solo diseño | Catálogo marcas, unicidad provisional, vínculo opcional, historial | Backend verificado; reglas comerciales provisionales |
| HU21 / AD41 / AD57 | Solo diseño | Campañas/período, consultas, vínculosN:M opcionales | Backend verificado; cardinalidad/superposición pendientes |
| HU28 / AD48 / AD59 | Fechas/horario padre, sessions vacío | Sesión con horas, consulta, ID y protección de intervalo | Backend verificado; asistencia a cargo de Franshesco |
| HU15 / AD15 / AD61 | Estados y matriz25 pares | Filtro desconocido/persistencia explícitos | Implementación conservada y regresión verificada |
| AD76 | Monolito/Repository/Observer existentes | 004/005/006, capas específicas, contratos, diagramas, informe | Preparado localmente; sin revisión humana/PR nuevo |

Base96→final133 pruebas backend aprobadas, build correcto. UI inicial14 aprobadas
tras reintento; resultado final en evidencia final-ui. La primera regresión falló
por una lectura nueva sobre esquema anterior; se corrigió código sin cambiar
pruebasFran. CP04 no es una prueba HTTP de inscripción inexistente. Fuentes y
salidas completas en evidencias/sprint2/adel; límites de DoD se mantienen.

## Preparación Render del 18/12/2026

AD-76 incorpora `render.yaml`, scripts npm alineados con PostgreSQL y variables
de ejemplo para Supabase y pruebas aisladas. Mantiene los puntos de entrada de
Express y React, la autenticación y las migraciones existentes. La guía
[DESPLIEGUE_RENDER.md](DESPLIEGUE_RENDER.md) describe la primera preparación,
la semilla de demostración y la comprobación pública.

Build y siete pruebas de configuración aprobados localmente. La conexión real
Supabase, las pruebas de integración PostgreSQL y la creación del servicio
Render permanecen pendientes. Resultados en [PRUEBAS.md](PRUEBAS.md).

## Continuación integral AD-76 para producción

La preparación final del 18/12/2026 verificó Supabase mediante TLS y consultas
de solo lectura, 154 pruebas backend, build, 14 casos Chrome e instalación
limpia. El ensayo npm start de producción comprobó panel, sesiones, CSRF,
capacitaciones y persistencia tras reiniciar sobre datos aislados. La regresión
CRLF/LF protege la migración de Windows a Render y conserva checksums previos.
CI pasa de MariaDB a PostgreSQL y el Blueprint fija dev/franshesco, Free,
Secret File y actualización tras checks. La publicación HTTPS y la rotación
de las claves compartidas corresponden al usuario. La guía previa
franshesco/SPRINT_2_GUIA_Y_CONTRATO.md conserva su alcance de Sprint 2.

Revisión histórica de contratos · 18/12/2026

Corte vigente sobre [participationApi.ts](../src/participationApi.ts), [validaciones](../src/participation.ts), [vistas](../src/ParticipationPages.tsx), [permisos](../server/constants.js) y [servicio de capacitaciones](../server/services/training-service.js). Las rutas se expresan bajo /api. SQLite y MariaDB quedan como antecedentes.

| Tarea | Soporte real y brecha observada |
| --- | --- |
| AD-64 / HU-22 | Falta workers.manage en el catálogo de permisos. No hay rutas de sedes, áreas ni trabajadores para los filtros y el alta o edición de saveWorker. |
| AD-66 / HU-06 | GET /users?role=participante admite people.manage y el listado de capacitaciones ofrece available_seats. Faltan GET y POST de /trainings/:id/enrollments. El detalle devuelve enrollments vacío incluso con tabla de cupos. Queda por acordar la reinscripción tras cancelar, pues enrollmentBody rechaza cualquier ID ya listado. |
| AD-68 / HU-07 | GET /trainings y GET /trainings/:id aplican el filtro por instructor con teaching.manage sin permisos globales. Listado y detalle reales. El reintento tras error se simula. |
| AD-70 / HU-11 | Falta GET /enrollments para ownPath. El filtro de acceso también excluye del detalle a quien solo tiene learning.view. Se requiere autorización por inscripción propia vigente. |
| AD-72 / HU-08 | El detalle real contiene sessions con training_id. Faltan la lista de inscritos y GET/PUT de /sessions/:id/attendance para consultar y confirmar el lote de marcas. |

[Escenarios](../tests/participationScenarios.ts) de AD-64, AD-66, AD-70 y AD-72 interceptan HTTP. Estas dependencias siguen pendientes de integración. Se conservó la lógica del backend.


Regresión integrada de Daniela · 19/12/2026

| Historia | Funcionalidad | Resultado automatizado |
|---|---|---|
| HU-05 / AD-5 | Asignacion de instructores | Aprobado |
| HU-15 / AD-15 | Gestion de estados | Aprobado |
| HU-17 / AD-17 | Gestion de instructores | Aprobado |
| HU-19 / AD-19 | Control de cupos | Aprobado |
| HU-20 / AD-40 | Marcas proveedoras | Aprobado |
| HU-21 / AD-41 | Campanas comerciales | Aprobado |
| HU-28 / AD-48 | Registro de sesiones | Aprobado |
| AD-70 | Consulta propia y detalle de inscripcion | Regresion corregida y aprobada |

La suite integrada obtuvo 224/224 pruebas de Node y 31/31 casos Playwright.

Los resultados complementan la matriz existente y no sustituyen los criterios parciales, las dependencias ni la aceptacion humana. Los escenarios simulados conservan su naturaleza y no acreditan por si solos una integracion real de extremo a extremo.
## PostgreSQL y Supabase — trazabilidad del 17/12/2026

| HU/tarea | Criterio/comportamiento | Fuente actual | API/comando | Prueba y evidencia |
|---|---|---|---|---|
| AD76 | Sustituir motor sin duplicar negocio | server/db.js, migrations/postgresql, repositorios | db:migrate; API conservada | 153 casos + build, final-check-first.txt |
| HU01/02/16 | Alta inicial con campos frontend, rol protegido y login | bootstrap-admin.js, user-management; src/Users.tsx/App.tsx | db:admin; auth/login, users, roles | bootstrap-admin.test.js; admin-migrations-first.txt |
| HU05/17 | Identidad instructor y elegibilidad conservadas | instructor/training services y repositorios | instructors, trainings | Regresión PostgreSQL y UI14 |
| HU19 | Conteo/cupo/reducción/concurrencia | capacity-service, locks y triggers PG | Contrato SQL/servicio; HU06 HTTP pendiente | CP04 y dos conexiones, domain-first.txt |
| HU20/21 | Catálogos y relaciones opcionales | commercial service/repository, esquema PG | brands, campaigns y relaciones | 19 focales de dominio, domain-first.txt |
| HU28 | Sesión persistida/intervalos/historia | session service/repository y funciones PG | trainings/:id/sessions | Suite global y tests de migración |
| HU15 | Estados/filtros/matriz25 pares preservados | TRANSITIONS, training-service | GET/PUT trainings | tests/trainings y UI terminales |
| RNF seguridad | TLS, esquema privado/RLS, parámetros y alcance | db.js, SQL001/002, tests/database | DATABASE_URL solo en backend | postgresql-config/core, privacidad |
| CI | Base efímera, test/build/navegador | .github/workflows/ci.yml | check, test:ui | Local153 +14 aprobados; run remoto pendiente |

Resultados locales del 17/12 sobre PostgreSQL17.12 real con datos ficticios.
No existe aprobación remota de Actions ni conexión Supabase acreditada todavía.
Evidencias: docs/evidencias/postgresql/. Cuenta/proyecto y datos del administrador
por el equipo; revisión humana e integración por PR siguen pendientes. Guía:
PRUEBAS_INTEGRACION_CONTINUA.md. No se hicieron commits, push ni merge nuevos.

Ampliación del Sprint 2 de Adel — 19/12/2026

| HU/tarea | Código vigente | Pruebas/evidencia | Estado |
| --- | --- | --- | --- |
| HU-05/17 | `TrainingForm.tsx`, `Instructors.tsx`, servicios de instructor/perfil restringido | `sprint2-instructors.test.js`, `sprint2-ui.spec.ts` y regresiones existentes | Verificación local; revisión/integración pendientes |
| HU-19/06 | Servicios/repositorios de inscripción, `TrainingParticipation.tsx` | `participation.test.js` CP-04 HTTP + concurrencia, `sprint2-capacity.test.js`, `participation-ui.spec.ts` | Verificación local |
| HU-20/21/24 | `Commercial.tsx`, servicio/repositorio comercial | `commercial.test.js`, `sprint2-ui.spec.ts` | Verificación local |
| HU-28/08 | `003_attendance.sql`, servicios de sesiones/asistencia, `TrainingParticipation.tsx` | `participation.test.js`, `sprint2-sessions.test.js`, `participation-ui.spec.ts` | Verificación local |
| HU-07/11/15 | Alcance en servicio/repositorio de capacitación; máquina de estados conservada | `participation.test.js`, `trainings.test.js`, navegador con instructor/participante | Verificación local |
| Operación PostgreSQL | `verify-database.js`, script `db:verify` | `database-verification.test.js` | Verificado en fixture; cloud pendiente |

Resultados ejecutados: 167 backend y build, 21 interfaz, cero fallos y salida cero. Ver logs/fechas en `docs/evidencias/cierre-sprint2/`. Esta ampliación fue solicitada por el usuario después del alcance individual histórico; la IA asistió implementación/revisión, sin atribuir revisión humana ni autoría manual de los compañeros. La DoD no se marca cumplida por estos resultados locales.

## 22/12/2026 · Integración local de UI sobre dbe84ce

| Historia | Cambio y prueba de regresión |
| --- | --- |
| HU-06/07/08/28 | Montaje único en [App](../src/App.tsx), alta de sesión y asistencia en [participation-ui](../tests/participation-ui.spec.ts) y directorio en [sprint2-ui](../tests/sprint2-ui.spec.ts). |
| HU-17 | [Instructors](../src/Instructors.tsx) conserva el perfil y el borrador ante 503 y 409. Casos de alta, búsqueda, edición, desactivación, rol y correo en [sprint2-ui](../tests/sprint2-ui.spec.ts) y [ui](../tests/ui.spec.ts). |
| HU-20/21 | [Catalogs](../src/Catalogs.tsx) y [CatalogTrainings](../src/CatalogTrainings.tsx) cubren duplicados, fechas, confirmación y persistencia con ambas suites. |

Detalle en [Pruebas](PRUEBAS.md). Pendientes revisión humana e integración remota.

## AD-74 · Sprint 2 de Brenda, verificación del 22/12/2026

Punto de partida `75b63bf`. Cambios locales sin commit. Se contrastaron AD-7, AD-11, AD-42 y tareas del Sprint 2 en Jira en modo lectura.

| Jira / HU | Criterio comprobado y fuente | Prueba y evidencia | Estado |
| --- | --- | --- | --- |
| AD-64 / HU-22 | [WorkersPage](../src/WorkersPage.tsx) y [organization](../src/organization.ts) conservan identidad, filtran y reinician área al cambiar sede. | organization.test.js y participationScenarios.ts con contrato simulado | Bloqueada por AD-63. Historial sin verificar. |
| AD-66 / HU-06 | [Inscripciones](../src/ParticipationPages.tsx) y [detalle](../src/TrainingParticipation.tsx) utilizan /participants, detalle, POST y PATCH. Cupo, 409 y reactivación sin duplicar ID. | [Menú real](evidencias/sprint2/menus-20261222/AD-66.png), participation-ui.spec.ts y participation.test.js | Verificada localmente. |
| AD-68 / HU-07 | [Trainings](../src/Trainings.tsx) lista y abre solo cursos autorizados por Express para instructor o participante sin permisos globales. | security.test.js, participation.test.js y participationScenarios.ts. Error y reintento simulados en ui.spec.ts. | Reutilizada. Pendiente confirmar equivalencia trabajador/cuenta de AD-7. |
| AD-70 / HU-11 | [OwnPage](../src/ParticipationPages.tsx) filtra por sesión, muestra título, fecha, horario actualizado y estado. | [Menú real](evidencias/sprint2/menus-20261222/AD-70.png). 404 ajeno real. Cancelada, paginación y reintento simulados. | Parcial por AD-69. |
| AD-72 / HU-08 | [Cliente](../src/participationApi.ts) y [validación](../src/participation.ts) usan detalle y GET/PUT de asistencia. Se verifican las tres marcas y correcciones. | [Menú real](evidencias/sprint2/menus-20261222/AD-72.png), participation-ui.spec.ts, participation.test.js y lote simulado. | Verificada localmente. |
| AD-74 | Auditoría, decisiones, pruebas, matriz, fuentes LaTeX y capturas enlazadas. | [Informe de pruebas](PRUEBAS.md) y [contratos pendientes](AUDITORIA_INTERFACES_SPRINT2.md) | Para revisión humana. |

Las comprobaciones locales no acreditan revisión de un compañero, integración de estos cambios, aceptación de negocio ni ejecución remota de CI.


## Sprint 3 · Brenda · 22/12/2026

| HU / Jira | Requisito y criterio | Fuente | Evidencia y estado |
|---|---|---|---|
| HU-09 / AD-9 | Nota y observación del instructor asignado, CA-09-1..3 | [TrainingParticipation](../src/TrainingParticipation.tsx), [reglas](../src/results.ts) | Registro y consulta simulados |
| HU-10 / AD-10 | Emisión por inscripción, CA-10-1..3 | [ResultPanel](../src/ResultPanel.tsx) | Constancia simulada, elegibilidad pendiente |
| HU-12 / AD-12 | Alcance propio, cero y pendiente, CA-12-1..3 | [OwnPage](../src/ParticipationPages.tsx) | Inscripción real y resultado simulado |
| HU-18 / AD-18 | PDF asociado, CA-18-1..3 | [resultsApi](../src/resultsApi.ts) | Descarga simulada, autorización real pendiente |
| HU-26 / AD-46 | Aviso de programación, CA-26-1..3 | [Notifications](../src/Notifications.tsx) | Agenda real limitada, ventana y entrega pendientes |

[RNF y pruebas por historia](MATRIZ_UNITARIAS_SPRINT3_BRENDA.md) · [Contratos](CONTRATOS_API_BRENDA_SPRINT3.md) · [Auditoría y pendientes de Sprint 2](AUDITORIA_INTERFACES_SPRINT3_BRENDA.md). Sin cierre de historias.

# Ampliación de trazabilidad Sprint 3 — 22/12/2026

Esta tabla actualiza el estado técnico de las historias indicadas; los registros
anteriores conservan su fecha. Integrado en `dev/franshesco` con el trabajo del equipo en `f22b18e`. La revisión humana y la validación de supuestos siguen pendientes.

| HU / tarea | Código vigente | Verificación |
|---|---|---|
| HU-09 | `learning-service.js::evaluate`, `learning-validation.js`, tabla evaluations | `tests/sprint3-learning.test.js`, caso HU-09/12 y autorización |
| HU-10 | `learning-service.js::issueCertificate`, `certificate-pdf.js`, tabla certificates | umbrales, simultaneidad, unicidad, PDF y datos históricos |
| HU-12 | `learning-service.js::list/result/history`, `learning-policy.js`, `src/Learning.tsx` y `src/ResultPanel.tsx` | privacidad, pendientes/ceros, paginación y recorrido UI |
| HU-18 | `learning-service.js::download`, `routes/learning.js` | titular/ajeno/anulado, bytes estables, descarga real de navegador |
| HU-26 | `reminder-service.js`, eventos, notificaciones, `server/index.js` | 24 h, destinatarios, reintentos, reprogramación y cancelación |
| Dependencias HU-06/08 | `enrollment-service.js`, `attendance-service.js` y `participation.js` | cupos, lote atómico, estados y permisos |
| CI/CD | `.github/workflows/ci.yml`, `render.yaml`, `scripts/verify-deployment.mjs` | pruebas y compilación en PostgreSQL aislado, verificaciones remotas por commit |

Contrato detallado y comprobaciones manuales: [entrega Sprint 3](franshesco/SPRINT_3_ENTREGA.md).

## Sprint 3 · Daniela (Fase 1 · 23/12/2026)

Estado técnico real en la rama `feature/daniela-refactor-capacitaciones` sobre base `ab49eb8`. No implica cierre en Jira ni revisión humana; se diferencia explícitamente lo implementado (real), lo parcial y lo simulado/pendiente.

| HU | Alcance | Código vigente | Verificación | Estado real |
|---|---|---|---|---|
| HU-13 | Historial de capacitación con filtros inclusivos `from`/`to` | `server/routes/learning.js`, `server/services/learning-service.js`, `server/repositories/learning-repository.js`, `server/validation/learning-validation.js`, `src/DanielaSprint3.tsx` (`HistoryPage`) | `tests/daniela-reports.test.js`, `tests/daniela-reports-integration.test.js`, `tests/daniela-sprint3-ui.spec.ts` (real), `tests/daniela-fase1-responsive.spec.ts` | **Real** (observación UX: selección de trabajador ajeno por ID numérico) |
| HU-14 | Reportes consolidados por estado con paginación SQL y exportación CSV | `server/routes/trainings.js`, `server/validation/report-validation.js`, `server/repositories/report-repository.js`, `server/services/report-service.js`, `server/services/daniela-reports.js` (reexport compatible), `src/danielaReportCsv.ts`, `src/DanielaSprint3.tsx` (`ReportsPage`) | `tests/daniela-reports.test.js` (unitaria), `tests/daniela-report-export.test.js` (CSV), `tests/daniela-reports-integration.test.js` (PostgreSQL real aislado), `tests/daniela-sprint3-ui.spec.ts` (real), `tests/daniela-fase1-responsive.spec.ts` | **Real** (métricas adicionales de asistencia/cobertura pendientes de PO) |
| HU-23 | Trabajadores pendientes de capacitación obligatoria (reglas provisionales: población activa, obligatoriedad por sede/área, fin en `from..to`, aprobación >=80 % asistencia y >=14 nota sin certificado) | `server/migrations/postgresql/007_areas_workers_and_mandatory.sql`, `server/validation/report-validation.js`, `server/repositories/report-repository.js`, `server/services/report-service.js`, `server/routes/trainings.js`, `src/DanielaSprint3.tsx` (`PendingPage`) | `tests/daniela-hu23-pending.test.js` (unitaria + PostgreSQL real: población activa, sede/área, aprobación sin certificado, paginación SQL, `end_date`, RLS), `tests/daniela-sprint3-ui.spec.ts` (real sin mocks) | **Real en local (reglas provisionales)** (pendiente aprobación del PO sobre población/obligatoriedad/vigencia/exenciones y coordinación con HU-22) |
| HU-25 | Capacitaciones por sede explícita mediante relación N:M (`sites` y `training_sites`), selector múltiple, detalle y reporte paginado | `server/migrations/postgresql/006_sites_and_training_sites.sql`, `server/validation/site-validation.js`, `server/repositories/site-repository.js`, `server/services/site-service.js`, `server/routes/sites.js`, `server/services/training-service.js`, `src/TrainingForm.tsx`, `src/Trainings.tsx`, `src/DanielaSprint3.tsx` (`SiteTrainingPage`) | `tests/daniela-hu25-sites.test.js` (unitaria + PostgreSQL real: 1 sede, multisede, virtual, inexistente, inactiva, duplicados, permisos, paginación SQL, traslado, históricos, `PUT` sin `site_ids`, HU-27, rollback, RLS), `tests/daniela-sprint3-ui.spec.ts` (real), `tests/daniela-fase3-hu25-ui.spec.ts` | **Real en local** (pendiente aprobación de equipo sobre catálogo compartido/numeración `006`, obligatoriedad por modalidad del PO y CRUD administrativo de sedes en HU-22; alcance por rol, sin aislamiento por sede) |
| HU-27 | Reprogramación con motivo obligatorio (1–500 chars provisional) e historial persistente en `training_reschedules` | `server/migrations/postgresql/005_training_reschedules.sql`, `server/routes/trainings.js`, `server/validation/training-validation.js`, `server/repositories/training-reschedule-repository.js`, `server/services/training-service.js`, `src/DanielaSprint3.tsx` (`ReschedulePage`, `RescheduleHistoryModal`) | `tests/daniela-hu27-reschedules.test.js` (unitaria + PostgreSQL real: motivo, historial, concurrencia, rollback, RLS, bisiestos, certificados), `tests/daniela-reports-integration.test.js`, `tests/daniela-sprint3-ui.spec.ts`, `tests/daniela-fase2-hu27-ui.spec.ts` | **Real en local** (pendiente revisión del equipo sobre límite de 500 chars y acción `audit_log` antes de integrar en Supabase/Render) |

Evidencias visuales de Fase 1: [estado y 12 capturas](evidencias/sprint3/daniela/ESTADO.md).
