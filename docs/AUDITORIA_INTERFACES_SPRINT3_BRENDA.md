# Auditoría frontend · Brenda · 22/12/2026

Rama feature/brenda-mayhuire inicialmente limpia, cinco stashes. Tras git fetch origin, HEAD tenía cero commits exclusivos y la integración uno. Avance rápido 918821d → 8515c0d, sin conflictos. Referencia informada del PR 8 para comparar la regresión local de 249 casos Node y 42 Playwright.

## Hallazgos y decisiones

| Historia | Evidencia revisada | Incremento y límite |
|---|---|---|
| HU-09 / AD-9 | [Detalle y roster](../server/services/training-service.js), [participación](../server/routes/participation.js) | Desde Capacitaciones → Ver detalle, seleccionar inscrito y consultar. El instructor asignado puede registrar nota y observación con contrato simulado. |
| HU-10 / AD-10 | [Permisos](../server/constants.js), [inscripciones](../server/repositories/enrollment-repository.js) | Mismo detalle para emitir por inscripción. Sin persistencia, historial integral ni adjuntos verificados. |
| HU-12 / AD-12 | [Mis inscripciones](../src/ParticipationPages.tsx), [identidad](../src/participationApi.ts) | Consulta bajo demanda en cada fila propia activa. Distingue pendiente y cero. Falta comprobar aislamiento del endpoint propuesto. |
| HU-18 / AD-18 | [Panel compartido](../src/ResultPanel.tsx) | Descarga condicional desde el mismo documento. Falta PDF real autorizado y vigente. |
| HU-26 / AD-46 | [Avisos](../src/Notifications.tsx), [repositorio](../server/repositories/notification-repository.js) | Agenda de servidor y bandeja existentes. Sin recordatorios temporizados nuevos. |

El inventario histórico de API omite rutas que ya existen. Se contrastaron las rutas, servicios, repositorios y migraciones PostgreSQL 001 a 003 con las pruebas de participación. No hay recursos de evaluación, emisión ni descarga. La presencia de un permiso de certificados no implica que haya almacenamiento.

## Sprint 2 separado

AD-63 sigue sin directorio de trabajadores, sedes, áreas ni permisos específicos para AD-64. Los perfiles de participantes no reemplazan la organización. AD-69 sigue sin historial completo para AD-70. El alcance de cursos por inscripción activa deja fuera cancelaciones. Se mantienen WorkersPage y ownEnrollments sin inventar rutas nuevas de Sprint 2.

## Reproducción

Con la configuración local del README, abrir Capacitaciones como instructor asignado o coordinador, Mis inscripciones como participante y Avisos para la agenda. Las acciones de escritura dependen de una consulta válida. Para ver los contratos simulados usar npm run build y npm run test:ui -- tests/results-ui.spec.ts con PostgreSQL exclusivo para pruebas. [Contratos](CONTRATOS_API_BRENDA_SPRINT3.md) · [Matriz](MATRIZ_UNITARIAS_SPRINT3_BRENDA.md) · [Ejecución](PRUEBAS.md). Revisión técnica por IA, pendiente validación humana y CI.


## Actualización posterior a la integración

Validación local del 22/12/2026 sobre el commit ab49eb8.

- HU-09: evaluación real con escala de 0 a 20.
- HU-10: emisión persistente y elegibilidad verificada.
- HU-12: consulta de resultados con autorización.
- HU-18: descarga autenticada de PDF.
- HU-26: avisos internos y recordatorios de 24 horas.
- PostgreSQL: migración 004 integrada.
- Node: 267 pruebas aprobadas.
- Playwright: 47 pruebas aprobadas.
- Total: 314 pruebas aprobadas, cero fallos.
- TypeScript y Vite: compilación satisfactoria.

Las observaciones anteriores corresponden a la etapa
histórica del desarrollo frontend y TDD.
Las reglas de negocio requieren aprobación del equipo.
La revisión humana, CI remoto y despliegue siguen pendientes.
