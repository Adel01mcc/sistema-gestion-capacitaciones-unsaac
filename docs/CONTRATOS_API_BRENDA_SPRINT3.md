# Sprint 3 · Contratos para revisión con Franshesco

> **Actualización en dev/franshesco.** El contrato individual de este documento está conectado a la API del Sprint 3. [API integrada y autorización](API.md). Las observaciones siguientes corresponden al estado anterior.

Auditoría del 22/12/2026 en 8515c0d. Las cuatro rutas de la primera tabla son propuestas. No hay aceptación registrada ni migraciones para notas o documentos. El cliente solicita datos al pulsar Consultar resultados. Si la API responde 404, informa que el servicio o el registro no está disponible y mantiene ocultas las mutaciones. Sin datos inventados en producción.

## Propuesta de recursos individuales

Prefijo /api de misma procedencia. Sesión HttpOnly y X-CSRF-Token en PUT y POST mediante [request](../src/api.ts). Identificadores enteros positivos. El cliente nunca envía la identidad del titular ni el nombre de un archivo. Sin paginación para objetos individuales.

| HU / Jira | Método y ruta | Entrada y respuesta propuesta | Autorización que debe comprobar Express |
|---|---|---|---|
| HU-09 / AD-9 | PUT /enrollments/:id/evaluation | {grade: string, observation: string} → 200 {data: Result} | teaching.manage e instructor asignado, inscripción activa |
| HU-10 / AD-10 | POST /enrollments/:id/certificate | {type: "certificado" o "constancia"} → 201 {data: Result} | certificates.manage, ámbito de la capacitación, oferta y elegibilidad verificadas |
| HU-12 / AD-12, AD-9, AD-10 y AD-18 | GET /enrollments/:id/results | 200 {data: Result}, sin cuerpo de solicitud | learning.view y titular, o gestor autorizado según las filas anteriores. Confirmar visibilidad de nota, observación y documento por rol |
| HU-18 / AD-18 | GET /certificates/:id/download | 200 application/pdf, Content-Disposition attachment y Cache-Control private, no-store | Comprobar titular o permiso explícito, vigencia y archivo asociado en cada petición |

[Tipos y validación](../src/results.ts) · [Cliente HTTP](../src/resultsApi.ts). Ejemplo sintético de consulta pendiente, con asistencia cero.

```json
{"data":{"enrollment_id":7,"evaluation":null,"attendance":0,"certificate":null}}
```

- evaluation admite null o {grade: string, observation: string}. «0» se muestra tal como llega. Texto no vacío es una propuesta de transporte. Acordar escala, representación, precisión, extremos, aprobación, obligatoriedad de observación y correcciones antes de integrar. No se fijaron umbrales.
- attendance admite number o null. Acordar unidad y cálculo. La consulta existente por sesión sigue disponible. certificate admite null o {id: number, type: "certificado" | "constancia", issued_at: string ISO 8601 con zona, downloadable: boolean}. La relación propuesta es una emisión por inscripción, conservando su historial. Validar unicidad concurrente, anulación, reemisión y reglas de asistencia, nota y estado en servidor. No hay subida ni almacenamiento local.
- Los errores JSON siguen {error:{message,fields?}}. Prever 400 por estructura, 401 por sesión, 403 por autorización o CSRF, 404 para recurso inaccesible o ausente, 409 por duplicidad o conflicto, 422 para reglas y 5xx para fallo interno. Los rechazos deben conservar el registro anterior. El cliente permite reconsultar antes de reenviar. La descarga exige HTTP 200, MIME PDF y cabecera %PDF-, sin redirecciones. Esa comprobación no certifica legibilidad.

## Servicios reales reutilizados

GET /trainings?page=N&pageSize=… y GET /trainings/:id aportan cursos e inscripciones. Se conserva la paginación del catálogo y el detalle aporta la lista de inscritos. Mis inscripciones filtra por participant_id de sesión antes de ofrecer la consulta. La interfaz no sustituye el control de propiedad en servidor.

HU-26 / AD-46 usa GET /dashboard → {data:{upcoming: Training[], …}}. La [consulta](../server/repositories/training-repository.js) limita a cinco actividades desde hoy, planificadas o programadas, según ámbito. Avisos muestra solo programadas con título, fecha y hora. No hay filtro horario intradía ni garantía de cubrir todas las programadas. GET /notifications?page=N&pageSize=10 conserva {data,meta}, PATCH /notifications/:id/read conserva lectura y POST /notifications/retry sigue restringido a trainings.manage. La bandeja conserva el historial. Acordar ventana, destinatarios, zona horaria, reprogramación e idempotencia de recordatorios con Franshesco. No se agregó otro emisor.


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
