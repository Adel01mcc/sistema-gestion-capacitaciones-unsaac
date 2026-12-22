# Contrato de implementación

Motor vigente desde el 17/12/2026 por decisión del usuario, **PostgreSQL** con `pg`, consultas y servicios async/await, preparado para Supabase. El 18/12/2026 se eligió Render para Express y la interfaz compilada. Node 24 + Express 5, React + Vite. SQLite y MariaDB permanecen como antecedentes. API misma procedencia /api. Respuesta {data}; listas {data,meta:{page,pageSize,total,totalPages}}. Errores {error:{message,fields?}}. Sesión cookie HttpOnly `sgc_session`, Login y GET /auth/me devuelven {data:{user,csrfToken}}. Las mutaciones autenticadas requieren X-CSRF-Token. Permisos y roles vienen como arrays de strings en user. Códigos rol administrador, coordinador, instructor, participante, rrhh, gerencia.

Campos usuario: id,first_name,last_name,email,document,active (boolean),department,specialty,roles:string[],permissions:string[]. POST /users acepta esos campos + password; PUT /users/:id los campos excepto password opcional; roles se asignan con PUT /users/:id/roles {roles:string[]}. GET /users?search=&role=&page=&pageSize=. GET /users/:id. /instructors y /participants (GET/POST/PUT :id) equivalentes restringidos al rol apropiado: coordinador puede crear/editar usuarios de esos roles sin asignar permisos administrativos. GET /roles devuelve [{id,code,name,permissions:string[]}]; GET /permissions [{code,name}]; PUT /roles/:id {name,permissions:string[]}. Roles fijos, permisos editables salvo administrador protegido.

Permisos: users.manage,roles.manage,trainings.manage,trainings.view_all,people.manage,teaching.manage,learning.view,history.view,reports.view,certificates.manage. Administrador todos; coordinador trainings.manage/trainings.view_all/people.manage/certificates.manage; instructor teaching.manage; participante learning.view; rrhh history.view/trainings.view_all/reports.view; gerencia reports.view/trainings.view_all.

GET /auth/me; POST /auth/login {email,password}; POST /auth/logout. GET /config {trainingStatuses,modalities,attendanceStatuses,gradeMin:0,gradeMax:20,passingGrade:14,minAttendance:80}.

Training: id,code,title,description,start_date,end_date,start_time,end_time,modality (presencial,virtual,hibrida),location,capacity,status (planificada,programada,en_curso,finalizada,cancelada),instructor_id nullable,responsible_id,created_at,updated_at. GET /trainings?search=&status=&from=&to=&page=&pageSize= filtra por alcance: instructor asignado, participante inscrito, view_all global. Filas incluyen instructor_name,enrolled_count,available_seats. POST /trainings y PUT /trainings/:id. GET /trainings/:id agrega sessions y enrollments; enrollments solo el propio para participante. Inscripción: id,training_id,participant_id,status (inscrito,cancelado),created_at,participant_name,participant_email,attendance:[{id,session_id,status}],attendance_percentage,evaluation:{grade,observation,...}|null,certificate:{id,code,status,...}|null. POST /trainings/:id/enrollments {participant_id}; PATCH /enrollments/:id {status}. Sesiones: id,training_id,date,title. POST /trainings/:id/sessions {date,title}; PUT /sessions/:id/attendance {records:[{enrollment_id,status:(presente,ausente,tardanza)}]}. PUT /enrollments/:id/evaluation {grade,observation}. POST /enrollments/:id/certificate. GET /certificates/:id/download PDF. GET /history?participant_id= incluye array de inscripciones con training_title,training_code,start_date,end_date,training_status,instructor_name y lo anterior; participante sólo propio, rrhh history.view puede otro.

GET /reports?from=&to=&status=&training_id=&instructor_id= -> {summary:{trainings,participants,enrollments,capacity,available_seats,attendance_percentage,average_grade,certificates},by_status:[{status,count}],trainings:[{id,code,title,status,capacity,enrolled_count,available_seats,attendance_percentage,average_grade,certificates}]}. GET /reports/export.csv mismos filtros. GET /dashboard -> resumen adaptado al usuario {trainings,users,roles,enrollments,certificates} y upcoming:[...].

`await createDatabase(config?,{migrationsDirectory?,migrate?}?)` conecta PostgreSQL y aplica `server/migrations/postgresql/`. `databaseConfig()` lee DATABASE_URL o DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_DATABASE, además de DB_SCHEMA y la configuración TLS. `db.prepare(sql).get/all/run` devuelven Promise, con fila/undefined, array o `{changes,lastInsertRowid}` respectivamente. `db.exec(sql)` ejecuta SQL PostgreSQL y `db.close()` cierra el pool. `transaction(db,async fn)` utiliza READ COMMITTED y una conexión propagada por AsyncLocalStorage con COMMIT/ROLLBACK. Cupos e intervalos bloquean la capacitación con SELECT FOR UPDATE. Las migraciones DDL son transaccionales y verifican sus checksums. `now()` conserva ISO UTC. createApp continúa síncrono y sus handlers de persistencia son async. Configuración e integridad en [SUPABASE_POSTGRESQL.md](SUPABASE_POSTGRESQL.md) y alojamiento en [DESPLIEGUE_RENDER.md](DESPLIEGUE_RENDER.md).

El esquema PostgreSQL contiene 16 tablas de aplicación y su integridad en `001_schema.sql` y `002_integrity.sql`. Usa IDs BIGINT con IDENTITY dentro del rango seguro de JavaScript, índices únicos sobre LOWER(email/code), fechas/horas ISO y restricciones de calendario e intervalo. Incluye users/roles/permissions/user_roles/role_permissions/sessions_auth/trainings/audit_log/training_events/notifications/enrollments/brands/campaigns/training_brands/training_campaigns/training_sessions. Las sesiones añaden start_time/end_time y created_at. Attendance, evaluations y certificates del diseño candidato continúan pendientes. Catálogos/sesiones y ejemplos en [CONTRATOS_API_ADEL_SPRINT2.md](CONTRATOS_API_ADEL_SPRINT2.md).

Finalizadas/canceladas no admiten nuevas inscripciones ni cambios académicos. Certificado sólo finalizada, inscripción activa, al menos una sesión, todas las sesiones registradas, asistencia >=80% (presente/tardanza), nota >=14. Inscripciones, reducir capacidad y certificar usan transacciones. Instructor sólo sus capacitaciones; participante sólo datos propios; nunca confiar en frontend.

## Incremento Sprint 3 — 22/12/2026

`003_sprint3.sql` añade attendance, evaluations y certificates (19 tablas de
aplicación), `trainings.certification_enabled` booleano con valor inicial true y
clave de deduplicación en eventos. Se conservan las migraciones 001/002.
La frase de tablas pendientes del apartado anterior es el estado histórico
previo a este incremento. Especificación y supuestos en
[SPRINT_3_ENTREGA.md](franshesco/SPRINT_3_ENTREGA.md).

Ampliaciones: GET `/enrollments` paginado por alcance; GET
`/trainings/:id/enrollments` paginado para gestores/instructor asignado;
GET `/enrollments/:id/results`; GET `/sessions/:id/attendance`;
GET `/history` devuelve `{data,meta}` paginado, con `participant_id` ajeno
reservado a `history.view`. El detalle de capacitación incluye las primeras
100 inscripciones autorizadas y `enrollment_meta`; el listado de inscripciones
permite obtener las páginas restantes. El participante obtiene solo la propia.

Asistencia sin marcas y evaluación ausente se representan por null, no cero.
Los resultados incluyen `session_count`, `attendance_recorded`, lista de
marcas y porcentaje sobre todas las sesiones. Los resultados se publican al
registrarse. La asistencia permite lotes de hasta 500 marcas sin IDs repetidos.

POST `/enrollments/:id/certificate` devuelve 201 al emitir o 200 para una emisión
ya existente; la unicidad y el bloqueo del padre protegen la concurrencia.
El PDF y el snapshot se persisten en PostgreSQL; solo titular con `learning.view`
o gestor de certificados descarga una emisión vigente. Las capacitaciones sin
certificación rechazan la emisión. No hay endpoint nuevo de anulación.

HU-26 usa bandeja interna, ventana de 24 h en America/Lima, procesamiento al
arrancar y cada minuto, mientras el proceso esté activo; no requiere variables
nuevas. Reprogramar/cancelar invalida recordatorios anteriores. Correo/SMS y la
garantía de puntualidad con Render Free permanecen fuera de esta implementación.
