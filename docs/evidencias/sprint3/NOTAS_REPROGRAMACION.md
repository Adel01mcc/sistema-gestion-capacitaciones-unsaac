# HU-27 — Reprogramación de capacitaciones pendientes

22/12/2026, America/Lima. Base de implementación: `ab49eb8`, conservando la
integración de Franshesco y las migraciones 001–004. La preparación de rama y la
línea base corresponden a la coordinación central; no se inventa una revisión
humana ni se modifica Jira. Implementación asistida por IA.

## Diseño acordado antes de implementar

`PATCH /api/trainings/:id/reschedule` recibe exactamente `start_date`, `end_date`,
`start_time`, `end_time` y `reason`. El motivo se recorta y exige entre 1 y 500
caracteres. Reutiliza la validación de calendario/horas existente. Requiere
sesión, CSRF y `trainings.manage` actual. Solo admite `planificada`/`programada`.

La transacción bloquea la capacitación padre y vuelve a consultar al actor.
Rechaza un intervalo idéntico o sesiones fuera del intervalo nuevo. Actualiza
solo las cuatro fechas/horas y `updated_at`: conserva identidad, estado,
instructor, capacidad, inscripciones, asistencia y demás relaciones. No traslada
sesiones automáticamente ni inventa confirmaciones del instructor.

Cambio, registro histórico, auditoría y `training.updated` se confirman juntos.
La entrega de avisos usa el Observer/outbox existente después del commit. No
incluye el motivo en el evento de notificación; una entrega fallida conserva el
evento pendiente y no revierte una reprogramación ya confirmada.

Respuesta: `{data:{training,rescheduling}}`. El registro contiene `id`,
`training_id`, `changed_by`, `origin`, `reason`, `before`, `after`, `created_at`.
`before`/`after` contienen los cuatro campos de intervalo. Motivos/actor provienen
de entrada validada y sesión, nunca de identificadores elegidos por el cliente.

`GET /api/trainings/:id/reschedulings?page=1&pageSize=20` devuelve `{data,meta}`
ordenado del más reciente al más antiguo. Solo un gestor o instructor asignado
con `teaching.manage` consulta los motivos. El permiso de consulta global por
sí solo y la condición de participante no conceden este acceso.

## Compatibilidad y decisiones de persistencia

La edición general HU-04 conserva su contrato. Coordinación central incorporará
el helper `insertRescheduling(db,trainingId,before,after,actorId,timestamp,reason,
origin='reschedule')` exclusivamente cuando cambie el intervalo desde PUT.
Ese registro identifica `origin='general_edit'`, con `reason=null`: no se fabrica
un motivo. PUT sobre `en_curso` mantiene su regla previa y no se presenta como
la reprogramación de una capacitación pendiente de HU-27. PUT sin cambio de
intervalo no crea este historial.

Alternativas evaluadas: bloquear cambios temporales del PUT rompería la
interfaz existente; un motivo automático atribuiría al usuario una explicación
que no dio. El origen explícito conserva trazabilidad y distingue ambas rutas.

La migración incremental `006_rescheduling.sql` crea `training_reschedulings`,
sin reconstruir tablas. Usa identidad BIGINT segura, FK, CHECK de calendario,
horas, intervalos distintos y motivo; solo `general_edit` admite motivo nulo.
Se habilita RLS y se revoca acceso de PUBLIC/anon/authenticated a tabla,
secuencia y función auxiliar. La autorización de usuario continúa en Express.
El INSERT lleva `RETURNING id` explícito, sin ampliar la fachada de persistencia.

## Verificación

Se preparó el caso de aceptación antes del servicio/ruta. Las ejecuciones y sus
resultados se incorporarán cuando esté disponible la dependencia ya declarada
por la integración de Franshesco. Las pruebas usarán únicamente fixtures
PostgreSQL aisladas. No se consideran ejecutados por estar escritos.
