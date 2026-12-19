# Contratos API de Adel — Sprint 2

**Actualización17/12/2026:** el backend mantiene estos contratos sobre PostgreSQL,
preparado para Supabase. Las referencias SQLite siguientes describen su base
histórica; el SQL activo está en `server/migrations/postgresql/`. Inicialización
del administrador conforme al frontend: `npm run db:admin` por consola de
servidor, sin ruta pública nueva. Ver [guía vigente](SUPABASE_POSTGRESQL.md).

Fecha: **13/12/2026, America/Lima**. Base anterior `99736e7`; rama
`feature/adel-refactor-backend`. Describe rutas ejecutables de esta entrega local.
Las claves AD proceden del encargo, sin consulta ni cambios a Jira.
Destinatarios de coordinación: Daniela (interfaz) y Franshesco (inscripción/asistencia/CI).
Documento preparado para compartir; no acredita conversación o aprobación humana.

## Convenciones y seguridad comunes

- Prefijo de todas las rutas: `/api`, misma procedencia. Inicio de sesión existente
  `POST /api/auth/login {email,password}`; devuelve `{data:{user,csrfToken}}` y cookie
  HttpOnly. No se publica ninguna cookie ni credencial local.
- GET no lleva cuerpo. Toda escritura requiere JSON y `X-CSRF-Token` de la sesión.
  IDs de path son enteros positivos seguros. Los objetos de escritura rechazan
  campos desconocidos. Respuesta individual `{data:objeto}`; listas paginadas
  `{data:[],meta:{page,pageSize,total,totalPages}}`.
- `page` entero 1..100000, predeterminado1; `pageSize` entero 1..100,
  predeterminado20; `search` texto de hasta160 caracteres. No se usa un total ficticio.
- Error: `{"error":{"message":"Revise los campos indicados.","fields":{"date":"La fecha no existe."}}}`.
  `fields` solo cuando corresponda. 400 JSON inválido; 401 sin sesión; 403 sin
  permiso o CSRF inválido; 404 inexistente/fuera de alcance; 409 conflicto;
  415 contenido distinto de JSON; 422 validación; 503 base ocupada; 500 error
  inesperado genérico. Cada operación añade sus conflictos específicos abajo.
- Roles iniciales: administrador posee todos los permisos; coordinador posee
  `people.manage`, `trainings.manage`, `trainings.view_all`. La comprobación
  se hace por permiso efectivo: editar roles puede alterar estos valores.
- Fechas `YYYY-MM-DD` reales; horas `HH:mm`, 00:00..23:59; marcas temporales
  de servidor ISO UTC. Las respuestas de ejemplo son ilustrativas, no capturas.

## Prioridad 1: instructores — HU05/AD5/AD49 y HU17/AD17/AD51

**Existente:** `GET /instructors`, `POST /trainings`, `PUT /trainings/:id`.
**Nuevo:** `POST /instructors`, `GET /instructors/:id`, `PUT /instructors/:id`.
No se crea una entidad Instructor separada: identidad `users` + rol `instructor`.

| Método / endpoint | Parámetros y cuerpo | Respuesta / permiso |
|---|---|---|
| GET /instructors | search/page/pageSize; rol instructor forzado | 200 lista; users.manage **o** people.manage |
| GET /instructors/:id | id | 200 perfil completo apto para edición, sin hash; users.manage **o** people.manage; 403 cuenta privilegiada |
| POST /instructors | Perfil + password; roles opcional solo ["instructor"] | 201 perfil; users.manage **o** people.manage |
| PUT /instructors/:id | Perfil completo; password opcional; roles se conserva | 200 perfil; mismo permiso, cuenta apta |
| POST /trainings | Objeto Training de la sección siguiente, instructor_id número o null | 201 capacitación; trainings.manage |
| PUT /trainings/:id | Training completo con instructor_id seleccionado, reemplazo o null | 200 capacitación; trainings.manage |

Campos perfil: `first_name`, `last_name` string obligatorios1..80; `email`
correo obligatorio hasta254 normalizado a minúsculas; `document` string hasta20
o null, opcional y único si informado; `active` boolean predeterminado true;
`department`, `specialty` string hasta120 predeterminado vacío. `password`
string12..128 requerido solo en alta; nunca se devuelve. `roles`, si se envía,
solo admite `["instructor"]`; no permite administrar roles. Respuesta de escritura
añade `id:number`, `roles:string[]`, `permissions:string[]`, `created_at`,
`updated_at`. El GET existente devuelve perfil completo para users.manage;
para people.manage devuelve solo id,first_name,last_name,active,specialty.

Solicitud de alta ficticia:

```json
{"first_name":"Instructor","last_name":"Ficticio","email":"nuevo.instructor@demo.test","specialty":"Productos ficticios","active":true,"password":"Solo-ejemplo-ficticio-2026!"}
```

Fragmento de respuesta (los campos perfil y las fechas se devuelven también):

```json
{"data":{"id":7,"first_name":"Instructor","last_name":"Ficticio","email":"nuevo.instructor@demo.test","document":null,"active":true,"department":"","specialty":"Productos ficticios","roles":["instructor"],"permissions":["teaching.manage"],"created_at":"2026-12-13T15:00:00.000Z","updated_at":"2026-12-13T15:00:00.000Z"}}
```

Validaciones: unicidad email/document con409 `El correo ya está registrado.` /
`El documento ya está registrado.`; perfil inválido422; otros roles403
`La gestión de instructores no permite asignar otros roles.`. El endpoint
restringido rechaza cuentas con roles distintos de instructor/participante o
permisos adicionales; estas requieren administración genérica de usuarios.
El alta rechaza un rol instructor personalizado con privilegios adicionales.
Después del hashing se revalidan actor y permisos dentro de la transacción.
Desactivar o cambiar contraseña revoca sesiones, conserva ID y capacitaciones.

Asignación existente: instructor_id debe referenciar usuario activo con rol
instructor; si no,422 `Seleccione un instructor activo.`. Solo capacitaciones
existentes y editables; cerradas409. La confirmación es200 con el mismo id y el
instructor_id persistido, no una ruta nueva. Instructores internos/externos sin
cuenta, vínculo con marca y múltiples instructores siguen pendientes de negocio.

Fuentes: `routes/instructors.js`, `services/instructor-service.js`,
`validation/instructor-validation.js`, `routes/users.js`, `services/training-service.js`.
Pruebas: `sprint2-instructors.test.js` (CP03), más regresión previa.

## Prioridad 2: cupos y estados — HU19/AD19/AD53, HU15/AD15/AD61

**Ampliado:** conteos y validación de `GET /trainings`, `GET /trainings/:id`,
`GET /dashboard`, `PUT /trainings/:id`. **Existente conservado:** filtro `status`
y máquina `TRANSITIONS`. No hay API nueva de inscripción en esta entrega.

| Método / endpoint | Entrada | Salida y permiso |
|---|---|---|
| GET /trainings | search,status,from,to,page,pageSize; fechas inclusivas por inicio | 200 lista en alcance del actor |
| GET /trainings/:id | id | 200 Training + sessions + enrollments=[]; 404 fuera de alcance |
| GET /dashboard | Ninguna | 200 resumen existente; upcoming incorpora conteos reales por fila |
| POST /trainings | Training completo | 201; trainings.manage |
| PUT /trainings/:id | Training completo, capacity actualizado | 200; trainings.manage |

Training de entrada: `code:string1..30`, `title:string3..160`,
`description:string<=4000` default vacío, `start_date/end_date:string fecha`,
`start_time/end_time:string hora`, `modality:presencial|virtual|hibrida`,
`location:string1..240`, `capacity:integer1..10000`,
`status:planificada|programada|en_curso|finalizada|cancelada` default planificada,
`instructor_id:integer|null` default null. `responsible_id` opcional por
compatibilidad; el alta usa actor autenticado y la edición conserva el original.

Ejemplo completo válido para crear o editar (los IDs son ilustrativos):

```json
{"code":"S2-DEMO","title":"Capacitación ficticia","description":"Demostración académica","start_date":"2027-01-20","end_date":"2027-01-22","start_time":"09:00","end_time":"11:00","modality":"presencial","location":"Sala ficticia","capacity":10,"status":"planificada","instructor_id":7}
```

Respuesta Training conserva esos campos y añade `id:number`,
`responsible_id:number`, `instructor_name:string|null`, `created_at/updated_at:string`,
`enrolled_count:number`, `available_seats:number`. Ejemplo abreviado de campos
de cupo; los demás permanecen en la respuesta real:

```json
{"data":{"id":9,"capacity":10,"enrolled_count":8,"available_seats":2,"status":"planificada","sessions":[],"enrollments":[]}}
```

Los conteos toman solo `enrollments.status='inscrito'`; cancelado libera cupo.
`available_seats=capacity-enrolled_count`. Reducir capacity por debajo de los
inscritos devuelve409 `El cupo máximo no puede ser menor que la cantidad de inscritos.`
y conserva el valor anterior. Cero, negativos/fracciones/>10000 devuelven422.
Los triggers protegen también INSERT y UPDATE/reactivación/movimiento externos.

El listado conserva alcance: global con trainings.view_all/manage;
instructor solo asignadas con teaching.manage; participante aún sin consulta de
inscripciones (HU11 de Franshesco). No se implementa esa historia por introducir
la tabla compartida. `enrollments:[]` en detalle sigue siendo compatibilidad,
no una lista real de participantes. El dashboard cuenta inscripciones activas
solo de capacitaciones en el mismo alcance autorizado del actor.

Estado desconocido422 con field status; intervalo de filtros invertido422.
Alta solo planificada/programada. Transiciones existentes:
planificada→programada/cancelada; programada→en_curso/cancelada;
en_curso→finalizada/cancelada; finalizada/cancelada sin cambios. No hay cambio
automático por el reloj. Cualquier intento fuera del grafo409. Se conserva
matriz previa de25 pares y se añade `sprint2-states.test.js`.

### Contrato compartido con Franshesco (parcial, pendiente de integrar HU06)

`004_capacity.sql` crea la tabla del contrato candidato anterior:
`enrollments(id,training_id FK trainings,participant_id FK users,status,
created_at,updated_at,UNIQUE(training_id,participant_id))`.
Status `inscrito|cancelado`, IDs enteros. No registra participantes por sí sola.
`readCapacity(db,id)` devuelve `{id,capacity,status,enrolled_count,available_seats}`.
`assertAvailableSeat(db,id)` produce404 inexistente,409 cerrado o
`La capacitación no tiene cupos disponibles.` cuando lleno.
Debe invocarse **dentro** de `transaction(db,fn)` junto a la escritura de HU06.
La transacción usa BEGIN IMMEDIATE; el servicio de HU06 deberá además validar
actor, participante, duplicado/reinscripción y registrar su auditoría.
Triggers emiten `training_full`, `training_closed`, `capacity_below_enrolled`:
son errores internos SQL, no respuestas HTTP aprobadas. El futuro endpoint
debe traducirlos sin exponer SQL; el middleware actual no traduce1811.
CP04 comprueba rechazo real en SQL/puerto y dos conexiones concurrentes;
aceptación HTTP integral sigue dependiente de Franshesco. No enviar todavía
`POST /trainings/:id/enrollments`: esa ruta devuelve404 en este incremento.

## Prioridad 3: sesiones — HU28/AD48/AD59

**Nuevo:** GET y POST `/trainings/:id/sessions`. **Ampliado:** detalle Training
ya devuelve sesiones persistidas. Conserva compatibilidad del POST candidato
`{date,title}`; añade horas opcionales que se heredan del padre si se omiten ambas.

| Método / endpoint | Entrada | Respuesta / permiso |
|---|---|---|
| GET /trainings/:id/sessions | id; sin cuerpo | 200 `{data:Session[]}`; mismo alcance que getTraining |
| POST /trainings/:id/sessions | date,title,start_time?,end_time? | 201 `{data:Session}`; trainings.manage |

Session: `id:number`, `training_id:number`, `date:string YYYY-MM-DD`,
`title:string1..160`, `start_time/end_time:string HH:mm`, `created_at:string UTC`.

```json
{"date":"2027-01-20","title":"Sesión ficticia","start_time":"09:30","end_time":"10:30"}
```

```json
{"data":{"id":4,"training_id":9,"date":"2027-01-20","title":"Sesión ficticia","start_time":"09:30","end_time":"10:30","created_at":"2026-12-13T15:00:00.000Z"}}
```

Fecha dentro de start_date/end_date inclusivos; horas reales ordenadas dentro
del horario diario padre (regla provisional documentada). Informar una sola
hora422; fuera de intervalo422; duplicado de fecha por capacitación409
`Ya existe una sesión en esa fecha para la capacitación.`; capacitación
inexistente404; cerrada409 `Una capacitación finalizada o cancelada no admite sesiones nuevas.`.
No se permiten dos sesiones diarias: conserva UNIQUE(training_id,date) del
contrato anterior hasta validar granularidad. PUT Training que excluya sesiones
devuelve409 `El nuevo intervalo excluye sesiones registradas. Revise las sesiones antes de reprogramar.`.
Se preservan históricos sin generar sesiones que no ocurrieron. No hay borrado.

Dependencia de asistencia: Franshesco podrá usar `training_sessions.id` como
`session_id`, comprobar pertenencia a `training_id` y referencia FK; deberá
validar también inscripción y capacitación. Esta entrega no crea attendance,
no cambia su API y no decide instructor por sesión; se hereda la asignación
de capacitación. Pruebas sesión/validación/migración en `sprint2-sessions`,
`sprint2-session-rules`, `sprint2-migrations`.

## Marcas — HU20/AD40/AD55

**Nuevo, decisiones de negocio provisionales:** `brands` es marca comercial,
no proveedor legal. Nombre obligatorio; no inventar RUC, contacto o razón social.
Duplicidad por nombre NFC, trim, espacios colapsados y minúsculas españolas,
conservando acentos. `normalized_name` es interno y no se expone.

| Método / endpoint | Parámetros / solicitud | Respuesta |
|---|---|---|
| GET /brands | search,active="true"/"false",page,pageSize | 200 lista paginada Brand |
| POST /brands | `{"name":"Marca ficticia"}`; active opcional true | 201 Brand |
| PUT /brands/:id | `{"name":"Marca ficticia","active":false}` | 200 Brand; desactivación conserva historia |
| GET /brands/:id/trainings | page,pageSize | 200 lista de resúmenes Training relacionados |
| PUT /brands/:id/trainings/:trainingId | `{}` | 200 `{"data":{"brand_id":1,"training_id":9}}` |

Brand: id entero, name string1..160, active boolean, created_at y updated_at UTC.
Ejemplo respuesta: `{"data":{"id":1,"name":"Marca ficticia","active":true,"created_at":"2026-12-13T15:00:00.000Z","updated_at":"2026-12-13T15:00:00.000Z"}}`.
Resumen relacionado: id,code,title,start_date,end_date,status.
Lecturas trainings.manage **o** trainings.view_all; escrituras trainings.manage.
Vacío/inválido422; duplicado409 `Ya existe una marca con ese nombre.`;
marca ausente404 `La marca no existe.`; nueva asociación a inactiva422
`Seleccione una marca activa.`; capacitación cerrada409. Vínculo idempotente,
sin auditoría duplicada; sin marca es válido. Relación N:M provisional.

## Campañas — HU21/AD41/AD57

**Nuevo, cardinalidad pendiente de validación humana:** nombre y fechas
obligatorias; un día válido; sin unicidad de nombre, generación automática ni
obligatoriedad en Training. Relaciones N:M opcionales y superposición permitida
provisionalmente. Tablas puente permiten revisar esa decisión sin alterar
las capacitaciones históricas; cualquier restricción futura exigirá revisar datos.

| Método / endpoint | Parámetros / solicitud | Respuesta |
|---|---|---|
| GET /campaigns | search,page,pageSize | 200 lista paginada Campaign |
| POST /campaigns | `{"name":"Campaña ficticia","start_date":"2027-01-01","end_date":"2027-01-31"}` | 201 Campaign |
| GET /campaigns/:id/trainings | page,pageSize | 200 lista de resúmenes Training |
| PUT /campaigns/:id/trainings/:trainingId | `{}` | 200 `{"data":{"campaign_id":2,"training_id":9}}` |

Campaign: id entero,name string1..160,start_date/end_date fechas,created_at y
updated_at UTC. Ejemplo: `{"data":{"id":2,"name":"Campaña ficticia","start_date":"2027-01-01","end_date":"2027-01-31","created_at":"2026-12-13T15:00:00.000Z","updated_at":"2026-12-13T15:00:00.000Z"}}`.
Permisos iguales a marcas. Fecha imposible, faltante o invertida422;
campaña ausente404 `La campaña no existe.`; capacitación inexistente/fuera
de alcance404; terminal409. Un vínculo se confirma con200 y par persistido.
No hay PUT de campaña ni borrado: no se solicitaron ediciones del catálogo.

## Estado de coordinación y límites

Los contratos existentes conservan campos y endpoints; las ampliaciones añaden
conteos y sesiones reales. Los endpoints nuevos están montados en `server/app.js`.
Pendiente de aprobación de **negocio**, no inexistente en código: identificador
definitivo de marca, multiplicidad de marcas/campañas, superposición, horarios
de sesiones e instructores externos. Pendiente de **integración**: HU06/HU08,
frontend de Daniela y reglas de destinatarios/avisos si se amplía Observer.
No se enviaron mensajes a compañeros ni se modificó su CI. Revisar conjuntamente
004/005/006 antes de aplicar a bases compartidas; respaldar con escritores
detenidos. Las pruebas solo abrieron bases ficticias aisladas.
