# Auditoría frontend de Daniela · Sprint 2

Revisión técnica de `feature/daniela-refactor-capacitaciones`, con base confirmada en `97baa00` y cambios pendientes en el árbol de trabajo. El alcance se contrasta con los [requisitos](REQUISITOS.md), [backlog](BACKLOG.md), [criterios de aceptación](CRITERIOS_ACEPTACION.md), [contratos de Adel](CONTRATOS_API_ADEL_SPRINT2.md) y la [Definition of Done](PROCESO_DESARROLLO.md#10-definition-of-done-común). La evidencia de ejecución se registra en [PRUEBAS.md](PRUEBAS.md).

## Matriz de trazabilidad

**Verificado** significa que hay evidencia automatizada del criterio dentro del contrato actual. **Parcial** identifica una condición con cobertura incompleta o una divergencia confirmada entre capas. La revisión humana y la integración son independientes de esos estados.

| Jira | Historia | Criterio de aceptación | Implementación | Prueba asociada | Evidencia disponible | Estado | Limitación o dependencia |
|---|---|---|---|---|---|---|---|
| AD-5 | HU-05 · Asignación | CA-05-1 · Asignar instructor activo y consultar en su ámbito | [TrainingForm.tsx](../src/TrainingForm.tsx), [Trainings.tsx](../src/Trainings.tsx) | [API de instructores](../tests/sprint2-instructors.test.js), [Chrome](../tests/ui.spec.ts) | Alta y sustitución persistidas; el instructor nuevo obtiene acceso y el anterior lo pierde. | Verificado | Depende de un perfil activo con rol instructor. |
| AD-5 | HU-05 · Asignación | CA-05-2 · Rechazar ID inexistente, rol incorrecto o instructor inactivo | [TrainingForm.tsx](../src/TrainingForm.tsx), [training-service.js](../server/services/training-service.js) | [API de instructores](../tests/sprint2-instructors.test.js), [Chrome](../tests/ui.spec.ts) | HTTP 422; el PUT con instructor inactivo conserva la asignación; Chrome conserva el borrador y permite corregirlo. | Verificado | La elegibilidad definitiva la determina el servidor. |
| AD-5 | HU-05 · Asignación | CA-05-3 · Sustituir sin cambiar el ID ni las inscripciones | [Trainings.tsx](../src/Trainings.tsx), [training-repository.js](../server/repositories/training-repository.js) | [API de instructores](../tests/sprint2-instructors.test.js), [Chrome](../tests/ui.spec.ts) | La sustitución y desasignación actúan sobre el mismo ID; el repositorio actualiza la fila de capacitación. | Parcial | Falta una regresión con inscripciones activas antes y después de sustituir. Solapamientos y múltiples instructores requieren acuerdo. |
| AD-17 | HU-17 · Instructores | CA-17-1 · Crear y editar perfil, especialidad y estado | [Instructors.tsx](../src/Instructors.tsx), [instructorForm.ts](../src/instructorForm.ts) | [Chrome](../tests/ui.spec.ts), [API de instructores](../tests/sprint2-instructors.test.js) | El coordinador registra, modifica y vuelve a leer el mismo perfil con rol instructor. | Verificado | La gestión exige `users.manage` o `people.manage`; el selector consulta la actividad del perfil. |
| AD-17 | HU-17 · Instructores | CA-17-2 · Rechazar entradas inválidas y escalamiento | [instructorForm.ts](../src/instructorForm.ts), [instructor-validation.js](../server/validation/instructor-validation.js) | [Unitarias frontend](../tests/frontend-forms.test.js), [API de instructores](../tests/sprint2-instructors.test.js), [Chrome](../tests/ui.spec.ts) | El formulario rechaza entradas vacías y omite roles; API deniega roles adicionales y accesos directos sin permiso. | Parcial | La UI exige especialidad; el backend admite la cadena vacía. Confirmar si debe ser obligatoria y alinear ambas capas. |
| AD-17 | HU-17 · Instructores | CA-17-3 · Desactivar sin borrar historia | [Instructors.tsx](../src/Instructors.tsx), [instructor-service.js](../server/services/instructor-service.js) | [API de instructores](../tests/sprint2-instructors.test.js), [Chrome](../tests/ui.spec.ts) | Identidad y rol se conservan; se revocan sesiones y el instructor queda inhabilitado para nuevas asignaciones. | Verificado | La desactivación conserva los vínculos históricos. |
| AD-19 | HU-19 · Cupos | CA-19-1 · Capacidad entera y disponibilidad | [trainingForm.ts](../src/trainingForm.ts), [Trainings.tsx](../src/Trainings.tsx) | [Unitarias frontend](../tests/frontend-forms.test.js), [Capacidad PostgreSQL](../tests/sprint2-capacity.test.js), [Chrome](../tests/ui.spec.ts) | La interfaz muestra capacidad, inscritos y cupos de la API; el contrato acota la capacidad a 1–10 000. | Verificado | La vista solo consume los agregados del servidor. |
| AD-19 | HU-19 · Cupos | CA-19-2 · No reducir capacidad por debajo de inscritos activos | [TrainingForm.tsx](../src/TrainingForm.tsx), [capacity-service.js](../server/services/capacity-service.js) | [Capacidad PostgreSQL](../tests/sprint2-capacity.test.js), [Chrome](../tests/ui.spec.ts) | Rechazo local con el conteo cargado y 409 en la API con persistencia de la capacidad previa. Chrome simula el conflicto concurrente. | Verificado | El conteo del formulario es una instantánea; el servidor decide al escribir. |
| AD-19 | HU-19 · Cupos | CA-19-3 · Cero cupos al llenarse y liberación al cancelar | [Trainings.tsx](../src/Trainings.tsx), [capacity-service.js](../server/services/capacity-service.js) | [Capacidad PostgreSQL](../tests/sprint2-capacity.test.js), [Chrome](../tests/ui.spec.ts) | Chrome muestra cero cupos con datos de prueba; SQL y servicio verifican cancelación y concurrencia por el último cupo. | Verificado en el alcance actual | El flujo de inscripción y cancelación en interfaz pertenece a HU-06. |
| AD-40 | HU-20 · Marcas | CA-20-1 · Crear, asociar y consultar marca persistida | [Catalogs.tsx](../src/Catalogs.tsx), [CatalogTrainings.tsx](../src/CatalogTrainings.tsx) | [Catálogos API](../tests/commercial.test.js), [Chrome](../tests/ui.spec.ts) | El coordinador crea, busca y vuelve a leer la capacitación asociada. | Verificado | Relación opcional N:M provisional. |
| AD-40 | HU-20 · Marcas | CA-20-2 · Rechazar nombres vacíos, duplicados e IDs inexistentes | [catalogForms.ts](../src/catalogForms.ts), [commercial-service.js](../server/services/commercial-service.js) | [Unitarias frontend](../tests/frontend-forms.test.js), [Catálogos API](../tests/commercial.test.js), [Chrome](../tests/ui.spec.ts) | Validación de nombre; la API rechaza normalización duplicada y referencias inexistentes. | Verificado | La unicidad y el acceso siguen bajo control de la API. |
| AD-40 | HU-20 · Marcas | CA-20-3 · Marca opcional e historia al desactivar | [Catalogs.tsx](../src/Catalogs.tsx), [CatalogTrainings.tsx](../src/CatalogTrainings.tsx) | [Catálogos API](../tests/commercial.test.js), [Chrome](../tests/ui.spec.ts) | Chrome confirma vínculo visible tras desactivar y ausencia de acción de nueva asociación. | Verificado | El alcance es marca comercial, no registro legal de proveedores. |
| AD-41 | HU-21 · Campañas | CA-21-1 · Crear campaña con período y asociarla | [Catalogs.tsx](../src/Catalogs.tsx), [CatalogTrainings.tsx](../src/CatalogTrainings.tsx) | [Catálogos API](../tests/commercial.test.js), [Chrome](../tests/ui.spec.ts) | El coordinador crea por fechas, busca y consulta el vínculo. | Verificado | El contrato ofrece alta, lectura y asociación; carece de edición o borrado. |
| AD-41 | HU-21 · Campañas | CA-21-2 · Rechazar fechas o relaciones inválidas sin cambios parciales | [catalogForms.ts](../src/catalogForms.ts), [commercial-service.js](../server/services/commercial-service.js) | [Unitarias frontend](../tests/frontend-forms.test.js), [Catálogos API](../tests/commercial.test.js), [Chrome](../tests/ui.spec.ts) | Se rechaza el intervalo invertido; una capacitación terminal queda inhabilitada y la API rechaza referencias inválidas. | Verificado | Fechas inclusivas y calendario real. |
| AD-41 | HU-21 · Campañas | CA-21-3 · Opcionalidad, un día y regla de superposición | [catalogForms.ts](../src/catalogForms.ts), [commercial-validation.js](../server/validation/commercial-validation.js) | [Catálogos API](../tests/commercial.test.js), [Chrome](../tests/ui.spec.ts) | La API acepta dos campañas del mismo día, permite vincular ambas y conserva otra capacitación sin campaña; Chrome registra una campaña de un día. | Verificado bajo regla provisional | Falta aprobación humana de la política definitiva de solapamiento. |
| AD-48 | HU-28 · Sesiones | CA-28-1 · Registrar sesión para una capacitación editable | [TrainingSessions.tsx](../src/TrainingSessions.tsx), [Trainings.tsx](../src/Trainings.tsx) | [API de sesiones](../tests/sprint2-sessions.test.js), [Chrome](../tests/ui.spec.ts) | Registro con hora y consulta en el detalle conservan el identificador de sesión. | Verificado | La API actual ofrece lectura y registro; carece de edición o borrado. |
| AD-48 | HU-28 · Sesiones | CA-28-2 · Rechazar sesión fuera del intervalo o datos inválidos | [sessionForm.ts](../src/sessionForm.ts), [session-validation.js](../server/validation/session-validation.js) | [Unitarias frontend](../tests/frontend-forms.test.js), [Reglas de sesiones](../tests/sprint2-session-rules.test.js), [Chrome](../tests/ui.spec.ts) | Fecha, horario, capacitación fuera de alcance y permisos cubiertos en sus capas respectivas. | Verificado | El servidor comprueba el intervalo vigente. |
| AD-48 | HU-28 · Sesiones | CA-28-3 · Admitir extremos y controlar duplicados e historial | [TrainingSessions.tsx](../src/TrainingSessions.tsx), [session-service.js](../server/services/session-service.js) | [API de sesiones](../tests/sprint2-sessions.test.js), [Unitarias frontend](../tests/frontend-forms.test.js), [Chrome](../tests/ui.spec.ts) | Extremos inclusivos; una sesión por día; duplicado 409 y consulta histórica al cancelar la capacitación. | Verificado en el alcance actual | La política de asistencia y sus vínculos depende del módulo de asistencia; no existe borrado de sesiones. |
| AD-15 | HU-15 · Estados | CA-15-1 · Consultar y filtrar por estado según ámbito | [Trainings.tsx](../src/Trainings.tsx), [components.tsx](../src/components.tsx) | [API de estados](../tests/sprint2-states.test.js), [Chrome](../tests/ui.spec.ts) | Un instructor ve su capacitación programada, no las de terceros ni acciones de edición. | Verificado | La autorización definitiva se aplica en servidor. |
| AD-15 | HU-15 · Estados | CA-15-2 · Rechazar filtros desconocidos | [Trainings.tsx](../src/Trainings.tsx), [training-validation.js](../server/validation/training-validation.js) | [API de estados](../tests/sprint2-states.test.js) | El cliente ofrece estados reconocidos; el servidor responde 422 ante consulta inválida. | Verificado | El 422 se verifica por API. |
| AD-15 | HU-15 · Estados | CA-15-3 · Leer estado persistido sin transiciones implícitas en consulta | [Trainings.tsx](../src/Trainings.tsx), [trainingForm.ts](../src/trainingForm.ts) | [API de estados](../tests/sprint2-states.test.js), [Chrome](../tests/ui.spec.ts) | El detalle refleja una transición persistida; listar o consultar usa GET. | Verificado para consultas | Una edición concurrente con PUT de recurso completo tiene un riesgo distinto, descrito abajo. |

## Calidad y pendientes técnicos

| Aspecto | Resultado de revisión |
|---|---|
| SRP y tipado | Los cinco módulos de formularios separan normalización, reglas y preparación del payload de React. `TrainingForm` todavía combina carga de catálogo, borrador, mensajes y envío; dividirlo cuando cambie ese flujo reduciría el acoplamiento sin duplicar reglas. |
| Reutilización | `CatalogPage` y `CatalogTrainings` comparten búsqueda, paginación, edición según recurso y asociación. Sesiones, catálogos e instructores reutilizan los componentes y estilos existentes. Las reglas portables de calendario se comparten entre sesión y campaña. |
| Validaciones y errores | El servidor mantiene Zod, restricciones y permisos. Capacitación muestra errores por campo; instructores, catálogos y sesiones usan avisos de API como respaldo. En HU-17 conviene asociar el campo al mensaje, aplicar el rango de contraseña de 12 a 128 también en el cliente y resolver la discrepancia de especialidad. |
| Permisos y seguridad | Navegación y acciones visibles siguen el permiso declarado; las rutas y servicios vuelven a verificar autorización, CSRF y alcance. La edición de instructores emplea el endpoint protegido y el payload excluye roles. El directorio consume la proyección de `GET /instructors` y muestra la columna de correo solo con `users.manage`. El detalle de edición conserva el permiso del contrato. |
| Concurrencia | El formulario de capacitación envía un PUT completo con el estado cargado. Un cambio concurrente que haga legal el retorno al estado anterior puede pasar sin conflicto. Acordar control de versión o una condición de actualización con Adel antes de ampliar la garantía de edición concurrente; el flujo de consulta es de solo lectura. |
| Móvil | Revisadas en Chrome las vistas de marcas, campañas, instructores y sesiones a 1440 y 390 px, con datos ficticios y capturas enlazadas en [PRUEBAS.md](PRUEBAS.md). Las tablas anchas requieren desplazamiento dentro del panel; se comprobó que la página conserva el ancho del viewport. |

La DoD requiere revisión humana, atención de observaciones e integración comprobada. Estas condiciones siguen pendientes para las siete historias y esta auditoría no cambia estados en Jira.

## Preparación de integración

Los conteos muestran commits exclusivos de cada rama remota a la izquierda y de `HEAD` a la derecha. Los hashes de las referencias locales se contrastaron con `git ls-remote --heads origin` en modo lectura.

| Referencia | Hash corto | Remota / HEAD |
|---|---|---:|
| `origin/feature/daniela-refactor-capacitaciones` | `2846384` | 0 / 19 |
| `origin/main` | `99736e7` | 0 / 1 |
| `origin/feature/adel-refactor-backend` | `97baa00` | 0 / 0 |
| `origin/integracion/pruebas-equipo` | `7a470d2` | 0 / 2 |
| `origin/dev/franshesco` | `b4b434c` | 0 / 8 |
| `origin/feature/brenda-mayhuire` | `891b5d7` | 7 / 1 |
| `origin/docs/daniela-diseno-calidad` | `cf6e720` | 0 / 22 |
| `origin/AD-1-registro-usuarios` | `ee5dd9b` | 0 / 23 |

### Clasificación de los cambios pendientes

| Grupo | Archivos o bloques |
|---|---|
| Frontend de Daniela | `src/Instructors.tsx`, `src/instructorForm.ts`, `src/TrainingForm.tsx`, `src/trainingForm.ts`, `src/Trainings.tsx`, `src/Catalogs.tsx`, `src/CatalogTrainings.tsx`, `src/TrainingSessions.tsx`, `src/catalogForms.ts`, `src/formDates.ts` y `src/sessionForm.ts`. |
| Pruebas de Daniela | `tests/frontend-forms.test.js`, escenarios Sprint 2 de `tests/ui.spec.ts` y bloque de PUT con instructor inactivo en `tests/sprint2-instructors.test.js`. |
| Documentación de Daniela | Matriz de auditoría, `docs/PRUEBAS.md`, `docs/TRAZABILIDAD.md`, decisión de cobertura en `docs/DECISIONES_TECNICAS.md`, capítulo de implementación y bitácora LaTeX. |
| Compatibilidad PostgreSQL | `server/import-sqlite.js`, `tests/mariadb-import.test.js`, script de importación de `package.json`, `docs/SUPABASE_POSTGRESQL.md` y montajes PostgreSQL de `tests/sprint2-instructors.test.js`, `tests/sprint2-sessions.test.js` y `tests/trainings.test.js`. |
| Compartidos a coordinar | `src/App.tsx`, `src/components.tsx`, `src/styles.css` y `src/types.ts` son puntos de integración con otras pantallas. `vite.config.ts` y `playwright.config.ts` documentan el aislamiento del watcher. El servicio PostgreSQL de `.github/workflows/ci.yml` requiere coordinación con Franshesco. `server/seed.js` es el diagnóstico previo del CLI, independiente del frontend y de AD-76. El historial de `97baa00` ya contiene trabajo de backend de Adel. |

### Propuesta de commits

1. `AD-76: compatibilidad PostgreSQL de importación y fixtures`. Coordinar con Adel la separación del importador y de los montajes de auditoría.
2. `AD-5 AD-19 AD-15: asignación, cupos y estados`. Incluir las pruebas pertinentes de API y navegador.
3. `AD-17: gestionar instructores con permisos y cobertura de navegador`. Incluir componentes, navegación y casos de navegador del perfil.
4. `AD-40 AD-41 AD-48: catálogos comerciales y sesiones`. Agrupar los cambios compartidos de navegación, tipos y presentación al integrar sus consumidores.
5. `AD-5 AD-17 AD-19 AD-40 AD-41 AD-48 AD-15: verificar formularios y documentar trazabilidad`. Incorporar el archivo unitario transversal después de que estén presentes todos los módulos que importa.

Separar por fragmentos los archivos que mezclan pruebas de producto y compatibilidad. Acordar con el equipo la base de integración y la pertenencia de `server/seed.js` antes de publicar. La comparación no autoriza actualizar ninguna rama.

Para el cierre, agrupar `vite.config.ts`, `playwright.config.ts` y la redirección de capturas antiguas en un cambio de herramientas de prueba. Revisar el workflow PostgreSQL por separado con Franshesco. Incluir las ocho capturas revisadas y su índice de evidencias. Mantener los dos resguardos del panel como copias de conservación hasta acordar su incorporación, y excluir `.verification`, perfiles, capturas de fallos, `dist` y archivos de entorno.

La verificación de cierre obtuvo 161/161 pruebas de Node y 24/24 casos de Chrome. El build independiente y `git diff --check` aprobaron. La ejecución de GitHub Actions en el remoto sigue pendiente. El historial local permanece sobre el commit de Adel, por lo que el equipo debe acordar cómo incorporar esa base a `integracion/pruebas-equipo`.


## Cierre de validacion integrada - 19/12/2026

Los resultados anteriores y las referencias de ramas se conservan como antecedentes historicos.

### Commits locales realizados

| Commit | Alcance |
|---|---|
| 31f467b | Implementacion frontend de las siete historias |
| c76cf26 | Pruebas funcionales y de interfaz |
| 5789322 | Documentacion, trazabilidad y evidencias |
| c201143 | Aislamiento del watcher de Vite |

Se preparo una rama temporal de integracion y se combinaron los avances de los integrantes. Los nueve conflictos se resolvieron conservando las funcionalidades compartidas.

### Verificacion integrada

- Node: 224/224 pruebas aprobadas.
- TypeScript y build: correctos.
- Playwright inicial: 30/31.
- Correccion individual AD-70: 1/1.
- Playwright final: 31/31, salida cero.

La correccion de AD-70 actualiza exclusivamente la respuesta simulada de detalle para incorporar las sesiones y los agregados esperados por el frontend.

### Conservacion y pendientes

Se mantienen los respaldos y el stash de cambios PostgreSQL pendientes. Las mejoras adicionales del importador requieren coordinacion con Adel. El workflow compartido de Franshesco se conserva sin sustituir su configuracion.

La validacion local no sustituye la revision humana, la aprobacion de criterios parciales ni la ejecucion remota de CI. Al registrar este resultado, el commit de integracion y su publicacion permanecen pendientes.
