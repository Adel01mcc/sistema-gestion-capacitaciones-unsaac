# Contrato de implementación

La [API del Sprint 3](API.md) y el apartado final de este documento describen
las ampliaciones de evaluaciones, certificados y avisos incorporadas el 22/12/2026.

## Sprint 2 · 19/12/2026

La solicitud de completar los pendientes del Sprint 2 autoriza las pantallas e integración de participación. La migración `003_attendance.sql` añade asistencia a las 16 tablas previas, alcanzando 17 tablas de aplicación.

Los participantes reutilizan usuarios y roles. Inscripciones y asistencia cuentan con rutas ejecutables según [API_PARTICIPACION.md](API_PARTICIPACION.md). Evaluaciones, certificados, reportes integrales y sedes siguen fuera de esta ampliación. Consulta [Entrega y límites](CIERRE_SPRINT_2.md).

## Arquitectura y contrato general

Motor vigente desde el 17/12/2026: **PostgreSQL preparado para Supabase**, conector `pg`, consultas parametrizadas y servicios async/await.

El 18/12/2026 se eligió Render para Express y la interfaz compilada.

Tecnologías: Node 24, Express 5, React, TypeScript y Vite. SQLite y MariaDB permanecen como antecedentes o fuentes de importación explícita.

API de misma procedencia `/api`.

- Respuesta: `{data}`.
- Listas: `{data,meta:{page,pageSize,total,totalPages}}`.
- Errores: `{error:{message,fields?}}`.
- Sesión mediante cookie HttpOnly `sgc_session`.
- Login y GET /auth/me devuelven `{data:{user,csrfToken}}`.
- Las mutaciones autenticadas requieren `X-CSRF-Token`.
- Permisos y roles se representan como arrays de strings en user.
- Roles: administrador, coordinador, instructor, participante, rrhh y gerencia.

Los permisos se verifican en el servidor. Las credenciales de PostgreSQL nunca se entregan al frontend.

Campos usuario: id,first_name,last_name,email,document,active (boolean),department,specialty,roles:string[],permissions:string[]. POST /users acepta esos campos + password; PUT /users/:id los campos excepto password opcional; roles se asignan con PUT /users/:id/roles {roles:string[]}. GET /users?search=&role=&page=&pageSize=. GET /users/:id. /instructors y /participants (GET/POST/PUT :id) equivalentes restringidos al rol apropiado: coordinador puede crear/editar usuarios de esos roles sin asignar permisos administrativos. GET /roles devuelve [{id,code,name,permissions:string[]}]; GET /permissions [{code,name}]; PUT /roles/:id {name,permissions:string[]}. Roles fijos, permisos editables salvo administrador protegido.

Permisos: users.manage,roles.manage,trainings.manage,trainings.view_all,people.manage,teaching.manage,learning.view,history.view,reports.view,certificates.manage. Administrador todos; coordinador trainings.manage/trainings.view_all/people.manage/certificates.manage; instructor teaching.manage; participante learning.view; rrhh history.view/trainings.view_all/reports.view; gerencia reports.view/trainings.view_all.

GET /auth/me; POST /auth/login {email,password}; POST /auth/logout. GET /config {trainingStatuses,modalities,attendanceStatuses,gradeMin:0,gradeMax:20,passingGrade:14,minAttendance:80}.

Training: id,code,title,description,start_date,end_date,start_time,end_time,modality (presencial,virtual,hibrida),location,capacity,status (planificada,programada,en_curso,finalizada,cancelada),instructor_id nullable,responsible_id,created_at,updated_at. GET /trainings?search=&status=&from=&to=&page=&pageSize= filtra por alcance: instructor asignado, participante inscrito, view_all global. Filas incluyen instructor_name,enrolled_count,available_seats. POST /trainings y PUT /trainings/:id. GET /trainings/:id agrega sessions y enrollments; enrollments solo el propio para participante. Inscripción: id,training_id,participant_id,status (inscrito,cancelado),created_at,participant_name,participant_email,attendance:[{id,session_id,status}],attendance_percentage,evaluation:{grade,observation,...}|null,certificate:{id,code,status,...}|null. POST /trainings/:id/enrollments {participant_id}; PATCH /enrollments/:id {status}. Sesiones: id,training_id,date,title. POST /trainings/:id/sessions {date,title}; PUT /sessions/:id/attendance {records:[{enrollment_id,status:(presente,ausente,tardanza)}]}. PUT /enrollments/:id/evaluation {grade,observation}. POST /enrollments/:id/certificate. GET /certificates/:id/download PDF. GET /history?participant_id= incluye array de inscripciones con training_title,training_code,start_date,end_date,training_status,instructor_name y lo anterior; participante sólo propio, rrhh history.view puede otro.

GET /reports?from=&to=&status=&training_id=&instructor_id= -> {summary:{trainings,participants,enrollments,capacity,available_seats,attendance_percentage,average_grade,certificates},by_status:[{status,count}],trainings:[{id,code,title,status,capacity,enrolled_count,available_seats,attendance_percentage,average_grade,certificates}]}. GET /reports/export.csv mismos filtros. GET /dashboard -> resumen adaptado al usuario {trainings,users,roles,enrollments,certificates} y upcoming:[...].


## Backend y persistencia

`await createDatabase(config?,{migrationsDirectory?,migrate?}?)` conecta PostgreSQL y aplica las migraciones de `server/migrations/postgresql/`.

`databaseConfig()` lee DATABASE_URL o DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_DATABASE, además de DB_SCHEMA y la configuración TLS.

DATABASE_URL tiene prioridad. DB_SCHEMA identifica el esquema privado, por defecto paz_sur. Las conexiones remotas requieren TLS verificado.

`db.prepare(sql).get/all/run` devuelve Promise, con fila/undefined, array o `{changes,lastInsertRowid}` respectivamente. Las operaciones de inserción utilizan RETURNING id cuando corresponde.

Los marcadores de repositorio se parametrizan como $1/$2 en pg.

`db.exec(sql)` ejecuta SQL PostgreSQL y `db.close()` cierra el pool.

`await transaction(db,async fn)` utiliza READ COMMITTED y una conexión propagada por AsyncLocalStorage, con COMMIT/ROLLBACK.

Cupos e intervalos bloquean la capacitación mediante SELECT FOR UPDATE.

Las migraciones DDL y sus checksums son transaccionales y están serializadas mediante pg_advisory_xact_lock.

`now()` conserva ISO UTC. createApp permanece síncrono y sus handlers de persistencia son async.

## Esquema PostgreSQL

El esquema contempla 17 tablas de aplicación mediante las migraciones:

- `001_schema.sql`: estructura inicial.
- `002_integrity.sql`: restricciones y triggers de integridad.
- `003_attendance.sql`: incorporación de asistencia.

Tablas:

- users
- roles
- permissions
- user_roles
- role_permissions
- sessions_auth
- trainings
- audit_log
- training_events
- notifications
- enrollments
- brands
- campaigns
- training_brands
- training_campaigns
- training_sessions
- attendance

Se utilizan IDs BIGINT GENERATED BY DEFAULT AS IDENTITY dentro del rango seguro de JavaScript, índices únicos sobre LOWER(email/code), COLLATE C, claves foráneas y restricciones CHECK.

Las fechas y horas conservan el formato ISO. Las sesiones incluyen start_time, end_time y created_at.

El esquema privado utiliza RLS y no concede acceso a PUBLIC/anon/authenticated. Express conserva la autorización por usuario.

La cuenta de Supabase no equivale a un usuario administrador de Paz Sur.

El alta inicial utiliza `npm run db:admin` con ADMIN_FIRST_NAME, ADMIN_LAST_NAME, ADMIN_EMAIL y ADMIN_PASSWORD. Documento y área son opcionales. No existe un endpoint público para el alta privilegiada.

Inscripciones y asistencia forman parte de la ampliación del Sprint 2. Evaluaciones y certificados permanecen pendientes de implementación.

Documentación relacionada:

- [Supabase y PostgreSQL](SUPABASE_POSTGRESQL.md).
- [Despliegue en Render](DESPLIEGUE_RENDER.md).
- [Contratos API de Adel](CONTRATOS_API_ADEL_SPRINT2.md).
- [API de participación](API_PARTICIPACION.md).
- [Cierre del Sprint 2](CIERRE_SPRINT_2.md).


Finalizadas/canceladas no admiten nuevas inscripciones ni cambios académicos. Certificado sólo finalizada, inscripción activa, al menos una sesión, todas las sesiones registradas, asistencia >=80% (presente/tardanza), nota >=14. Inscripciones, reducir capacidad y certificar usan transacciones. Instructor sólo sus capacitaciones; participante sólo datos propios; nunca confiar en frontend.

## Incremento Sprint 3 — 22/12/2026

`003_attendance.sql` añade attendance y `004_sprint3.sql` añade evaluations y certificates (19 tablas de
aplicación), `trainings.certification_enabled` booleano con valor inicial true y
clave de deduplicación en eventos. Se conservan las migraciones 001/002.
La frase de tablas pendientes del apartado anterior es el estado histórico
previo a este incremento. Especificación y supuestos en
[SPRINT_3_ENTREGA.md](franshesco/SPRINT_3_ENTREGA.md).

Ampliaciones: GET `/enrollments` paginado por alcance; GET
`/trainings/:id/enrollments` paginado para gestores/instructor asignado;
GET `/enrollments/:id/results`; GET `/sessions/:id/attendance`;
GET `/history` devuelve `{data,meta}` paginado, con `participant_id` ajeno
reservado a `history.view`. El detalle de capacitación entrega la nómina de participación al instructor
asignado y a gestión. El participante obtiene solo su inscripción. Las notas y
los documentos se consultan en la API de resultados, con el contrato de
[Result](../src/results.ts) descrito en [API.md](API.md).

Asistencia sin marcas y evaluación ausente se representan por null, no cero.
Los listados paginados incluyen `session_count`, `attendance_recorded`, lista de
marcas y porcentaje sobre todas las sesiones. Los resultados se publican al
registrarse. La asistencia permite lotes de hasta 500 marcas sin IDs repetidos.

POST `/enrollments/:id/certificate` devuelve 201 al emitir o 200 para una emisión
vigente del mismo tipo. Una inscripción admite un documento, certificado o constancia. Ambos exigen aprobación. La unicidad y el bloqueo del padre protegen la concurrencia.
El PDF y el snapshot se persisten en PostgreSQL; solo titular con `learning.view`
o gestor de certificados descarga una emisión vigente. Las capacitaciones sin
certificación rechazan la emisión. No hay endpoint nuevo de anulación.

HU-26 usa bandeja interna, ventana de 24 h en America/Lima, procesamiento al
arrancar y cada minuto, mientras el proceso esté activo; no requiere variables
nuevas. Reprogramar/cancelar invalida recordatorios anteriores. Correo/SMS y la
garantía de puntualidad con Render Free permanecen fuera de esta implementación.
