# Integración de participantes, inscripciones y asistencia

Fecha de trabajo: **19/12/2026, America/Lima**. Historias: HU-06, HU-08,
HU-11 y la integración del invariante de HU-19/CP-04. La autorización vigente
permite completar la integración del Sprint 2; amplía el alcance anterior que
reservaba estos endpoints para Franshesco. No acredita una coordinación humana,
revisión de otro estudiante o integración Git que no hayan ocurrido.

## Qué existía y qué se añade

Existían identidad/roles, sesiones de autenticación, capacitaciones, sesiones de
capacitación, tabla enrollments, conteos de cupos, transacciones PostgreSQL y
triggers de capacidad. Faltaban CRUD restringido de participantes, operaciones
HTTP de inscripción, asistencia persistida y consulta del participante inscrito.
Esos contratos ya figuraban como candidatos en IMPLEMENTATION_CONTRACT.md.

Se conservan Repository, validación Zod, servicios separados, sesiones HttpOnly,
CSRF, SQL parametrizado, el sistema Observer de avisos y la máquina de estados.
No se agrega una biblioteca. No se crea otra identidad de participante.

`person-profile-service.js` extrae la política común de dos casos reales:
instructor y participante. Las fachadas `createInstructorService` y
`createParticipantService` fijan el rol desde composición. Resuelve una
duplicación concreta de permisos, unicidad, hash, auditoría y protección de
cuentas privilegiadas, conservando los puertos por inyección del servicio
anterior. Los endpoints y pruebas previas de instructor se conservan.

## Contratos ejecutables nuevos

Todos los endpoints tienen prefijo `/api`, requieren autenticación y las
mutaciones requieren JSON y `X-CSRF-Token`.

| Método / ruta | Entrada | Respuesta | Permiso / alcance |
|---|---|---|---|
| GET /participants | search, page, pageSize | `{data:[{id,first_name,last_name,active,department}],meta}` | users.manage o people.manage |
| GET /participants/:id | ID positivo seguro | `{data:User}` sin hash | mismo permiso, solo perfil participante gestionable |
| POST /participants | perfil común y contraseña | 201 `{data:User}` | mismo permiso; fija rol participante |
| PUT /participants/:id | perfil completo, contraseña opcional | 200 `{data:User}` | mismo permiso; conserva ID y roles actuales |
| POST /trainings/:id/enrollments | `{participant_id:number}` | 201 `{data:Enrollment}` | trainings.manage |
| PATCH /enrollments/:id | `{status:"inscrito"\|"cancelado"}` | 200 `{data:Enrollment}` | trainings.manage |
| GET /sessions/:id/attendance | ID de sesión | `{data:[{enrollment_id,status}]}` | gestor, instructor asignado o participante propio activo |
| PUT /sessions/:id/attendance | `{records:[{enrollment_id,status}]}` | 200, mismo formato de consulta | trainings.manage o teaching.manage con asignación vigente |

El perfil común conserva nombres/apellidos/correo obligatorios, contraseña
12..128 en el alta y opcional en edición; documento, área y especialidad siguen
las reglas existentes. `roles` puede omitirse o ser exactamente participante;
el endpoint restringido no otorga otros roles. Bloquea perfiles con privilegios
adicionales; estos se administran desde la vía de usuarios ya existente.
Un rol participante ampliado con permisos adicionales no permite nuevas altas
por esta vía. Las comprobaciones se repiten después del hash y dentro de la
transacción, con bloqueo administrativo común.

Ejemplos ficticios:

```json
{"participant_id":4}
```

```json
{"records":[{"enrollment_id":1,"status":"presente"},{"enrollment_id":2,"status":"ausente"}]}
```

Las inscripciones devuelven id, training_id, participant_id, status,
created_at, updated_at y participant_name. **No incluyen correo, documento,
hash ni permisos del participante.** En GET de capacitación se agregan marcas
de asistencia, porcentaje informativo y los campos reservados evaluation y
certificate con valor null; no se implementan evaluaciones ni certificados.

Errores:401 sin sesión;403 permiso o CSRF;404 registro inexistente o ajeno;
409 duplicado activo, cupo completo o capacitación cerrada;422 datos inválidos,
participante inactivo/sin rol o lote con inscripciones ajenas/inactivas;500
genérico ante un fallo inesperado de persistencia. La información interna no
se devuelve al cliente. No hay cambios de nombres de campos existentes.

## Decisiones provisionales y privacidad

1. **Reinscripción:** POST de una inscripción activa devuelve409. Si está
   cancelada, se reactiva su misma fila tras comprobar elegibilidad y cupo.
   PATCH también permite reactivarla. Conserva el ID, fecha de creación y
   marcas anteriores; no inventa una inscripción duplicada. Este comportamiento
   provisional requiere validación de negocio. Un PATCH sin cambio devuelve200
   y no añade auditoría redundante. Un estado terminal bloquea las mutaciones.
2. **Consulta de participante:** `learning.view` da acceso a capacitaciones
   con inscripción propia en estado inscrito y a su única fila de inscripción.
   Cancelar retira ese acceso, manteniendo historia para los gestores. Los
   permisos teaching/learning se combinan para una cuenta con ambos. El
   dashboard de un participante cuenta solo inscripciones propias activas.
3. **Lista de participantes del curso:** trainings.manage y el instructor
   asignado con teaching.manage reciben la lista mínima de nombres/IDs/estado.
   El permiso global view_all permite agregados y datos de capacitación, pero
   no concede por sí solo la lista personal. Un participante no obtiene filas
   de terceros cambiando IDs, filtros, paginación o la ruta de asistencia.
4. **Asistencia:** presente, ausente y tardanza son los estados del contrato.
   Las marcas omitidas permanecen sin registrar: no se inventan ausencias.
   Cada combinación inscripción/sesión tiene una sola marca; corregir actualiza
   la misma fila. No se admiten cambios después de finalización/cancelación.
   El instructor hereda la asignación de la capacitación; no se añade otro
   modelo de instructor por sesión.
5. **Tamaño de lote:** máximo500 registros por petición, dentro del límite
   JSON64KB de Express. La interfaz guarda páginas de100. Cada petición es
   atómica; no se promete una transacción conjunta entre páginas distintas.
6. **Porcentaje:** presentes y tardanzas divididos entre todas las sesiones
   registradas, redondeado a dos decimales; sin sesiones es cero. Es un dato
   informativo del contrato provisional; no emite certificados ni decide notas.

La búsqueda común de usuarios ahora incluye nombre completo mediante CONCAT
parametrizado y conserva la búsqueda literal y los filtros de rol. Resuelve el
selector que no encontraba «Participante Demostración» al consultar nombres y
apellidos como campos separados.

## Persistencia e integridad

La migración **003_attendance.sql** añade la tabla attendance:

| Campo | Tipo / restricción |
|---|---|
| id | BIGINT identity, PK, positivo y dentro del rango seguro de JavaScript |
| enrollment_id | FK enrollments, NOT NULL |
| session_id | FK training_sessions, NOT NULL |
| status | VARCHAR16, presente/ausente/tardanza |
| recorded_by | FK users, NOT NULL |
| updated_at | VARCHAR32, fecha ISO del servidor |

La combinación enrollment_id/session_id es única y se indexa la consulta por
sesión. No reconstruye ni elimina tablas históricas. RLS y revocación de
permisos a PUBLIC/anon/authenticated conservan el esquema privado. Funciones
invoker, sin elevación de privilegios.

La inscripción bloquea la capacitación y reutiliza assertAvailableSeat dentro
de la misma conexión/transacción; la elegibilidad bloquea persona y membresía
de participante. La asistencia bloquea la capacitación y las inscripciones
seleccionadas en orden, valida el lote completo y guarda marcas más auditoría
en una transacción. Un fallo posterior revierte altas y correcciones.

El trigger attendance_validate comprueba sesión/inscripción del mismo curso,
inscripción activa y estado editable. Rechaza snapshots REPEATABLE READ o
SERIALIZABLE con40001: el contrato de escritura usa READ COMMITTED. Además
bloquea la inscripción al validar, para ordenar una cancelación concurrente.
Otros dos triggers impiden mover una inscripción o sesión con asistencia a
otra capacitación, preservando sus relaciones históricas. Los triggers de002
de cupos/sesiones permanecen intactos.

## Verificación y límites del cierre

La primera ejecución de `tests/participation.test.js` aprobó13 casos, incluidos
CP-04 por **HTTP real**, privacidad por roles, reactivación, lotes inválidos,
corrección sin duplicados, rollback, referencias cruzadas, rechazo de snapshots
antiguos y migración003 preservando históricos. Las17 pruebas previas de
instructores/cupos también aprobaron después de extraer el servicio común.

La salida focal final se conserva en `backend-participacion.txt`, con comando,
fecha y código de salida: **38 aprobadas, cero fallos, EXIT_CODE=0**, el19/12/2026.
Son13 pruebas nuevas,17 de instructores/cupos y8 históricas de migración.
Incluye además las pruebas históricas de migración:
su fixture solo aplica001/002, por lo que sus seis triggers esperados siguen
siendo correctos; el caso nuevo verifica los tres triggers añadidos por003.

No se afirma TDD para este conjunto: la línea base se ejecutó antes y las
pruebas nuevas se escribieron después de implementar el comportamiento. Esta
es evidencia de pruebas y revisión técnica asistida por IA; siguen siendo
distintas la revisión humana, GitHub Actions remoto, Supabase compartido y la
integración mediante PR. No se realizaron commits, push ni merge desde esta tarea.

## Revisión de verificación de base

Se revisó `server/verify-database.js`: abre con migrate:false, establece una
transacción READ ONLY antes de consultar y solo ejecuta SHOW/SELECT más hashes
de los archivos locales. No crea usuarios, aplica migraciones ni escribe datos.
Su salida contiene versión, indicadores de migraciones, número de
administradores activos y nombres de tablas sin RLS; omite conexión, claves,
usuarios y datos personales. Los errores de CLI son genéricos. Este diagnóstico
no equivale a pruebas E2E, revisión humana ni ejecución remota en Supabase/CI.
