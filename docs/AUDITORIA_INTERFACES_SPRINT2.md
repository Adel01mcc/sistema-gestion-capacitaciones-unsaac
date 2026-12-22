# Auditoría individual y AD-74 · 14 de diciembre de 2026

Rama feature/brenda-mayhuire, base local 99736e7. Trabajo frontend revisado por IA y comprobado localmente. Ninguna historia se declara Hecha. Jira, la rama de integración y main no se modificaron. El contrato [propuesto por Franshesco](CONTRATOS_API_FRANSHESCO_SPRINT2.md) orienta las interfaces pendientes. Las cifras de la primera auditoría se mantienen como antecedente.

## Matriz de trazabilidad y aceptación

| Tarea y necesidad | Criterios observables | Archivos en src | Casos de la [matriz unitaria](MATRIZ_UNITARIAS_SPRINT2.md) | Prueba en Chrome y dependencia |
|---|---|---|---|---|
| AD-64 / HU-22. Como gestor quiero ubicar a un trabajador por sede y área | Filtrar y paginar. Cambiar sede limpia el área. Exigir cuenta y catálogos activos. Crear con user_id y modificar exclusivamente la asignación. Consultar otra vez antes de presentar la fila | WorkersPage.tsx, organization.ts | 1–11, 25 | Alta, edición y búsqueda con respuestas controladas. AD-63 de Franshesco |
| AD-66 / HU-06. Como gestor quiero inscribir a una persona existente | Seleccionar curso y participante, verificar duplicados y cupos, conservar selección ante 409 y actualizar nómina tras alta confirmada | ParticipationPages.tsx, participation.ts, participationApi.ts | 12–16, 26–28 | 409 y 201 simulados. AD-65 de Franshesco y AD-53 de Adel |
| AD-68 / HU-07. Como instructor quiero ver mis asignaciones | Consultar fechas, horario, estado, páginas y detalle dentro del alcance de sesión. Recuperar listado o detalle tras error. Distinguir vacío de error | Trainings.tsx, trainingViews.ts | 42–50 | Inicio de sesión real, listado y detalle locales. Error 500 simulado. Alcance adicional en tests/security.test.js. Validar AD-67 con Franshesco |
| AD-70 / HU-11. Como participante quiero consultar mis inscripciones | Paginar sin enviar identidad, diferenciar los dos estados, mantener visible una cancelada sin detalle y abrir una vigente | ParticipationPages.tsx, trainingViews.ts | 29, 51–56 | Listado y detalle simulados. AD-69 de Franshesco y autorización de detalle |
| AD-72 / HU-08. Como instructor quiero registrar y corregir asistencia | Seleccionar sesión y nómina activa. Consultar marcas, enviar solo cambios, conservar ID y borrador ante conflicto, consultar otra vez | ParticipationPages.tsx, participation.ts, participationApi.ts | 17–24, 30–36 | Lote con dos marcas, rechazo, corrección y recarga simulados. AD-71 de Franshesco y AD-59 de Adel |
| AD-74. Como Product Owner quiero rastrear el alcance | Vincular cada criterio con su evidencia, distinguir propuesta y función comprobada, identificar responsable de cada dependencia | Requisitos, trazabilidad, pruebas y decisiones | 37–41 son regresión HU-03/04 previa | Revisión humana y aceptación del equipo pendientes |

Los escenarios nuevos están en [participationScenarios.ts](../tests/participationScenarios.ts), registrados desde [ui.spec.ts](../tests/ui.spec.ts). La interfaz productiva consume el cliente HTTP sin respuestas de sustitución. Para reproducir AD-64, 66, 70 y 72 mientras faltan las rutas, ejecutar Playwright. La sesión administrativa ordinaria no concede automáticamente workers.manage. La interfaz respeta los permisos entregados.

## Hechos comprobados y propuestas pendientes

- AD-68 usa GET /api/trainings y GET /api/trainings/:id reales. Las cuentas y la persistencia son ficticias y aisladas. Los permisos globales siguen prevaleciendo sobre teaching.manage. Las consultas de cursos y usuarios de AD-66 también existen en el servidor. La nómina y el alta todavía no existen. El detalle actual no aporta sesiones reales.
- Los listados usan data y meta. Los selectores y la nómina recorren las páginas de 100 filas. Se evita validar duplicados solo con la primera página. Si los catálogos crecen habrá que medir carga y acordar búsquedas remotas. Las vistas de trabajadores, cursos y consulta propia ofrecen paginación visible.
- AD-64 requiere workers.manage y acceso al selector general de identidades, hoy restringido a users.manage. Acordar un selector mínimo autorizado con AD-63. El campo id de la ficha se usa como identificador de edición. Confirmar si coincide con user_id. No se concede un permiso desde el navegador.
- Pendientes de decisión la reactivación de inscripciones, el alta durante un curso en marcha y la política por sede. Se bloquean actividades finalizadas o canceladas. La respuesta 409 del servidor tiene prioridad sobre los cupos observados.
- AD-72 asume sesiones con id, training_id, date y title. Confirmar nombres con Adel. El cliente no inventa sesiones. Se rechaza repetir una inscripción dentro de un mismo lote. Para corregir, el servidor debe mantener el ID original. Queda por verificar atomicidad, autorización y concurrencia reales.
- PostgreSQL no se instaló ni migró. La paridad exige probar con bases aisladas la equivalencia de roles, identificadores numéricos, paginación, fechas, última plaza concurrente, unicidad, corrección y reversión de lotes. Las pruebas unitarias no dependen del motor.

## Comparación de resultados

| Corte | Node aprobadas / fallidas | Chrome aprobadas / fallidas | Total aprobado | Diferencia del total |
|---|---|---|---|---|
| Antes | 96 / 0 | 14 / 0 | 110 | Base |
| Primera auditoría | 106 / 0 | 16 / 0 | 122 | +12 |
| Interfaces actuales | 152 / 0 | 21 / 0 | 173 | +51 frente a 122, +63 frente a 110 |

Los 96 nombres iniciales y los 16 de navegador de la auditoría siguen presentes. La diferencia de 46 en Node respecto de la auditoría combina 39 casos adicionales y siete que resultan de separar comprobaciones antes agrupadas. Se conservaron las reglas de las cinco pruebas de participación originales. Las 56 unitarias seleccionadas ya se incluyen en las 152. La medición de 59 aserciones corresponde solo a esa selección. No se midió cobertura de líneas.

| Tarea | Casos | Aserciones |
|---|---:|---:|
| AD-64 | 12 | 12 |
| AD-66 | 8 | 11 |
| AD-68 | 9 | 9 |
| AD-70 | 7 | 7 |
| AD-72 | 15 | 15 |
| Cinco tareas | 51 | 54 |
| Regresión de título HU-03/04 | 5 | 5 |

## Inventario del incremento posterior a la primera auditoría

- Navegación, permisos y estilos en App.tsx y styles.css. Vista de cursos y detalle con reintento en Trainings.tsx. El formateo de fecha de components.tsx se reutiliza desde trainingViews.ts. En api.ts se sustituyeron propiedades de parámetros del constructor por campos explícitos compatibles con la ejecución TypeScript nativa de Node.
- WorkersPage.tsx y ParticipationPages.tsx contienen vistas reales. ParticipationControls.tsx concentra selectores, cancelación de consultas y reintentos. organization.ts, participation.ts y trainingViews.ts contienen reglas y transformación. participationTypes.ts define los tipos. participationApi.ts centraliza las solicitudes. El prototipo previo queda sin importación desde la aplicación.
- Pruebas nuevas en organization.test.js, participationApi.test.js, trainingViews.test.js y participationScenarios.ts. Se ampliaron participation.test.js y ui.spec.ts. demo-entry.tsx monta el componente antiguo solo en una prueba. title.test.js se conserva.
- Actualizaciones en REQUISITOS, TRAZABILIDAD, DECISIONES_TECNICAS, PRUEBAS, capítulo 08 y bitácora. Se incluyen esta auditoría, matriz, informe individual, PDF, guion y [evidencias de ejecución](evidencias/sprint2/interfaces/).
- Cambios pendientes anteriores de AD-73, separados para Franshesco: .github/workflows/ci.yml y playwright.config.ts. En este incremento se conservaron ambos sin nuevas ediciones. Sigue pendiente la ejecución remota en Ubuntu con npm ci y Chromium. No se modificaron server, la configuración de persistencia, package.json ni el bloqueo de dependencias.

## Antes de integrar

Revisar los permisos del selector de cuentas, probar los cuatro contratos pendientes con el backend integrado, confirmar las decisiones de negocio, ejecutar la CI remota, realizar revisión humana y aplicar la Definition of Done. Mantener fuera de Git la copia portátil, los respaldos de .verification, configuraciones privadas y bases locales. Conservar separadas las evidencias y el Laboratorio 10 previos. El flujo de trabajo hacia main todavía requiere autorización.

## AD-74 · Auditoría sobre 75b63bf, 22/12/2026

Esta sección actualiza los diagnósticos históricos sin sustituir sus evidencias. Se revisaron las rutas Express, constantes, servicios de capacitación, inscripción y asistencia, repositorios, pantallas, clientes y pruebas del Sprint 2. El avance rápido desde c3e9b9e solo incorporó el merge ya existente de integración. Ambos árboles eran iguales.

| Área | Antes | Resultado local |
| --- | --- | --- |
| [AD-64](https://unsaac-team-vkzuhjfb.atlassian.net/browse/AD-64), HU-22 | WorkersPage, organization y saveWorker ya validaban selección y cuerpo. Faltan rutas y workers.manage. | Se mantuvo la interfaz. El cambio de sede limpia el área. Alta, filtro, modificación e identidad se ejercitan con mocks. Historial y persistencia sin verificar. |
| [AD-66](https://unsaac-team-vkzuhjfb.atlassian.net/browse/AD-66), HU-06 | GET de nómina inexistente, acceso por people.manage y directorio /users que coordinación no puede leer. | Se usa el detalle real, /participants y el permiso trainings.manage. Se comprueban alta, cupo y conservación del ID al reactivar. |
| [AD-68](https://unsaac-team-vkzuhjfb.atlassian.net/browse/AD-68), HU-07 | Listado y detalle ya funcionaban en Trainings. | Se conservan. Instructor con teaching.manage ve asignadas y participante con learning.view ve inscripciones activas. Las cuentas con permisos globales tienen un alcance mayor. El error y reintento del instructor se prueban por simulación. |
| [AD-70](https://unsaac-team-vkzuhjfb.atlassian.net/browse/AD-70), HU-11 | OwnPage usaba GET /enrollments inexistente. | Se consultan capacitaciones y detalles autorizados. Solo filas con participant_id de la sesión. Nombre, programación, estado y detalle activo. Las canceladas devueltas se muestran sin detalle. El historial completo depende de AD-69. |
| [AD-72](https://unsaac-team-vkzuhjfb.atlassian.net/browse/AD-72), HU-08 | Mismo GET inexistente. La confirmación exigía IDs y orden del lote, pero el servidor devuelve todas las marcas con enrollment_id y status. | Una consulta de detalle da sesiones y nómina. Se excluyen bajas. La corrección se comprueba por inscripción y estado, después se vuelve a consultar. Sin marca difiere de ausente. |

[AD-7](https://unsaac-team-vkzuhjfb.atlassian.net/browse/AD-7) habla de trabajador y deja pendiente su relación con una cuenta, el acceso de encargados y períodos. El reparto instructor/participante es el alcance implementado en [requisitos](REQUISITOS.md), no una decisión nueva de negocio. [AD-11](https://unsaac-team-vkzuhjfb.atlassian.net/browse/AD-11) exige que el cambio de programación sea visible al consultar de nuevo. No se implementó sincronización en tiempo real.

### Contratos propuestos para solicitar a Franshesco

Los siguientes contratos son pendientes, no rutas publicadas. Prefijo común `/api`, sesión HttpOnly, CSRF para escrituras. Colecciones con `{data: T[], meta: {page,pageSize,total,totalPages}}`, páginas desde 1, orden determinista. Los ID son enteros positivos, nombres cadenas y active booleano. Errores `{error:{message,fields?}}` con 401 sin sesión, 403 sin permiso o CSRF inválido, 404 por recurso no disponible, 409 por conflicto y 422 por validación.

**AD-63 / HU-22.** Incorporar y asignar explícitamente `workers.manage` al rol autorizado. La cuenta de proveedor no concede este acceso.

| Método y ruta | Solicitud y respuesta esperada |
| --- | --- |
| GET /sites?page=1&pageSize=100 | 200, lista de {id,name,active}. |
| GET /areas?site_id=1&page=1&pageSize=100 | 200, lista de {id,site_id,name,active} limitada a la sede. |
| GET /users?page=1&pageSize=100 | Actualmente requiere users.manage. Acordar una proyección mínima de identidades {id,first_name,last_name,active} para personal autorizado o un directorio dedicado. No conceder administración de usuarios solo para asignar trabajadores. |
| GET /workers?page=1&pageSize=20&search=texto&site_id=1&area_id=2 | Filtros opcionales. 200, lista de Worker con {id,first_name,last_name,active,site_id,area_id,site_name,area_name}. |
| POST /workers | {user_id,site_id,area_id} → 201 {data:Worker}. Identidad activa y única, sede y área activas y compatibles. |
| PUT /workers/:id | {site_id,area_id} → 200 {data:Worker}. Rechazar cambio de identidad, mantener ID, relaciones e historial y auditar la reasignación en la misma transacción. |

**AD-69 / HU-11.** GET `/api/enrollments?page=1&pageSize=20` con `learning.view`. Inferir participante de la sesión, sin aceptar selector de otra identidad. Responder 200 paginado, incluyendo activas y canceladas, con filas `{id,participant_id,training_id,status,training}`. El estado es `inscrito` o `cancelado`. El objeto training tiene `id,code,title,start_date,end_date,start_time,end_time,status,instructor_name,modality,location`, fechas ISO, horas HH:mm e instructor nullable. Devolver programación vigente, lista vacía con total cero cuando corresponda y ninguna nómina ajena. Mantener el control de acceso al detalle. La cancelación no concede acceso al curso. No se necesita otro GET de nómina para AD-66/72.

Fuentes ejecutables en [participationApi](../src/participationApi.ts), [ParticipationPages](../src/ParticipationPages.tsx), [rutas](../server/routes/participation.js) y [alcance](../server/services/training-service.js).
