# Trazabilidad del incremento de Adel

13/12/2026, America/Lima. Las asociaciones Jira se tomaron del encargo.
CA remite a `docs/CRITERIOS_ACEPTACION.md`; cada fila expresa el alcance probado,
no sustituye criterios pendientes de validación. Evidencia común final:
`final-check.txt`/estado (133 aprobadas), `final-ui.txt`/estado (14 aprobadas).
Ninguna fila implica revisión humana o integración de cambios nuevos a main.

| HU → Jira padre → subtarea | Criterio | Archivo de código | API | Caso / archivo de prueba | Resultado y evidencia |
|---|---|---|---|---|---|
| 05→AD5→AD49 | CA05-1 elegir registrado y vincular | training-service.checkInstructor, training-repository | GET instructors; POST/PUT trainings | CP03 sprint2-instructors | API y consulta persistida aprobadas; final-check |
| 05→AD5→AD49 | CA05-2 rechazar no elegible/sin permiso | training-service, rutas trainings | PUT trainings/:id | CP03, api/security previos | Rechazos sin cambiar capacitación; final-check |
| 05→AD5→AD49 | CA05-3 reemplazo/desasignación e historia | updateTraining existente | PUT trainings/:id | CP03; ui inactivo→reemplazar/desasignar previas | ID conservado; final-check/final-ui |
| 17→AD17→AD51 | CA17-1 alta/edición/consulta | instructor-service, instructor-validation, repositorios users/roles previos | GET detalle/POST/PUT instructors | sprint2-instructors: coordinador y perfil editable | Aprobado; instructores-cupos-revision y final-check |
| 17→AD17→AD51 | CA17-2 datos y privilegios | parseInstructorInput, actor/instructor/assertRoleSafe | POST/PUT instructors | duplicados/CSRF/roles alterados/revocación durante hash | Aprobado; RED404→GREEN201 y final-check |
| 17→AD17→AD51 | CA17-3 historia al desactivar | instructor-service.update, sessions.revokeUser | PUT instructors/:id | desactivar conserva ID/roles/trainings | Aprobado, sin borrar historia; final-check |
| 19→AD19→AD53 | CA19-1 capacidad/conteos | capacity-service, capacity/training-repository | GET/PUT trainings, dashboard | unidad calculateAvailableSeats; API reducción/dashboard | Aprobado; final-check |
| 19→AD19→AD53 | CA19-2 reducción inferior | updateTraining,004trigger | PUT trainings/:id | sprint2-capacity: API y SQL reducción | 409 y capacidad conservada; final-check |
| 19→AD19→AD53 | CA19-3 lleno/cancelado/concurrencia | assertAvailableSeat,004triggers | No API inscripción en entrega | CP04 puerto/SQL, reactivación/movimiento, dos workers | Aprobado en capas compartidas; HTTP HU06 pendiente; final-check |
| 20→AD40→AD55 | CA20-1 crear/asociar/consultar | commercial service/repository,005 | POST/GET brands; PUT brands/:id/trainings/:trainingId | commercial CP20-V y vínculo | Aprobado; catalogos-green/final-check |
| 20→AD40→AD55 | CA20-2 vacíos/duplicados/inexistentes | commercial-validation y UNIQUE normalized_name | POST/PUT brands y vínculo | CP20-I, unidad Unicode, relaciones inexistentes | Aprobado según clave provisional; final-check |
| 20→AD40→AD55 | CA20-3 opcional/historia | training_brands, updateBrand | PUT brands/:id; GET relación | CP20-L desactivar conserva vínculo, Training sin marca | Aprobado; decisión comercial pendiente, final-check |
| 21→AD41→AD57 | CA21-1 nombre/período/asociación | commercial service/repository,005 | POST campaigns; PUT campaigns/:id/trainings/:trainingId | CP21-V/I/L | Aprobado; catalogos-green/final-check |
| 21→AD41→AD57 | CA21-2 calendario/relación/atomicidad | parseCampaignInput, transaction | POST campaigns y vínculo | unidad fechas, inexistentes, rollback | Aprobado; final-check |
| 21→AD41→AD57 | CA21-3 un día/sin campaña | training_campaigns opcional | GET campaigns/:id/trainings | CP21-V/I/L | Un día y opcional aprobado; superposición/N:M provisionales; final-check |
| 28→AD48→AD59 | CA28-1 registrar/consultar existente | session-service/repository,006 | GET/POST trainings/:id/sessions; GET detalle | sprint2-sessions primer caso | ID real y persistencia aprobados; tdd-sesiones-green/final-check |
| 28→AD48→AD59 | CA28-2 inválidos/fuera intervalo | session-validation y triggers006 | POST sessions | reglas unidad y API inválidos/permisos | Aprobado; sesiones-estados-migraciones/final-check |
| 28→AD48→AD59 | CA28-3 límites/duplicado/conservar | UNIQUE(training_id,date); hasSessionsOutside | POST sessions; PUT Training | límites/incompletos/reprogramación/SQL | Aprobado con una sesión diaria; asistencia pendiente de HU08; final-check |
| 15→AD15→AD61 | CA15-1 estado y filtro | parseTrainingQuery,searchTrainings existentes | GET trainings?status= | sprint2-states + regresión | Aprobado; final-check |
| 15→AD15→AD61 | CA15-2 filtro desconocido | training-validation existente | GET trainings?status=desconocido | sprint2-states | 422 field status, sin ampliación acceso; final-check |
| 15→AD15→AD61 | CA15-3 transición persistida | TRANSITIONS/updateTraining existentes | PUT/GET trainings | sprint2-states + matriz25pares conservada | Aprobado; final-check y UI terminales |
| AD76 | Migrar sin perder datos |004/005/006 y migrador previo | Arranque/DB aislada | sprint2-migrations, capacity/commercial migración y tests previos | Preservación/reapertura/FK aprobadas; final-check |
| AD76 | Atomicidad/rollback | transaction y auditoría previos coordinados por nuevos servicios | Escrituras nuevas | fallos de auditoría y rollback cupos/sesión/catálogos | Aprobado sin efectos parciales; final-check |
| AD76 | Regresión y CI | app montaje; tests/*.test.js; ci.yml conservado | Comandos npm | Node133 y Playwright14 | Local aprobado; Actions remoto no ejecutado ni atribuido |

Antes: asignación, elegibilidad, estados, validación general, sesiones auth,
Repository, Observer/outbox y frontend eran aportes existentes. Nuevo: perfil
instructor acotado, cupos reales y defensas, catálogos/vínculos, sesiones y37
pruebas. El informe distingue esa procedencia. Revisión técnica independiente
por IA en REVISION_TECNICA_IA.md; revisión humana e integración pendientes.
