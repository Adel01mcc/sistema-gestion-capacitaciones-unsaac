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
