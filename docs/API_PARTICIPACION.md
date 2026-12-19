# Participantes, inscripciones y asistencia — Sprint 2

Contrato implementado el 19/12/2026. HU-06/07/08/11 como dependencias de
HU-19/28; extensión autorizada por el usuario. Base `/api`, sesión HttpOnly,
CSRF en mutaciones y JSON parametrizado en persistencia PostgreSQL.

| Método y ruta | Entrada o respuesta | Autorización |
| --- | --- | --- |
| GET `/participants` | `search`, `page`, `pageSize`; `{data,meta}` con id, nombres, activo, área | `people.manage` o `users.manage` |
| GET `/participants/:id` | Perfil editable de usuario sin hash | Los mismos permisos, solo perfil sin privilegios adicionales |
| POST `/participants` | Nombres, apellidos, correo, contraseña; documento, área, especialidad, activo opcionales | Los mismos permisos; rol participante fijo |
| PUT `/participants/:id` | Perfil completo; contraseña omitida conserva la actual | Los mismos permisos; no cambia roles |
| POST `/trainings/:id/enrollments` | `{participant_id}` → `{data: inscripción}`; 201 | `trainings.manage` |
| PATCH `/enrollments/:id` | `{status: "inscrito" o "cancelado"}` | `trainings.manage` |
| GET `/sessions/:id/attendance` | `{data:[{enrollment_id,status}]}` | Gestor, instructor asignado o participante inscrito con alcance propio |
| PUT `/sessions/:id/attendance` | `{records:[{enrollment_id,status}]}` | Gestor o instructor asignado |

Los IDs son enteros positivos seguros de JavaScript. Los estados de asistencia
son `presente`, `ausente`, `tardanza`; no registrar una marca no equivale a
ausencia. El lote rechaza IDs duplicados, ajenos o inscripciones canceladas.
Una falla revierte todas las marcas y auditoría del lote. Las marcas no
incluidas se conservan; no hay borrado implícito. El límite HTTP de JSON es
64 KB y el servicio acepta hasta 500 marcas por lote. La pantalla guarda hasta 100 inscripciones por página en una operación
atómica; informa que la confirmación corresponde a esa página.

## Integridad y alcance

La inscripción reutiliza la identidad existente con rol participante activo.
La pareja capacitación/participante es única: repetir una inscripción activa
devuelve 409; inscribir de nuevo una cancelada reactiva la misma fila y conserva
su historial de asistencia. PATCH del mismo estado es idempotente. Esta regla
es provisional hasta validación del cliente; no representa un nuevo intento
académico ni borra marcas anteriores. La interfaz lo llama «Reactivar».

La transacción bloquea la capacitación antes de comprobar estado y cupos.
El mismo bloqueo coordina nuevas inscripciones, cancelaciones y asistencia.
Finalizadas/canceladas no admiten estos cambios; el servidor responde 409.
Los triggers PostgreSQL refuerzan referencias, capacidad, estado y pertenencia
de sesión/inscripción; las escrituras de estas reglas requieren READ COMMITTED.
`003_attendance.sql` es aditiva y conserva las migraciones aplicadas.

GET `/trainings` y `/dashboard` aplican permisos y alcance real: gestor o lector
global según permisos, instructor por asignación y participante por inscripción
activa. GET `/trainings/:id` incluye sesiones y `enrollments` reales. El gestor
y el instructor asignado reciben el listado mínimo necesario de participantes;
el participante recibe su propia inscripción/marcas; el lector global sin
función académica recibe agregados y un listado de inscripciones vacío.
No se incorporan correos, documentos o hashes al listado académico.

Los perfiles restringidos rechazan cuentas con privilegios adicionales. La
administración de esos usuarios corresponde a Usuarios/Roles y sus controles
existentes. Desactivar un perfil o cambiar su contraseña revoca sus sesiones.

## Interfaz y comprobación

Participantes e instructores tienen consulta paginada, alta, edición y estado
activo. Desde el detalle de capacitación se inscribe/reactiva/cancela, se crea
una sesión con horario heredado y se registra asistencia. El instructor ve su
lista asignada y puede marcar; el participante consulta sus marcas sin editar.
Los botones se muestran según permisos; las rutas vuelven a validarlos.

Fuentes principales: `src/Instructors.tsx`, `src/TrainingParticipation.tsx`,
`server/routes/participation.js`, servicios/repositorios de participación y
`server/migrations/postgresql/003_attendance.sql`. Pruebas y resultados:
[cierre del Sprint](CIERRE_SPRINT_2.md).
