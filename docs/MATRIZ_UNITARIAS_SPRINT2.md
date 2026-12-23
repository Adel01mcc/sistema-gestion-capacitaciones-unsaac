# AD-74 · Matriz de pruebas unitarias del 14/12/2026

El número corresponde al orden de [unit.txt](evidencias/sprint2/interfaces/unit.txt). Cada caso pasó en Node 24.16.0. Las pruebas de servicios sustituyen fetch solo durante el caso. Una aserción aprobada comprueba el resultado esperado de la fila.


## [tests/organization.test.js](../tests/organization.test.js)

| Nº | Tarea | Función | Entrada | Resultado esperado | assert | Observado |
|---|---|---|---|---|---|---|
| 1 | AD-64 | changeSite | 1/5 → sede 2 | área 0 | deepEqual | Aprobada |
| 2 | AD-64 | changeSite | 1/5 → sede 1 | área 5 | deepEqual | Aprobada |
| 3 | AD-64 | workerBody | sede 0 | error de sede | throws | Aprobada |
| 4 | AD-64 | workerBody | área 0 | error de área | throws | Aprobada |
| 5 | AD-64 | workerBody | sede 3, área de 1 | rechazo | throws | Aprobada |
| 6 | AD-64 | workerBody | área inactiva | rechazo | throws | Aprobada |
| 7 | AD-64 | workerBody | identidad 1.5 | rechazo | throws | Aprobada |
| 8 | AD-64 | workerBody | usuario 4, sede 1, área 5 | tres identificadores | deepEqual | Aprobada |
| 9 | AD-64 | workerBody | ficha con roles | solo sede y área | deepEqual | Aprobada |
| 10 | AD-64 | workerPath | A & B, página 2 | A+%26+B y dos filtros | equal | Aprobada |
| 11 | AD-64 | workerPath | sin sede, búsqueda en blanco | solo página y tamaño | equal | Aprobada |

## [tests/participation.test.js](../tests/participation.test.js)

| Nº | Tarea | Función | Entrada | Resultado esperado | assert | Observado |
|---|---|---|---|---|---|---|
| 12 | AD-66 | enrollmentBody | participante 4 | solo participant_id | deepEqual | Aprobada |
| 13 | AD-66 | enrollmentBody | 0 | selección requerida | throws | Aprobada |
| 14 | AD-66 | enrollmentBody | -1, NaN, 1.2 y texto | cuatro rechazos | throws ×4 | Aprobada |
| 15 | AD-66 | enrollmentBody | 4 ya inscrito | duplicidad | throws | Aprobada |
| 16 | AD-66 | enrollmentBody | 0 cupos | sin plazas | throws | Aprobada |
| 17 | AD-72 | attendanceBody | 21 presente con autor y 22 ausente | orden conservado sin autor | deepEqual | Aprobada |
| 18 | AD-72 | attendanceBody | 21 tardanza | tardanza | equal | Aprobada |
| 19 | AD-72 | attendanceBody | sin filas | rechazo | throws | Aprobada |
| 20 | AD-72 | attendanceBody | 21 dos veces | rechazo | throws | Aprobada |
| 21 | AD-72 | attendanceBody | 21 fuera de [22] | rechazo | throws | Aprobada |
| 22 | AD-72 | attendanceBody | segunda marca desconocida | rechazo completo | throws | Aprobada |
| 23 | AD-72 | attendanceBody | 2000 filas | dividir lote | throws | Aprobada |
| 24 | AD-72 | attendanceBody | 1550 filas, 20 ausentes | 65536 bytes aceptados | equal | Aprobada |

## [tests/participationApi.test.js](../tests/participationApi.test.js)

| Nº | Tarea | Función | Entrada | Resultado esperado | assert | Observado |
|---|---|---|---|---|---|---|
| 25 | AD-64 | saveWorker | PUT sede 1, respuesta 3 | sin confirmación | rejects | Aprobada |
| 26 | AD-66 | enroll | curso 10, persona 4 | POST ruta y cuerpo exactos | deepEqual | Aprobada |
| 27 | AD-66 | enroll | 409 sin cupo | HTTP 409 y mensaje | rejects | Aprobada |
| 28 | AD-66 | enroll | solicitud 4, respuesta 7 | sin confirmación | rejects | Aprobada |
| 29 | AD-70 | request / ownPath | 403 | error con mensaje | rejects | Aprobada |
| 30 | AD-72 | checkMarks | sesión 2, ID 8, tardanza | ID 8 | equal | Aprobada |
| 31 | AD-72 | checkMarks | ID 8 sustituido por 9 | rechazo | throws | Aprobada |
| 32 | AD-72 | checkMarks | sesión 2 distinta de 7 | rechazo | throws | Aprobada |
| 33 | AD-72 | checkMarks | respuesta vacía a corrección | rechazo | throws | Aprobada |
| 34 | AD-72 | saveMarks | 3 modificado, 4 intacto | PUT de 3 únicamente | deepEqual | Aprobada |
| 35 | AD-72 | errorMessage | 422 en records.0.status | campo y mensaje | equal | Aprobada |
| 36 | AD-72 | saveMarks | 409 sesión cerrada | rechazo HTTP | rejects | Aprobada |

## [tests/title.test.js](../tests/title.test.js)

| Nº | Tarea | Función | Entrada | Resultado esperado | assert | Observado |
|---|---|---|---|---|---|---|
| 37 | HU-03/04 | validateTrainingForm | espacios | error de título | deepEqual | Aprobada |
| 38 | HU-03/04 | validateTrainingForm | ab con espacios | error de título | deepEqual | Aprobada |
| 39 | HU-03/04 | validateTrainingForm | abc | sin error | deepEqual | Aprobada |
| 40 | HU-03/04 | validateTrainingForm | 160 caracteres | sin error | deepEqual | Aprobada |
| 41 | HU-03/04 | validateTrainingForm | 161 caracteres | error de título | deepEqual | Aprobada |

## [tests/trainingViews.test.js](../tests/trainingViews.test.js)

| Nº | Tarea | Función | Entrada | Resultado esperado | assert | Observado |
|---|---|---|---|---|---|---|
| 42 | AD-68 | trainingRow | instructor nulo | Sin asignar | equal | Aprobada |
| 43 | AD-68 | trainingRow | 21 y 22 de enero | ambas fechas correctas | match | Aprobada |
| 44 | AD-68 | trainingRow | inicio y fin iguales | fecha única | equal | Aprobada |
| 45 | AD-68 | trainingRow | 08:10 y 11:45 | rango con minutos | equal | Aprobada |
| 46 | AD-68 | trainingRow | en_curso | En curso | equal | Aprobada |
| 47 | AD-68 | trainingsPath | 3, A+B y programada | parámetros sin instructor | equal | Aprobada |
| 48 | AD-68 | listState | 0 filas | empty | equal | Aprobada |
| 49 | AD-68 | listState | error y 3 filas | error | equal | Aprobada |
| 50 | AD-68 | listState | cargando, 0 filas | loading | equal | Aprobada |
| 51 | AD-70 | enrollmentRows | inscripción 3, curso 12 | título y detalle activo | deepEqual | Aprobada |
| 52 | AD-70 | enrollmentRows | inscrito y curso cancelado | dos etiquetas distintas | deepEqual | Aprobada |
| 53 | AD-70 | enrollmentRows | inscripción cancelada | visible sin detalle | deepEqual | Aprobada |
| 54 | AD-70 | enrollmentRows | curso 11 frente a 12 | sin detalle | equal | Aprobada |
| 55 | AD-70 | enrollmentRows | sin inscripciones | lista vacía | deepEqual | Aprobada |
| 56 | AD-70 | ownPath | página 2 | 20 filas sin participant_id | equal | Aprobada |

## AD-74 · Ampliación del 22/12/2026

Los números históricos anteriores identifican otra revisión. Actualmente las pruebas de formulario se ubican en [participation-forms.test.js](../tests/participation-forms.test.js). [participation.test.js](../tests/participation.test.js) ejercita integración y persistencia.

| Caso añadido en [participationApi.test.js](../tests/participationApi.test.js) | Entrada y aserción | Evidencia |
| --- | --- | --- |
| AD-72 confirmación del cambio | Respuesta compacta con otra fila. Solo se confirma la marca enviada. | RED → GREEN |
| AD-72 respuesta contradictoria | Se envía tardanza y se recibe ausente. Se exige rechazo explícito del lote. | RED → GREEN |
| AD-66 reactivación | Inscripción cancelada, identidad existente y plaza libre. Se envía un POST. | RED → GREEN |
| AD-66/72 curso incorrecto | El detalle contiene una sesión ajena. Debe rechazarse. | Regresión |
| AD-66 identidad incorrecta | El PATCH devuelve otra persona. No confirmar. | Regresión |
| AD-70 permisos mixtos | Dos personas en el detalle, solo una propia. Conservar metadatos y no enviar participant_id. | Regresión |
| AD-70 sin registros | Lista vacía. No consultar detalles. | Regresión |

Estos siete casos sustituyen fetch localmente. Las comprobaciones de PostgreSQL y navegador se contabilizan por separado. El subconjunto de cinco archivos de frontend pasó 61/61 en Node 24.16.0, incluidas pruebas puras y con transporte simulado. Los casos AD-64 existentes verifican alta, filtros, sede, área activa y ausencia de identidad y roles en PUT. No demuestran persistencia. Comandos en [Pruebas](PRUEBAS.md).
