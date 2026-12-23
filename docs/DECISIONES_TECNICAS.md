# Registro de decisiones técnicas

## ADR-SP2-2026-12-19 — Completar la integración del Sprint 2

**Decisión:** completar las pantallas pendientes y participación real sobre
PostgreSQL, conservando Express como frontera de autorización. El usuario
amplió el encargo al pedir terminar los pendientes; se registra la instrucción,
sin inventar coordinación ni revisión de los compañeros.

**Alternativas:** mantener sólo contratos de participación dejaba cupos y
sesiones sin un flujo utilizable; duplicar participantes/instructores como
identidades separadas produciría inconsistencias con login y roles; conectar
React directamente a Supabase cambiaría el modelo de permisos existente.
Se reutilizan usuarios/roles y el servicio restringido de perfiles, y se añade
una migración aditiva para asistencia sin cambiar las versiones 001/002.

**Justificación e impacto:** inscripción, cancelación/reactivación y asistencia
usan transacciones y bloqueo del padre; el instructor actúa sólo por asignación
y el participante sólo consulta datos propios. La identidad de inscripción se
conserva al reactivar, incluidas marcas anteriores: regla provisional para
validación del cliente. La pantalla confirma lotes de hasta 100 registros por
página para respetar el límite HTTP sin dividir silenciosamente una transacción.
No registrar no equivale a ausente; no existe borrado implícito de marcas.

**Límites:** las 28 HU no se convierten en alcance comprometido. Cuenta/proyecto
Supabase y administrador real requieren los datos privados que aportará el
equipo. `db:verify` ofrece un diagnóstico de sólo lectura, sin credenciales en
salida. Revisión humana, CI remota e integración no se sustituyen con pruebas
locales. Evidencia y contrato: [CIERRE_SPRINT_2.md](CIERRE_SPRINT_2.md),
[API_PARTICIPACION.md](API_PARTICIPACION.md).

Fecha de elaboración: 2026-11-12, America/Lima. Las decisiones de implementación corresponden al incremento local autorizado en esta sesión; las reglas de negocio provisionales requieren validación. No equivalen a aprobaciones humanas ni a decisiones verificadas en Jira.

## ADR-001 — Conservar el contrato y construir una base nueva

- **Fecha:** 2026-11-12.
- **Problema:** el clon `cf6e720` solo contiene documentos; las guías mencionan código de otra carpeta que no existe en este árbol ni en las referencias remotas inspeccionadas.
- **Alternativas:** afirmar que el código descrito está disponible; sustituir todos los documentos; conservar antecedentes y construir el primer incremento siguiendo el contrato real.
- **Decisión:** conservar archivos existentes y usar `IMPLEMENTATION_CONTRACT.md` como orientación. Registrar las diferencias entre el contrato completo y el subconjunto V1.
- **Justificación:** evita perder el trabajo documental o inventar funcionalidad previa.
- **Ventajas:** trazabilidad honesta y contratos aprovechables.
- **Limitaciones:** habrá capacidades descritas en el contrato que aún no tengan endpoint.
- **Impacto:** documentación de alcance explícita; HU restantes quedan como candidatas, no terminadas.

## ADR-002 — JavaScript ESM en API y TypeScript en interfaz

- **Fecha:** 2026-11-12.
- **Problema:** se necesita código ejecutable y comprensible en Node 24 sin una cadena de herramientas innecesaria.
- **Alternativas:** TypeScript en ambas capas; JavaScript en ambas; JavaScript ESM en API y TypeScript en React.
- **Decisión:** API JavaScript ESM conforme a los nombres `.js` del contrato; interfaz TypeScript.
- **Justificación:** el contrato existente usa módulos backend `.js`; Node puede ejecutarlos directamente y Zod valida entradas en ejecución.
- **Ventajas:** scripts sencillos y contratos de interfaz tipados.
- **Limitaciones:** JavaScript backend no ofrece la misma comprobación estática que TypeScript; las pruebas y la validación no reemplazan todos los beneficios del tipado.
- **Impacto:** no se anuncia que todo el proyecto usa TypeScript; una migración posterior debe responder a problemas observados.

## ADR-003 — React, Vite y Express 5

- **Fecha:** 2026-11-12.
- **Problema:** construir formularios conectados con una API y mantener separación de responsabilidades.
- **Alternativas:** HTML con renderizado de servidor; React/Vite + Express; introducir un framework full stack nuevo.
- **Decisión:** React + TypeScript + Vite y Node 24 + Express 5.
- **Justificación:** coincide con el contrato y la propuesta del usuario. [Express 5](https://expressjs.com/en/guide/migrating-5/) y [Vite](https://vite.dev/guide/) documentan sus requisitos de Node; el entorno ofrece Node 24.16.0.
- **Ventajas:** ecosistema conocido, interfaz modular y API testeable por separado.
- **Limitaciones:** dos procesos durante desarrollo y necesidad de mantener contrato JSON.
- **Impacto:** Vite redirige `/api` al servidor local; en la compilación la API sirve los recursos bajo la misma procedencia. Versiones exactas fijadas en el lockfile del incremento.

## ADR-004 — SQLite para el incremento local

- **Fecha:** 2026-11-12.
- **Problema:** el usuario necesita persistencia reproducible y las guías contienen tanto SQLite como una intención de PostgreSQL/Supabase, sin migración existente.
- **Alternativas:** instalar y configurar PostgreSQL ahora; depender de una cuenta externa; usar `node:sqlite` del contrato como base local y decidir la migración después.
- **Decisión:** SQLite con migraciones SQL transaccionales, claves foráneas y WAL para V1. El catálogo inicial se inserta solo al aplicar `001_initial.sql`; las reaperturas o migraciones posteriores conservan personalizaciones. PostgreSQL permanece como objetivo candidato sujeto a validación, no se declara descartado ni implementado.
- **Justificación:** se comprobó `DatabaseSync` con el Node instalado; no requiere cuentas ni un servicio adicional para demostrar el flujo completo.
- **Ventajas:** arranque simple, archivo duradero, pruebas en memoria y transacciones.
- **Limitaciones:** escrituras serializadas, SQL específico y archivo que debe respaldarse; no usar disco efímero en hosting.
- **Impacto:** una futura migración debe adaptar consultas y transacciones, ejecutar pruebas en PostgreSQL y documentar resultados. No se simula una conexión Supabase.

## ADR-005 — Monolito modular y servicios de aplicación

- **Fecha:** 2026-11-12.
- **Problema:** evitar lógica de negocio dentro de componentes visuales o controladores extensos.
- **Alternativas:** un archivo único; servicios distribuidos; capas y módulos dentro de un proceso.
- **Decisión:** rutas HTTP, servicios de usuario/capacitación y módulo de persistencia con conexión inyectada.
- **Justificación:** alta cohesión y bajo acoplamiento con una cantidad de abstracciones razonable para cuatro estudiantes.
- **Ventajas:** pruebas aisladas, reglas centrales y despliegue sencillo.
- **Limitaciones:** los servicios aún conocen SQL; cambiar el motor exige trabajo real.
- **Impacto:** no crear repositorios genéricos o clases por cada tabla sin un consumidor y una necesidad comprobada.

## ADR-006 — Sesiones opacas, hashing y autorización en servidor

- **Fecha:** 2026-11-12.
- **Problema:** iniciar sesión sin guardar contraseñas en texto ni confiar en roles elegidos por el navegador.
- **Alternativas:** token persistido en localStorage; JWT con permisos embebidos; cookie HttpOnly y sesión de servidor.
- **Decisión:** contraseñas `scrypt` con sal; cookie opaca `sgc_session`; hash de token y vencimiento de ocho horas en base; CSRF en mutaciones; permisos actuales consultados en servidor. Desactivación y cambio de contraseña revocan sesiones. Limitador por IP de diez intentos de login en quince minutos, incluidos los correctos y sin reiniciar contador al acertar.
- **Justificación:** el contrato prevé esta sesión y permite revocar acceso o cambiar roles sin esperar a que expire un JWT con privilegios antiguos.
- **Ventajas:** token inaccesible a JavaScript y revocación explícita.
- **Limitaciones:** se requiere almacenamiento de sesiones, TLS y cookie Secure al desplegar; CSRF y XSS necesitan controles específicos.
- **Impacto:** `.env.example` no contiene secretos; no se exponen hashes o tokens en respuestas de usuario, auditoría o documentación de evidencia. Véanse [crypto de Node](https://nodejs.org/docs/latest-v24.x/api/crypto.html) y [CSRF de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

## ADR-007 — Roles fijos con permisos editables protegidos

- **Fecha:** 2026-11-12.
- **Problema:** HU-02 necesita permisos verificables sin permitir que un coordinador se convierta en administrador.
- **Alternativas:** campo de texto libre `rol`; roles fijos sin capacidades; catálogo RBAC con asignaciones y protecciones.
- **Decisión:** seis roles del contrato, tablas de asignación y permisos; rol administrador protegido y conservación de administración activa. La asignación de roles requiere `roles.manage`. Un delegado con solo `users.manage` crea exclusivamente participantes y no edita cuentas con `users.manage` o `roles.manage`.
- **Justificación:** diferencia identidad, rol y autorización; permite consultar y probar cada permiso.
- **Ventajas:** mínimo privilegio y cambios centralizados.
- **Limitaciones:** la matriz inicial requiere revisión del cliente; el catálogo contiene capacidades aún sin módulo.
- **Impacto:** backend filtra tanto acciones como datos; la UI no es la barrera de seguridad. `people.manage` solo habilita selectores/listas filtradas y reducidas en V1, no mutaciones de instructores o participantes.

## ADR-008 — Validación Zod y errores JSON uniformes

- **Fecha:** 2026-11-12.
- **Problema:** entradas inválidas pueden llegar directamente a la API y los mensajes deben ser comprensibles.
- **Alternativas:** validar solo en formularios; repetir comprobaciones ad hoc en cada ruta; esquemas de entrada con reglas de servicio y restricciones SQL.
- **Decisión:** Zod con localización en español para forma y límites, servicios para reglas del caso de uso, SQL para integridad persistente; errores `{error:{message,fields?}}`.
- **Justificación:** cada capa protege una responsabilidad distinta; un correo duplicado no es el mismo problema que un JSON inválido.
- **Ventajas:** respuestas consistentes y casos negativos comprobables.
- **Limitaciones:** los mensajes deben mantenerse en español; el frontend no puede suponer que todos los errores son de campos.
- **Impacto:** respuestas apropiadas 400/401/403/404/409/422; no devolver trazas SQL al cliente.

## ADR-009 — Grafo explícito de estados, regla provisional

- **Fecha:** 2026-11-12.
- **Problema:** editar un registro no debe permitir saltos arbitrarios a finalizada ni cambios posteriores al cierre.
- **Alternativas:** permitir cualquier estado; fechas calculan todo automáticamente; grafo central de transiciones.
- **Decisión:** mapa de transiciones descrito en `ARQUITECTURA.md`; crear solo planificada/programada; finales inmutables.
- **Justificación:** permite comprobar límites y evita estados contradictorios durante la demostración.
- **Ventajas:** una regla localizada y pruebas de transiciones válidas e inválidas.
- **Limitaciones:** requiere validación cliente; reapertura y corrección histórica todavía no se resuelven.
- **Impacto:** no se afirma que State con clases esté aplicado ni que las reglas estén aprobadas por Paz Sur.

## ADR-010 — Pruebas HTTP y base aislada

- **Fecha:** 2026-11-12.
- **Problema:** demostrar persistencia, autorización y errores sin usar datos de la empresa.
- **Alternativas:** solo inspección visual; mocks de todos los componentes; API real con SQLite aislada.
- **Decisión:** Node Test Runner y Supertest con bases en memoria o temporales propias; comprobar reapertura, rollback y migraciones incrementales. Se añade Playwright para automatizar navegador Chrome con una base E2E aislada; sus resultados se registran por separado de la API.
- **Justificación:** prueba el contrato de extremo HTTP a SQL sin tocar la base de demostración.
- **Ventajas:** regresión repetible y cobertura de casos válidos, inválidos y límites.
- **Limitaciones:** no sustituye pruebas de navegador ni evaluación de carga/seguridad profesional.
- **Impacto:** registrar comandos y resultados reales; CI solo se considera ejecutada si existe un resultado verificable. El informe no declara pruebas aprobadas anticipadamente.

## ADR-011 — Rama local y revisión humana pendiente

- **Fecha:** 2026-11-12.
- **Problema:** hay ramas de integrantes y el usuario prohíbe publicar o integrar sin autorización.
- **Alternativas:** editar main; reemplazar ramas; rama de funcionalidad desde la base inspeccionada.
- **Decisión:** `feature/v1-base-funcional` desde `main` en `cf6e720`; respetar `origin/AD-1-registro-usuarios`, `origin/BrendaPro` y `origin/feature/brenda-mayhuire`. No ejecutar commit, push, merge ni tags en esta entrega sin autorización aplicable.
- **Justificación:** mantiene los cambios revisables sin atribuir trabajo a otros integrantes.
- **Ventajas:** diff claro y preservación del historial existente.
- **Limitaciones:** la integración y revisión del equipo quedan pendientes.
- **Impacto:** ramas por historia o tarea pequeña, PR con aceptación y evidencia; un incremento probado localmente todavía no cumple la DoD que exige revisión e integración.

## ADR-012 — Desarrollo iterativo con coordinación propuesta

- **Fecha:** 2026-11-12.
- **Problema:** las 28 HU son alcance candidato y no existen reglas completas validadas ni capacidad histórica comprobada.
- **Alternativas:** plan predictivo cerrado; implementar todo antes de demostrar; incrementos de dos semanas con revisión de prioridades.
- **Decisión:** propuesta Scrum para coordinación, Kanban para flujo y límites WIP, prácticas XP útiles para pruebas y refactorización.
- **Justificación:** entregar y revisar el flujo mínimo reduce incertidumbre antes de ampliar el modelo.
- **Ventajas:** objetivos verificables, visibilidad de bloqueos y posibilidad de adaptar alcance.
- **Limitaciones:** redactar un proceso no demuestra que ocurrieron Sprint Planning, Daily o Retrospective; tampoco demuestra TDD o programación en pareja.
- **Impacto:** separar propuestas de evidencia ejecutada, mantener estimaciones históricas de Jira intactas y registrar revisión humana real. Fuentes: [Scrum Guide](https://scrumguides.org/scrum-guide.html), [Kanban Guide](https://kanbanguides.org/the-kanban-guide/2025.5/) y [XP, Agile Alliance](https://agilealliance.org/glossary/xp/).

## ADR-013 — Evaluar patrones sin imponerlos

- **Fecha:** 2026-11-12.
- **Problema:** el curso estudia Strategy y Adapter, pero V1 no posee múltiples algoritmos ni un proveedor externo real.
- **Alternativas:** añadir clases sin consumidores; posponer todo diseño; evaluar y registrar condiciones de uso.
- **Decisión:** no introducir Strategy/Adapter artificiales. Reconsiderar Strategy ante políticas distintas de evaluación; Adapter al integrar un servicio externo o un segundo motor con diferencias reales.
- **Justificación:** un patrón debe reducir un problema observado.
- **Ventajas:** menos indirección y explicación académica defendible.
- **Limitaciones:** no ofrece una demostración ficticia de patrones en V1.
- **Impacto:** futuras refactorizaciones necesitan problema, referencia anterior real, cambio, regresión y resultado. No se conserva un defecto para tener algo que refactorizar.

## ADR-014 — Informe LaTeX continuo y evidencia verificable

- **Fecha:** 2026-11-12.
- **Problema:** el proyecto requiere memoria académica y el primer diagnóstico no encontró un compilador LaTeX; una comprobación posterior localizó MiKTeX. El intento real de XeLaTeX falló por ausencia de `xelatex.fmt` y no pudo completar la creación de ese formato, con la unidad del perfil sin espacio disponible.
- **Alternativas:** inventar un PDF compilado; entregar solo Markdown; mantener fuentes LaTeX y registrar la limitación de compilación.
- **Decisión:** informe con capítulos, bibliografía, bitácora, fuentes de diagramas y fragmentos importados de archivos reales; comandos de compilación local/Overleaf. Se conserva compatibilidad pdfLaTeX como alternativa y su resultado debe registrarse según ejecución real. No se declara un PDF generado mientras no exista comprobación.
- **Justificación:** documentación y código pueden revisarse conjuntamente sin falsear resultados.
- **Ventajas:** el informe referencia implementaciones existentes y deja preparado el escudo sin inventarlo.
- **Limitaciones:** validación visual del PDF pendiente si no se dispone de XeLaTeX; nombres de facultad/escuela y apellidos faltantes deben confirmar los estudiantes.
- **Impacto:** después de cambios importantes actualizar capítulos, bitácora y evidencia; no publicar datos privados ni atribuir revisiones inexistentes.

## ADR-015 — Separar la presentación y el guardado de capacitaciones

- **Fecha:** 2026-11-18 (America/Lima).
- **Problema:** en `daniela-base-v1`, el formulario coordinaba la edición de campos, la validación y la petición HTTP. También aplicaba la comparación de horas solo cuando coincidían las fechas.
- **Alternativas:** corregir el condicional dentro de la página, extraer el formulario compartido o crear formularios independientes para alta y edición.
- **Decisión:** extraer un formulario compartido con una función tipada de guardado y un módulo de valores, validación y conversión. Mostrar los errores de la API junto a sus campos.
- **Justificación:** el alta y la edición comparten datos de entrada. El módulo de validación se puede revisar sin depender de React ni del transporte, y la página puede coordinar el guardado y la actualización de la lista.
- **Limitaciones e impacto:** la comprobación anticipada del horario diario se aplica a ambas historias. La API conserva la validación definitiva. La revisión de transiciones y de instructores inactivos corresponde a la siguiente refactorización de HU-04.

## ADR-016 — Cargar el detalle vigente al editar una capacitación

- **Fecha:** 2026-11-18 (America/Lima).
- **Problema:** en el commit 0647086, la edición copiaba la fila del listado y podía reenviar datos anteriores en un PUT completo. El catálogo mostraba la asignación inactiva como opción normal, aunque la API la rechazaba.
- **Alternativas:** reutilizar la fila del listado o consultar el detalle por ID al abrir. Consultar también las transiciones desde la API requeriría ampliar un contrato que actualmente solo expone los estados.
- **Decisión:** cargar el detalle por ID antes de abrir los campos, comprobar si admite edición y centralizar las opciones de estado del frontend en `trainingForm.ts`. Distinguir una asignación no elegible de un catálogo sin verificar. Ante un conflicto de estado, conservar el borrador y ofrecer una consulta del detalle vigente.
- **Principio:** responsabilidad única. `TrainingEditor` coordina la lectura y comprueba si puede abrir el formulario, `trainingForm.ts` mantiene las opciones de estado y `TrainingForm` conserva el borrador y muestra su validación.
- **Límites:** el servidor conserva las reglas y los permisos existentes. El nuevo GET reduce la antigüedad de los datos al abrir. El PUT completo carece de control de versión, por lo que todavía puede sobrescribir cambios posteriores si el servidor acepta la actualización. Roles con `trainings.manage` sin permisos de catálogo pueden guardar una asignación sin verificar si el servidor la acepta, o retirarla explícitamente.
## ADR-017 — Separar validación y persistencia de capacitaciones

- **Fecha:** 2026-11-17, America/Lima. HU-04 y soporte HU-03.
- **Referencia real:** `eb004641b114d8c71f86af08b05f0f9e073baf73`, versión funcional conservada; rama de trabajo `feature/adel-refactor-backend` desde `main`.
- **Problema:** `server/services/training-service.js` reúne esquemas Zod, construcción de consultas, SQL de escritura, alcance de lectura, transiciones y coordinación transaccional. Las rutas ya delegan y autorizan correctamente; no se inventa un controlador monolítico previo.
- **Alternativas:** mantener todas las responsabilidades en el servicio; extraer módulos concretos; introducir repositorio genérico e interfaces para varios motores sin otro consumidor.
- **Decisión:** `server/validation/training-validation.js` exporta `parseTrainingInput` y `parseTrainingQuery`; `server/repositories/training-repository.js` contiene SQL parametrizado; el servicio conserva políticas de alcance, reglas, transacción y auditoría.
- **Justificación:** responsabilidad única y cohesión resuelven una concentración observable sin añadir dependencias, clases vacías ni abstracciones para tecnologías futuras. `isActiveInstructor` consulta la condición requerida sin hidratar todo el usuario.
- **Ventajas:** reglas y consultas pueden revisarse por separado; se conserva la firma pública del servicio, POST/GET/PUT y el contrato JSON del frontend. El servicio mantiene el límite atómico de capacitación y auditoría.
- **Limitaciones:** el repositorio sigue siendo específico de SQLite y recibe fragmentos de alcance definidos internamente por el servicio; no admite texto SQL del cliente ni promete portabilidad automática a PostgreSQL.
- **Impacto y verificación:** no se requiere modificar `src/Trainings.tsx`. Regresión inicial 28/28; `npm.cmd run check` después de refactorizar: 68/68, TypeScript y Vite correctos. Fuentes, antes/después y límites en [contribución de Adel](adel/REFACTOR_BACKEND.md). Revisión humana e integración pendientes de acreditar.

## ADR-018 — Integridad temporal incremental sin reemplazar SQLite

- **Fecha:** 2026-11-17, America/Lima. HU-03/HU-04; tarea técnica de integridad.
- **Problema demostrado:** `001_initial.sql` sólo compara fechas y horas como texto. Un INSERT directo en una base ficticia en memoria aceptó `2027-02-30` y horas `25:00`/`26:00`, aunque Zod ya las rechazaba en la API.
- **Alternativas:** confiar sólo en el servicio; reconstruir `trainings` con restricciones nuevas; añadir triggers mediante una migración incremental.
- **Decisión:** `002_training_dates.sql` comprueba primero los datos históricos con una tabla temporal y crea `trainings_validate_dates_insert` y `trainings_validate_dates_update`. Valida formato ISO, existencia del día y horario `HH:mm`; conserva los CHECK de orden temporal existentes. No modifica 001, el motor, los IDs, las filas o sus relaciones.
- **Justificación:** protege también escrituras directas sin reconstruir tablas ni arriesgar referencias. Si hay históricos inválidos, la transacción de migración aborta sin modificarlos ni registrar 002; la corrección exige una decisión explícita.
- **Ventajas:** preservación de datos y reversión pequeña y comprobable. La migración se aplica sólo una vez al abrir cada base y mantiene personalizaciones de roles/permisos.
- **Limitaciones:** las mismas invariantes se expresan con Zod y SQLite por responsabilidades diferentes; deben mantenerse equivalentes. El preflight puede detener la apertura de una base con históricos inválidos. No se ejecutó esta migración contra la base de trabajo del usuario.
- **Reversión:** con escritores detenidos y respaldo consistente, ejecutar en la conexión correcta `BEGIN IMMEDIATE`, eliminar ambos triggers, eliminar únicamente `version='002_training_dates.sql'` de `schema_migrations` y `COMMIT`; ante error, `ROLLBACK`. No se borran filas. El código actual reaplica 002 al reabrir, por lo que una reversión operativa requiere usar el código anterior. SQL completo en [procedimiento](adel/REFACTOR_BACKEND.md#7-ejecución-y-migración).
- **Verificación:** `node --test --test-concurrency=1 tests/training-migration.test.js tests/persistence.test.js`: 8/8, código 0. Incluye datos/IDs/auditoría/personalizaciones/FK, formatos y calendarios inválidos, históricos inválidos sin pérdida, reversión fallida atómica y reversión/reaplicación. Sólo bases ficticias aisladas.

## ADR-019 — Reevaluación de State en la segunda etapa

- **Fecha:** 2026-11-17, America/Lima. HU-04; complementa ADR-009 y ADR-013.
- **Problema:** comprobar transiciones autorizadas y rechazar ediciones de capacitaciones finalizadas/canceladas. La referencia `eb00464` ya utiliza `TRANSITIONS` y guardas en el servicio.
- **Alternativas:** State con una clase por estado; condicionales repetidos; conservar un mapa pequeño y las comprobaciones centrales.
- **Decisión:** conservar `TRANSITIONS` en `server/constants.js`, el límite de alta en `createTraining` y las guardas de `updateTraining`. No introducir State con clases.
- **Justificación:** cinco estados y un grafo reducido no presentan comportamientos extensos distintos por estado. Una jerarquía añadiría delegación y archivos sin reducir una complejidad existente.
- **Ejemplo:** `planificada → programada → en_curso → finalizada` es válido; `planificada → finalizada` devuelve 409. `finalizada` y `cancelada` rechazan también ediciones que conservan su estado.
- **Ventajas:** lectura directa y matriz de pruebas exhaustiva. **Limitaciones:** reconsiderar si futuras reglas confirmadas de cierre, inscripción o certificación introducen comportamientos complejos; no se anticipan esas funciones en este incremento.
- **Impacto y verificación:** `tests/trainings.test.js` comprueba los 25 pares de los cinco estados con expectativas explícitas, sin copiar el mapa de producción. El grafo y el bloqueo terminal siguen siendo supuestos pendientes de validación por Paz Sur, no reglas aprobadas por el cliente.

## ADR-020 — Retirar entorno y bases locales del índice conservando los archivos

- **Fecha:** 2026-11-17, America/Lima. Tarea técnica de seguridad y conservación del trabajo local.
- **Problema observado sin leer contenidos:** `.env`, `data/paz-sur.sqlite`, su WAL y su SHM ya estaban rastreados en `eb00464` a pesar de `.gitignore`. El árbol inicial tenía modificaciones locales WAL/SHM. Ignorar una ruta no deja de rastrear archivos previamente incorporados.
- **Alternativas:** dejar los archivos rastreados; borrarlos del disco; retirarlos sólo del índice; reescribir el historial remoto.
- **Decisión ejecutada:** retirar los cuatro archivos del índice con `git rm --cached`, manteniéndolos en disco y conservando sus cambios. Commit real **`63cdbd9`**, `chore(security): excluir entorno y bases locales del seguimiento`. Se verificó que los archivos locales seguían presentes; no se leyeron contraseñas, tokens ni datos de la base.
- **Justificación:** evita incorporarlos a los nuevos árboles y preserva el entorno del usuario sin comandos destructivos, cambio de identidad, fuerza ni reescritura de historia.
- **Ventajas:** los cambios posteriores de entorno y SQLite quedan locales conforme a `.gitignore`. No se incluyen contenidos sensibles en documentación ni pruebas.
- **Limitaciones:** los commits anteriores y su copia remota siguen conteniendo los archivos históricos; desindexar no sanea ni elimina ese historial y no permite afirmar que las credenciales históricas eran ficticias, válidas o revocadas. Esta etapa no inspeccionó su contenido ni reescribió historia.
- **Impacto:** nuevos clones deben configurar `.env` localmente a partir de `.env.example` y generar su base con las migraciones/semilla. La operación se limita a seguimiento Git; no aplica migraciones ni elimina bases existentes.

## ADR-021 — Arranque conjunto local y destino coherente de la API

- **Fecha:** 2026-11-17, America/Lima. Tarea técnica RNF-06/07/10; soporte transversal de HU-01/02/03/04/16. Solicitud: hacer funcionar los componentes juntos.
- **Problema:** `npm start` requiere una compilación previa; en desarrollo Vite fijaba el proxy en 3001, mientras Express aceptaba otro `PORT` de `.env`. El archivo de ejemplo también contenía un valor de contraseña que no cumplía el mínimo de la semilla.
- **Alternativas:** ajustar manualmente el proxy y ejecutar comandos separados; añadir otro servicio/orquestador; reutilizar Express y la compilación existente con un script npm.
- **Decisión:** `npm.cmd run local` ejecuta build y start, sirviendo interfaz y `/api` desde el mismo proceso. Vite lee exclusivamente `.env` mediante `parseEnv` nativo, con prioridad del entorno del proceso, igual que el backend; valida el puerto y convierte listeners comodín a loopback para el proxy. `.env.example` deja la contraseña vacía para que se configure localmente; `.env` existente no se modifica.
- **Justificación:** resuelve fallos de ejecución concretos sin dependencias nuevas, cambios de contratos, mezcla de ramas ni sustitución del almacenamiento.
- **Ventajas:** una dirección para web/API, cookies de misma procedencia y configuración consistente en desarrollo; siete pruebas aisladas cubren precedencia, archivos por modo, valores vacíos, puertos, IPv6 y ausencia de secretos en la configuración cliente.
- **Operación:** antes de arrancar sobre la base existente se creó un respaldo consistente con `backup` de `node:sqlite` en `.verification/backups/`. El arranque abre la base y aplica migraciones pendientes; no reinicializa datos, repite la semilla ni cambia contraseñas.
- **Limitaciones:** se requieren dependencias instaladas y una cuenta preparada; `local` mantiene un proceso en ejecución y no es un despliegue. No fusiona aportes de otras ramas. Las pruebas de negocio continúan usando bases ficticias aisladas.

## ADR-020 — Refactorización de identidad con puertos inyectados

- **Fecha:** 18/11/2026, America/Lima. HU-01/02/16; referencia integrada `punto-inicio-fran`, `98f8d5a`.
- **Problema:** usuarios y login mezclan validación, reglas y SQL; permisos comprobados antes de esperas de hashing; hidratación por persona en listados.
- **Alternativas:** conservar concentración; extraer responsabilidades concretas; introducir un framework o repositorio genérico para motores hipotéticos.
- **Decisión:** validadores, políticas, casos de uso y repositorios específicos. `composition.js` conecta reloj, hash, auditoría y transacción; fachadas conservan consumidores V1. Revalidación dentro de la transacción tras hashing, y comprobación de autorización dentro del servicio de roles.
- **Justificación:** SRP y DIP permiten probar negocio sin Express/SQLite; no se agregan dependencias ni interfaces vacías. Cuatro SELECT por página no vacía sustituyen 2+3N, medido con las dos versiones.
- **Límites:** repositorios siguen siendo SQLite; no implica migración automática, autorregistro o cambio de identificador. Se conservan sesiones, CSRF y reglas administrativas previas.
- **Verificación:** 95 pruebas backend y cinco escenarios Chrome aprobados, con bases ficticias aisladas; manifiestos, guion y fuentes anteriores en `docs/franshesco/`. El cierre posterior autorizado se identifica mediante `Punto final fran 1`; referencia y controles en `docs/franshesco/ENTREGA.md`. La revisión humana sigue pendiente.

## ADR-021 — Observer para avisos internos y eventos recuperables

- **Fecha:** 18/11/2026, America/Lima. HU-26 parcial y soporte HU-03/04.
- **Problema:** no existe consumidor de notificaciones; llamar directamente a un canal desde capacitaciones produciría acoplamiento y una ventana de pérdida entre guardar y avisar.
- **Alternativas:** llamada directa; Observer sólo en memoria; Observer con evento pendiente guardado transaccionalmente; broker/worker externo.
- **Decisión:** inyectar `events` en el servicio de Adel desde las rutas. Capacitación, auditoría y evento se guardan juntos. Después del commit, Observer llama al consumidor de avisos; avisos y procesado forman otra transacción. Fallos conservan el evento pendiente sin devolver error para un guardado confirmado. Migración aditiva 003 y unicidad evento/destinatario; reintento manual autorizado, hasta 50 eventos por llamada.
- **Justificación:** el consumidor real es una bandeja interna. Observer desacopla publicación y consumo; el registro durable (outbox) permite recuperación e idempotencia interna. No se confunden ambos conceptos.
- **Política provisional:** gestores activos con acceso global e instructor asignado con teaching.manage; lectura/marcado por propietario y alcance vigente. No difundir a participantes sin inscripciones implementadas. Pendiente de validación del cliente.
- **Límites:** síncrono, local, sin cron, worker, tiempo real, canales externos ni retención automática. No se garantiza entrega exactamente una vez para proveedores externos. La semilla y llamadas directas históricas sin puerto de eventos no notifican. No se completa HU-26 ni se cambia la evaluación de State de Adel.
- **Verificación:** evento/aviso al programar y modificar; ausencia ante validación/rollback; fallo del registro de evento revierte capacitación; fallo del observador revierte avisos parciales y conserva capacitación; reintento sin duplicado, reinicio, propiedad, CSRF, reasignación y revocación comprobados.

## 14/12/2026 · Sprint 2 de Brenda

- AD-6/8. Ante rutas propuestas se eligió una simulación optativa en Capacitaciones con ?demo=sprint2 para trainings.manage. Evita enviar solicitudes a rutas pendientes. El cupo único y la sesión son ficticios. Frente al escenario de duplicidad del Laboratorio 10 se adoptó provisionalmente la corrección entre solicitudes y el rechazo dentro del lote según el contrato de Franshesco. Confirmar con el equipo antes de integrar. La validación pura permite probar los cuerpos sin montar React. La API deberá volver a validar permisos, pertenencia, cupo y atomicidad.
- CI. Se amplía el flujo existente con Chromium instalado por Playwright en Ubuntu para evitar depender de Chrome del sistema. Localmente continúa Chrome. Aumentan descarga y tiempo de CI. Sin dependencias nuevas.
- Persistencia. La solicitud limita el cambio al frontend y pruebas. Frente a migrar ahora se conserva SQLite. Para evaluar PostgreSQL en una rama coordinada, ejecutar los mismos contratos en bases efímeras, revisar tipos de ID y fechas, unicidad por capacitación y persona, concurrencia del último cupo y rollback del lote. Exigir paridad de respuestas y una reversión ensayada antes de cambiar el motor. Sin cambios de SQL ni ejecución en PostgreSQL.

## 14/12/2026 · Decisiones posteriores a la auditoría de interfaces

1. AD-66 y AD-72. Se retiró la importación productiva del prototipo controlado por parámetro. Para conservar el escenario original, tests/demo-entry.tsx lo monta mediante Vite en memoria solo dentro de Playwright. La prueba comprueba primero que el parámetro ya no lo muestra. El resto utiliza intercepción HTTP por página. Esta solución evita una bandera de demostración en el producto y conserva la regresión.
2. AD-64 a AD-72. Se separaron reglas puras, tipos, vistas y transporte. La clase ApiError usa campos explícitos para que Node pueda importar el cliente TypeScript sin transformar propiedades de parámetros. Los servicios validan la respuesta antes de confirmar. La opción de confirmar de forma optimista podía presentar un alta que la API rechazó.
3. AD-64 y AD-66. Las tablas usan paginación. Los selectores y nóminas consultan todas las páginas y cancelan consultas obsoletas al cambiar de contexto. Reduce el riesgo de omitir duplicados más allá de la primera página y evita mezclar áreas de distintas sedes. Para catálogos grandes conviene acordar búsqueda remota con el backend.
4. AD-72. Se envían solo cambios. La corrección requiere que el ID retornado permanezca estable. La validación del cliente evita duplicados en el lote. La transacción y autorización pertenecen al backend. No se dividen automáticamente lotes mayores a 64 KiB porque varias solicitudes no garantizan atomicidad conjunta.
5. AD-73. Se mantienen las modificaciones anteriores de ci.yml y playwright.config.ts separadas para revisión con Franshesco. No hubo cambios adicionales en esos archivos. No se alteró el servidor de pruebas. Se conservó la versión mínima de Node y se comprobó el incremento con una copia portátil 24.16.0.
6. AD-74. Se conserva SQLite de prueba. Una migración posterior a PostgreSQL exige comparar en bases aisladas GET propios y ajenos, los tipos JSON de ID, fechas sin desfase, catálogos paginados, la unicidad de la inscripción, el último cupo concurrente, la identidad de una corrección y la reversión de un lote erróneo. Ninguna prueba unitaria nueva necesita SQL.

## ADR-S2-ADEL-01 — Continuar sobre main integrado sin sustituir aportes

- Fecha: 13/12/2026, America/Lima; AD76 y siete subtareas del encargo actual.
- Hechos: árbol limpio en main99736e7; fetch comprobado; rama individual existente
  f74a071 sin divergencia,13 commits detrás. Se reutilizó y adelantó con ff-only.
- Alternativa descartada: reiniciar proyecto o inventar ramas nuevas. Se conserva
  la arquitectura, frontend y módulos ajenos. La solicitud vigente amplía alcance
  de Adel y usa docente Alfredo Rozas Dávila; los documentos previos son históricos.
- No se hicieron commits, push, PR ni integración de los nuevos cambios. La DoD
  sigue pendiente de revisión humana, reglas de negocio e integración autorizada.

## ADR-S2-ADEL-02 — Identidad común y caso de uso acotado para instructores

- HU17/AD51: users+user_roles, sin tabla duplicada Instructor. Alternativa de
  duplicar identidad descartada por referencias e integridad. Servicio propio
  recibe puertos existentes por inyección; no modifica user-management de Franshesco.
- POST fija rol instructor y rechaza rol personalizado privilegiado. PUT conserva
  roles; GET detalle permite recuperar perfil editable sin hash; cuentas con roles
  o permisos adicionales se administran por usuarios. Permisos se revalidan tras await.
- Desactivar/cambiar contraseña revoca sesiones sin borrar asignación histórica.
- Límite: externos sin cuenta y vínculo con marca siguen pendientes. Especialidad
  opcional y usuario con cuenta conservan modelo anterior; no se inventan obligaciones.

## ADR-S2-ADEL-03 — Invariante de cupo compartida sin duplicar HU06

- HU19/AD53: 004 agrega enrollments con contrato previo y UNIQUE curso/persona;
  conteos activos reales en Training y dashboard scoped. Regla pura y puerto
  assertAvailableSeat para el futuro servicio de inscripción de Franshesco.
- Alternativas: ocupación paralela duplicaría datos; mantener ceros daría datos
  incorrectos; implementar HU06 invadiría alcance. Se elige tabla compartida sin ruta.
- BEGIN IMMEDIATE serializa escritores. Triggers protegen insertar/reactivar/mover
  y reducir cupo; cancelación libera lugar. No sobrecupos ni lista de espera.
- Límite: CP04 es SQL/servicio con carrera real de conexiones; falta integración
  HTTP y validación del participante en HU06. No se declara HU19 Hecha.

## ADR-S2-ADEL-04 — Catálogos comerciales mínimos y relaciones opcionales

- HU20/AD55, HU21/AD57: 005 agrega marca(nombre, activo) y campaña(nombre, período).
  Propuesta provisional de duplicidad: nombre NFC/espacios colapsados/minúsculas,
  conserva acentos. Sin RUC/razón social porque no están acordados.
- Alternativas: identificador legal requiere definición; FK única en Training
  impondría cardinalidad0..1; relación obligatoria impediría capacitación interna.
  Se usan tablas puente N:M opcionales sin modificar datos históricos.
- Permitir superposición/múltiples campañas y marcas es decisión provisional que
  requiere validación, registrada antes de introducir tablas. No equivale a aprobación.
- Desactivar marca conserva vínculos. Auditoría y operación son atómicas; no se
  reimplementa Observer ni se inventan eventos o destinatarios nuevos.

## ADR-S2-ADEL-05 — Sesiones compatibles y preservación temporal

- HU28/AD59: 006 agrega training_sessions con fecha/título/horas. POST date/title
  anterior sigue válido y hereda horario padre; ambas horas explícitas son opcionales.
- Conserva una sesión por fecha del contrato anterior y un instructor por Training.
  Alternativa de múltiples encuentros diarios requiere decidir granularidad antes
  de cambiar UNIQUE. No se generan sesiones históricas que no ocurrieron.
- Sesión dentro del período y horario diario padre (horario es regla provisional).
  Servicio y triggers rechazan intervalos inválidos; reprogramación que excluya
  sesiones se rechaza sin borrar/mover historia. No hay borrado ni asistencia nueva.
- El ID de sesión está disponible para FK de futura asistencia de Franshesco.
  No se decide instructor por sesión ni se implementa el registro de asistencia.

## ADR-S2-ADEL-06 — Migraciones aditivas y compatibilidad con esquemas anteriores

- AD76: 004/005/006 no reconstruyen tablas previas; migrador existente registra
  cada versión atómicamente. Ensayos en bases aisladas preservan roles/permisos,
  usuarios, capacitaciones, auditoría y reapertura idempotente; no base de trabajo.
- Regresión real: primer check falló1/131 porque el ensayo histórico de003 usa
  seedDemo sobre001/002 y las lecturas nuevas suponían enrollments/training_sessions.
- Corrección: comprobar existencia de esas tablas en repositorios y devolver
  vacío/cero solo en esquema previo; no capturar errores SQL generales ni cambiar
  las aserciones/pruebas de compañeros. En arranque normal se aplican todas.
- Se preserva salida fallida y se repite regresión. La revisión técnica IA además
  detectó detalle de instructor ausente y total panel constante, corregidos con tests.
- Respaldo consistente y coordinación de versiones antes de aplicar a base compartida.
  No se ofrece down automático que borre datos nuevos. Detalle/diccionario/diagramas:
  docs/evidencias/sprint2/adel/ARQUITECTURA_Y_DATOS.md.

## ADR-S2-DANIELA-01 — Validadores frontend puros y cobertura por capa

Los formularios de instructores, capacitaciones, marcas, campañas y sesiones preparan datos para el contrato de Adel en módulos TypeScript independientes de React. Las pruebas usan `node:test` y el soporte de TypeScript de Node 24, sin transpilar la interfaz ni sumar dependencias. Los escenarios de Chrome cubren navegación, borradores, estados y permisos visibles. Las pruebas de API y PostgreSQL cubren autorización definitiva, persistencia e integridad.

Reutilizar los validadores del servidor en el navegador introduciría dependencias de Zod y detalles de la API en el frontend. Se optó por mantener las comprobaciones de entrada local y contrastarlas con casos de borde del contrato. La [auditoría](AUDITORIA_FRONTEND_DANIELA_SPRINT2.md) registra las divergencias encontradas y los acuerdos pendientes, incluida la obligatoriedad de la especialidad.

## AD-76 — Render y Supabase, 18/12/2026

El usuario eligió Render para publicar la aplicación. Se prepara un Web Service
Node que sirve Express y la interfaz compilada desde el mismo origen. PostgreSQL
en Supabase es la decisión del 17/12 y reemplaza la elección histórica de MariaDB.

Se consideró Cloudflare Workers, cuya integración requiere adaptar el arranque,
el acceso a archivos y las migraciones al runtime. Render admite el proceso
Node existente y permite conservar el contrato `/api`, cookies y CSRF.

`render.yaml` define build, arranque, health check y variables, con DATABASE_URL
solicitada como secreto. Se eligió `free` como supuesto para la demostración
académica. El límite de suspensión por inactividad afecta la primera visita.
Los scripts activos cargan `.env`; se retiran las entradas npm del helper local
MariaDB, que queda como archivo histórico. `.env.example` documenta PostgreSQL
y su conexión de pruebas separada.

Las migraciones continúan ejecutándose al arrancar, antes de abrir HTTP, con
transacción y bloqueo asesor. La semilla sigue siendo explícita y crea cuentas
y capacitaciones ficticias. La publicación y la comprobación con Supabase real
dependen del acceso a las cuentas y de la configuración privada del destino.
Procedimiento en [DESPLIEGUE_RENDER.md](DESPLIEGUE_RENDER.md).

## AD-76 — Auditoría integral de producción del 18/12/2026

El usuario autorizó preparar el repositorio, comprobarlo y publicar los commits
en origin/dev/franshesco. El servicio Render será creado por el usuario desde
el Dashboard, con plan Free y el PostgreSQL Supabase existente.

Se eligió DB_SSL_ROOT_CERT para cargar la CA de PostgreSQL de forma explícita
y permanente. Conserva la verificación de identidad y evita depender del
entorno de cada terminal. La alternativa NODE_EXTRA_CA_CERTS afecta el almacén
general del proceso y requiere configuración antes de iniciarlo. El certificado
público local se ignora por proyecto y Render lo recibe como Secret File de un
Environment Group previo llamado paz-sur-supabase.

Se corrigieron los checksums CRLF/LF conservando los registros anteriores y el
rechazo de cambios SQL reales. Se fijó LF para SQL mediante .gitattributes.
Se ajustaron fixtures e importador a PostgreSQL y se avanzan IDENTITY con ALTER
SEQUENCE RESTART dentro de la transacción. Se conserva el nombre exportado del
importador anterior como alias compatible para consumidores previos.

Se configuraron HOST de producción, trust proxy limitado por TRUST_PROXY_HOPS,
comprobación de dist/index.html, logs de arranque con códigos y 404 para assets
ausentes. Las cookies, CSRF y contratos de API conservan sus mecanismos.
Node se fija en 24.18.0 y CI utiliza PostgreSQL aislado y Chromium. El Blueprint
espera checks aprobados antes de desplegar actualizaciones.

Límites de ejecución real en [PRUEBAS.md](PRUEBAS.md). La topología de proxy y
HTTPS públicos se comprueban al crear el servicio. El formulario existente
permite rotar las claves de demostración y revoca sus sesiones. El propietario
elige y cambia las claves compartidas antes de hacer público el servicio.

## AD-73 · Integración de regresiones del Sprint 2 · 18/12/2026

Se mantiene PostgreSQL 18.4 como motor de pruebas y de CI. SQLite y MariaDB corresponden a etapas anteriores. Para evitar escrituras en la base de trabajo o Supabase, [CI](../.github/workflows/ci.yml) crea un servicio efímero y [la fixture](../tests/database.js) genera esquemas independientes dentro de paz_sur_tests. El servidor de navegador usa esa misma estrategia y datos ficticios.

Se descartó exigir Chrome del sistema en el runner. [Playwright](../playwright.config.ts) usa Chromium en CI o con PLAYWRIGHT_CHROMIUM=1 y Chrome local por defecto. Las capturas de regresión usan testInfo.outputPath para evitar colisiones. Se conserva el límite de 20 minutos y se ejecuta la compilación antes del navegador. Las simulaciones cubren comportamiento de interfaz y dejan pendiente la integración indicada en TRAZABILIDAD.md.
## ADR-PG-2026-12-17 — PostgreSQL en Supabase y contrato de integración

- Decisión explícita del usuario del17/12: sustituir MariaDB por PostgreSQL y
  preparar Supabase. El equipo creará el correo Google y el proyecto; esta tarea
  no crea cuentas externas ni inventa credenciales o un administrador de empresa.
- Alternativas: mantener MariaDB (descartado por la nueva decisión), volver a
  SQLite (no corresponde al objetivo), conectar React directamente a Data API
  (exigiría cambiar autenticación y políticas), conservar Express y SQL PostgreSQL.
- Se conserva el contrato frontend/API, auth con cookie HttpOnly y CSRF. El
  backend usa pg8.23.1, async/await, un cliente por transacción y esquema privado.
  DATABASE_URL tiene prioridad y las conexiones remotas exigen TLS verificado.
- 001_schema/002_integrity de PostgreSQL reemplazan las migraciones activas.
  DDL y checksum son transaccionales; bloqueo asesor evita migradores simultáneos.
  Los triggers usan bloqueo del padre y READ COMMITTED; un escritor con snapshot
  incompatible falla cerrado. Se preservan las reglas y responsabilidades de HU.
- SQL permite identidad, FK, CHECK, índicesLOWER y RLS. El backend propietario
  mantiene autorización por usuario; no se entregan credenciales al navegador.
- db:admin crea solamente la primera cuenta administradora usando los campos de
  src/Users.tsx. Reutiliza hashing, validación y auditoría; serializa inicializaciones
  concurrentes. La cuenta del proveedor no otorga roles de la aplicación.
- CI ahora prepara PostgreSQL efímero, pruebas/build y Playwright; no usa el
  proyecto Supabase compartido ni sus secretos. Actions remoto no ejecutado aquí.
- Pruebas locales reales:153 backend+build y14UI, salida0. Evidencia íntegra en
  docs/evidencias/postgresql/. Revisión humana y conexión cloud pendientes.
- SQLite solo puede ser fuente explícita de importación, con archivo intacto y
  destino vacío. Las secuencias PostgreSQL se ajustan tras IDs importados. Los
  archivos/evidencias de motores anteriores se conservan fechados como antecedentes.
- Guías operativas y de documentación: SUPABASE_POSTGRESQL.md y
  PRUEBAS_INTEGRACION_CONTINUA.md. No hay commits, push o merge nuevos.

## 22/12/2026 · Integración de interfaz en dbe84ce (HU-06, 17, 20 y 21)

Se conservan las vistas que ya utiliza App, sus permisos, validadores y filtros. Montar también PeoplePage para instructores o CommercialPage para catálogos duplicaría acciones y consultas. Sustituir las vistas completas perdería controles existentes, como la validación de especialidad y el bloqueo de asociaciones con capacitaciones cerradas.

[Instructors](../src/Instructors.tsx) reutiliza Modal y añade búsqueda y errores accesibles. [Catalogs](../src/Catalogs.tsx) presenta errores por campo. [CatalogTrainings](../src/CatalogTrainings.tsx) separa selección y confirmación antes del PUT, tomando el flujo de Commercial. Esto añade un clic al flujo directo de asociación. La selección se descarta al buscar o paginar. Se mantienen los contratos de Express, las autorizaciones y el esquema PostgreSQL. La equivalencia de las etiquetas y el paso de confirmación quedan sujetos a revisión humana.

## 22/12/2026 · AD-66, AD-68, AD-70, AD-72 y AD-74, integración de los menús

Se conserva React → Express → PostgreSQL y el cliente request de misma procedencia. La opción de crear rutas de backend desde frontend queda fuera del alcance. Solicitar las rutas antiguas y esperar un 404 en cada navegación produciría errores evitables.

- **Nómina.** [trainingDetail](../src/participationApi.ts) valida la capacitación, sus inscripciones y sus sesiones en una sola lectura. El detalle y los menús comparten alta, cambio de estado, control de la acción y lectura/escritura de marcas. Express sigue siendo responsable de cupos, autorización y transacciones. El permiso de escritura es trainings.manage. Consultar /participants requiere people.manage o users.manage. Un instructor solo registra en cursos propios.
- **Asistencia.** [confirmedMarks](../src/participation.ts) coteja los cambios con la respuesta completa mediante enrollment_id y status. Los identificadores internos de asistencia no forman parte del JSON actual. El formato anterior con ID conserva las verificaciones de sesión, orden y continuidad. El límite de 64 KiB se aplica al envío. No se fabrican IDs.
- **Privacidad.** La visibilidad de un curso no demuestra inscripción en cuentas con varios roles. [OwnPage](../src/ParticipationPages.tsx) utiliza el listado autorizado y comprueba participant_id contra la sesión en los detalles. No envía un ID para consultar a otra persona. [usePaged](../src/hooks.ts) admite una carga compuesta cancelable para conservar reintento y paginación. Esto cuesta una consulta de listado y hasta diez detalles por página. Los totales pertenecen a capacitaciones accesibles y puede haber páginas sin inscripciones propias. AD-69 permitiría una sola consulta paginada de inscripciones e historial completo. Se mantiene ownPath como contrato futuro probado, sin invocarlo desde la pantalla.
- **AD-64.** No se habilita workers.manage artificialmente. La interfaz depende de AD-63. Los contratos y sus limitaciones están en [la auditoría](AUDITORIA_INTERFACES_SPRINT2.md). No hay dependencias nuevas, cambios de esquema ni servicios de negocio paralelos.


## 22/12/2026 · Sprint 3 · AD-9, AD-10, AD-12, AD-18 y AD-46

Se eligió la inscripción como referencia para evaluación y certificado. Un panel compartido de consulta bajo demanda mantiene la identidad seleccionada y evita pedir resultados para toda la página. Se descartaron dos módulos de documentos y un almacenamiento propio porque no existe API de archivos. El coste es una consulta adicional y la dependencia de un contrato agregado. La respuesta debe verificar inscripción, visibilidad por campo y autorización en servidor. En ausencia de API solo se muestra el error de consulta.

Se reutiliza la agenda del servidor para Avisos. El límite de cinco actividades y la selección por fecha impiden garantizar cobertura completa o anticipación. Un temporizador en el navegador duplicaría la decisión del servidor y no garantizaría entrega. Se mantiene Observer y la bandeja. [Contratos por confirmar](CONTRATOS_API_BRENDA_SPRINT3.md).

# Decisión del 22/12/2026 — Sprint 3 de Franshesco

La solicitud actual autoriza completar backend de HU-09/10/12/18/26, sus
dependencias necesarias y CI/CD en `dev/franshesco`. Se añaden las APIs de
inscripción y asistencia que no existían en esta rama, y controles de interfaz
para demostrar el flujo sin editar manualmente la base. Se conserva el trabajo
previo y el documento no rastreado del Sprint 2.

Se elige migración aditiva 004 sobre PostgreSQL, validación Zod, servicios
transaccionales y SQL parametrizado. Alterar 001/002 impediría migrar bases
existentes con checksums; duplicar rutas de compañeros o cambiar de motor no
resuelve el incremento. Se conserva la política vigente de estados terminales.

Se añade PDFKit 0.21.0 para componer documentos legibles con caracteres españoles
y ajuste de líneas. Se descartan un escritor PDF propio y una dependencia de
Python/Chrome para generar documentos en producción. El PDF se guarda junto al
snapshot en PostgreSQL: Render tiene disco efímero; reconstruir con datos actuales
alteraría emisiones históricas. Coste: almacenamiento de bytes por certificado;
no incluye firma digital ni verificador público, no pedidos por el encargo.

Se amplía el Observer/outbox existente con inscritos y recordatorios internos;
ventana propuesta de 24 h en America/Lima. Una clave única por programación,
bloqueo de capacitación y comprobación del estado antes de entregar evitan
duplicados y avisos obsoletos. Los ciclos ejecutan al arrancar y cada minuto,
sin solapamiento dentro de un proceso; los pendientes sobreviven al reinicio.
Los errores no confirman avisos parciales. Se priorizan menos intentos para que
un lote fallido no bloquee indefinidamente a todos los eventos nuevos.

No se incorpora un proveedor de mensajería ni un nuevo servicio de pago.
La bandeja y anticipación son supuestos a validar. Render Free suspende procesos
inactivos; no se promete ejecución durante suspensión. Se conserva el CD de
Render con `checksPass`, y CI usa base efímera sin secretos de Supabase.
La [guía de entrega](franshesco/SPRINT_3_ENTREGA.md) explica la verificación por commit.

## Integración con la rama del equipo · 22/12/2026

En `dev/franshesco` se incorporó `f22b18e` después de guardar el avance local.
La definición de asistencia del equipo conserva las reglas de integridad de
003. Se descartó la segunda definición de la tabla después de reproducir
el error 42P07. Se usan las mismas rutas para inscripción y asistencia en todos
los menús. Al inscribir o reactivar, el evento de aviso se guarda dentro de
la transacción y se despacha una vez confirmada.

El panel de Brenda requiere un resultado por inscripción. Se conserva su
contrato y se reserva la escritura de evaluaciones al instructor asignado.
Gestión emite y quien participa solo accede a sus propios resultados.
Como supuesto para revisión, certificado y constancia de aprobación tienen
idénticos requisitos y son mutuamente excluyentes por inscripción. Así se
evita usar una constancia para eludir la nota o la asistencia mínima.
La vista paginada de resultados se conserva para consultar el historial.
La integración se dirige a `integracion/pruebas-equipo` y mantiene el servicio de
Render en `dev/franshesco`.

## 23/12/2026 · AD-77 · Fase 1 Sprint 3 de Daniela — capas, SOLID, transacciones y paginación PostgreSQL

- **Contexto:** el incremento inicial de Daniela concentraba validación Zod y SQL en `server/services/daniela-reports.js` (con paginación mediante `.slice()` en memoria) y lógica de reprogramación junto a una lectura previa fuera de transacción en `server/routes/trainings.js`. Además, `src/DanielaSprint3.tsx` presentaba inconsistencias visuales frente al resto de vistas.
- **Decisiones tomadas (Fase 1 autorizada):**
  1. **Arquitectura por capas y SRP (HU-14):** se separa validación (`server/validation/report-validation.js`), acceso SQL parametrizado (`server/repositories/report-repository.js`), servicio (`server/services/report-service.js`) y enrutamiento HTTP (`server/routes/trainings.js`). `server/services/daniela-reports.js` queda como reexportación compatible de `consolidatedReports` sin lógica ni SQL duplicado.
  2. **Paginación real en PostgreSQL (HU-14):** `findConsolidatedReport` ejecuta `COUNT(DISTINCT t.status)` y la consulta agrupada con `LIMIT ? OFFSET ?` en PostgreSQL, garantizando `meta.total` y `meta.totalPages` exactos incluso en páginas fuera de rango y evitando recorte en memoria.
  3. **Transacción única y reutilización (HU-27):** se extrae `parseRescheduleInput` en `training-validation.js` y `rescheduleTraining` en `training-service.js` dentro de una única transacción `READ COMMITTED`, reutilizando `lockTraining`, `getTraining`, `hasSessionsOutside`, `saveTraining`, `audit` y `events.record`/`events.dispatch`. Se retira `rescheduleExpected` de `updateTraining` para mantener limpia su responsabilidad. No se emite `training.updated` cuando las fechas no cambian.
  4. **Consistencia visual sin rediseño global:** `src/DanielaSprint3.tsx` reutiliza `Field`, `Notice`, `StatusBadge`, `Modal`, `Pagination`, `Loading` y `EmptyState`, sin editar `src/styles.css` ni archivos compartidos de compañeros (`src/ParticipationControls.tsx`). Para HU-23 y HU-25 se muestran avisos informativos honestos ante la ausencia de backend (`404`), conservando el reporte de errores reales para cualquier otro código HTTP y sin simular datos.
- **Alternativas descartadas:**
  - *Mantener SQL/Zod en la ruta o en un servicio monolítico:* dificultaba pruebas aisladas y rompía la convención del equipo.
  - *Mantener `.slice()` en memoria:* innecesario cuando PostgreSQL resuelve conteo y ventana de página de forma nativa y consistente con `searchTrainings` y `listEnrollments`.
  - *Crear tablas `sites` o `training_reschedules` sin coordinación previa:* habría generado riesgo de colisión de migraciones (Render auto-migra `dev/franshesco` al arrancar) y duplicidad con HU-22.
- **Limitaciones e impacto:**
  - Persistencia del motivo de reprogramación (HU-27) diferida hasta aprobar la migración aditiva `training_reschedules`.
  - `Picker` en `src/ParticipationControls.tsx` conserva su etiqueta sin `<span>` para evitar alterar capturas de Brenda; se documenta como mejora menor compartida.
  - HU-23 y HU-25 permanecen pendientes de definición funcional del PO y coordinación con HU-22.
- **Verificación real:** `npm.cmd run typecheck` y `npm.cmd run build` (exit 0), `277/277` pruebas Node.js (incluye 4 nuevas de integración PostgreSQL aislada en `tests/daniela-reports-integration.test.js`), `53/53` pruebas Playwright (incluye `tests/daniela-fase1-responsive.spec.ts` en escritorio `1440×900` y móvil `390×844`) y `git diff --check` sin errores.

## 23/12/2026 · AD-78 · Fase 2 HU-27 — persistencia de motivo e historial `training_reschedules`

- **Contexto:** CA-27-1 exige registrar el motivo acordado al reprogramar sin perder identificador, inscripciones, sesiones, evaluaciones ni certificados. Tras confirmar con `git fetch origin` que ninguna rama remota tiene migraciones posteriores a `004_sprint3.sql`, se autorizó implementar `005_training_reschedules.sql` solo en entornos locales aislados.
- **Decisiones:**
  1. **Tabla separada `training_reschedules`:** conserva `audit_log` intacto (`action='update'`) para no alterar contratos de otros integrantes y modela el historial de dominio con `previous_*`, `new_*`, `reason`, `rescheduled_by` y `created_at`.
  2. **Motivo obligatorio de 1–500 caracteres tras `trim()`:** decisión técnica **provisional** sujeta a aprobación del equipo; rechaza cadena vacía, solo espacios y longitudes superiores tanto en Zod (`RESCHEDULE_REASON_MAX`) como en `CHECK` SQL.
  3. **Integridad temporal y ausencia de duplicados:** 4 restricciones `CHECK` validan calendario real y años bisiestos; `ck_training_reschedules_changed` prohíbe registros sin cambio efectivo de fechas. Si el servicio recibe fechas idénticas, retorna `200` sin ejecutar `UPDATE`, `INSERT` ni evento duplicado.
  4. **Seguridad y capas:** RLS habilitado sin políticas públicas, `REVOKE ALL` para `PUBLIC`, `anon` y `authenticated`; `training-reschedule-repository.js` usa `RETURNING id` explícito (sin tocar `server/db.js`). `GET /api/trainings/:id/reschedules` reutiliza `trainingScope` y devuelve solo `rescheduled_by_name` (sin correo, documento ni hashes).
  5. **UI accesible y adaptable:** `ReschedulePage` añade `<textarea>` obligatorio con contador y `RescheduleHistoryModal` usa tarjetas reutilizando `.participation-form` y `.detail-grid` (sin CSS nuevo ni estilos inline, compatible con `style-src 'self'`).
- **Alternativas descartadas:** añadir columna `reason` en `audit_log` (mezclaría auditoría genérica con historial de fechas); modificar `001..004` (rompería checksums en bases existentes).
- **Limitaciones:** migración aplicada únicamente en `paz_sur_daniela_dev` y `paz_sur_tests` (PostgreSQL 19.0 local); **no** aplicada en Supabase ni desplegada en Render. HU-23 y HU-25 siguen sin implementar por dependencias pendientes.
- **Verificación real:** `db:migrate` + `db:verify` (`5/5` migraciones con `checksum_valid: true`, `tables_without_rls: []`), `281/281` Node.js, `54/54` Playwright, `typecheck`, `build` y `git diff --check` sin errores. Evidencias en `docs/evidencias/sprint3/daniela/fase2-hu27/`.

## 23/12/2026 · AD-79 · Fase 3 HU-25 — catálogo compartido `sites` y relación N:M `training_sites`

- **Contexto:** CA-25-3 exige soportar capacitaciones multisede sin duplicar capacitaciones, inscripciones, evaluaciones, sesiones ni certificados, ni deducir la sede a partir de trabajadores trasladados.
- **Decisiones:**
  1. **Modelo N:M (`sites` + `training_sites` en `006_sites_and_training_sites.sql`):** `sites` sigue el patrón de normalización `normalized_name COLLATE "C" UNIQUE` (`siteNameKey`) compatible con la futura HU-22 (`areas`, `workers`); `training_sites` usa clave primaria compuesta `(training_id, site_id)` e índice `idx_training_sites_site`, con RLS habilitado y revocación de `PUBLIC`, `anon` y `authenticated`.
  2. **Compatibilidad provisional de `site_ids`:** mientras el PO no apruebe la obligatoriedad por modalidad (`presencial`/`hibrida`), `site_ids?: number[]` permanece opcional en `POST/PUT /api/trainings`. Si `PUT` omite `site_ids`, conserva las asociaciones previas; si se envía, sincroniza dentro de la misma transacción `READ COMMITTED` tras `lockTraining`, permitiendo mantener sedes ya asignadas que se desactivaron luego y rechazando nuevas asignaciones a sedes inactivas o inexistentes (`422`).
  3. **Compatibilidad con esquemas históricos (`001..004`):** `attachSitesToTrainings` verifica `to_regclass('training_sites')` para hidratar `sites: []` cuando la tabla aún no existe, preservando intactas las pruebas de migración incremental de otros integrantes (`tests/franshesco-events.test.js`).
  4. **Permisos existentes sin aislamiento por sede:** `GET /api/sites` (`trainings.manage`, `trainings.view_all`, `reports.view`) y `GET /api/reports/trainings-by-site` (`trainings.view_all`, `reports.view` + `trainingScope`). Se documenta expresamente como limitación que existe alcance por rol (`trainingScope`), pero no aislamiento por sede de usuario mientras no exista `workers` (HU-22).
  5. **Sin CRUD administrativo de sedes ni datos ficticios en migración:** `006_sites_and_training_sites.sql` no inserta sedes; `seedDemo` en `server/seed.js` prepara dos sedes ficticias de demostración únicamente para pruebas aisladas/demos locales.
- **Verificación real (contra `paz_sur_tests`):** `typecheck`, `build`, `285/285` Node.js (4 pruebas nuevas en `tests/daniela-hu25-sites.test.js`), `55/55` Playwright (incluye `tests/daniela-fase3-hu25-ui.spec.ts` y reemplazo de HU-25 simulada por prueba real en `tests/daniela-sprint3-ui.spec.ts`) y `git diff --check` sin errores. Evidencias en `docs/evidencias/sprint3/daniela/fase3-hu25/`. Pendiente confirmación del equipo para aplicar `006_sites_and_training_sites.sql` en `paz_sur_daniela_dev` / Supabase.

## 23/12/2026 · AD-80 · Fase 4 HU-23 — trabajadores pendientes con reglas provisionales

- **Contexto:** se autorizó implementar HU-23 localmente con reglas **provisionales** sin inventar equivalencias, exenciones ni vencimientos, manteniendo compatibilidad con la futura HU-22.
- **Decisiones:**
  1. **Migración aditiva `007_areas_workers_and_mandatory.sql`:** define `areas` (con `UNIQUE (id, site_id)`), `workers` (con FK compuesta `(area_id, site_id)`) y `training_mandatory_targets(training_id, site_id, area_id)` con RLS privada y revocación a `PUBLIC`/`anon`/`authenticated`.
  2. **Reglas provisionales aisladas en `findPendingWorkers`:** población elegible = trabajadores activos (`workers.active=1` y `users.active=1`) en sede/área activas asignadas como obligatorias; período evaluado por `t.end_date` (excluyendo `cancelada`); aprobación = inscripción activa + asistencia completa >= `MIN_ATTENDANCE` (80 %) + evaluación >= `PASSING_GRADE` (14), sin exigir certificado.
  3. **Privacidad y paginación SQL:** `GET /api/reports/pending-workers` exige `history.view`, pagina en PostgreSQL (`LIMIT ? OFFSET ?`) y omite `email`, `document` y `password_hash`.
- **Verificación real (`paz_sur_tests`):** `typecheck`, `build`, `287/287` Node.js (`tests/daniela-hu23-pending.test.js`), `55/55` Playwright (prueba real sin `page.route` en `tests/daniela-sprint3-ui.spec.ts`). Evidencias en `docs/evidencias/sprint3/daniela/fase4-hu23/`. Pendiente aprobación oficial del PO y coordinación con el equipo antes de migrar `006`/`007` en desarrollo o Supabase.
