# API REST V1 — contrato ejecutable

## API incorporada ? 19/12/2026

Participantes, inscripciones, consulta por alcance y asistencia disponen de rutas ejecutables. Contrato y l?mites: [API_PARTICIPACION.md](API_PARTICIPACION.md). Las pantallas consumen estas rutas de misma procedencia; se conserva la protecci?n de sesi?n, CSRF y permisos. Diagn?stico de servidor sin escritura: `npm run db:verify`.

Actualización17/12/2026: PostgreSQL preparado para Supabase conserva los campos,
roles, cookies y CSRF del frontend. El administrador inicial se crea por el
comando de servidor `npm run db:admin`, sin endpoint público de autorregistro.
Luego se utiliza el login existente y Usuarios/Roles. [Guía](SUPABASE_POSTGRESQL.md).

Base local: `http://127.0.0.1:3001/api`. Desarrollo web: proxy desde `127.0.0.1:5173/api`. Se conserva el idioma de campos y rutas de `IMPLEMENTATION_CONTRACT.md`; ese documento cubre también módulos futuros. Esta página describe **únicamente lo disponible**.

## Formato y seguridad

Enviar `Content-Type: application/json` en POST/PUT/PATCH/DELETE, incluido logout con `{}`. Objetos: `{ "data": ... }`. Listas paginadas: `{ "data": [], "meta": { "page": 1, "pageSize": 20, "total": 0, "totalPages": 0 } }`. Errores: `{ "error": { "message": "...", "fields": { "campo": "detalle opcional" } } }`.

La cookie `sgc_session` es HttpOnly, SameSite=Lax, Path=/api y dura ocho horas. Sólo su hash se guarda en la base. En producción es Secure y requiere HTTPS. Después de login o `GET /auth/me`, conservar `data.csrfToken` en memoria y enviar `X-CSRF-Token` en cada mutación autenticada. No guardar claves ni tokens en código o localStorage. Cambiar contraseña o desactivar cuenta revoca sus sesiones; permisos se recargan en cada petición.

Login limita diez intentos por IP en una ventana de quince minutos, incluidos correctos. Se devuelve 429 y Retry-After al excederla. El límite está en memoria de un proceso: un despliegue distribuido requiere otro almacenamiento. No se configura trust proxy de forma implícita.

| HTTP | Ruta | Autorización | Resultado |
|---|---|---|---|
| GET | `/health` | Pública | 200, conexión PostgreSQL comprobada; data.database="postgresql" |
| POST | `/auth/login` | Pública; JSON | 200, usuario + CSRF + cookie |
| GET | `/auth/me` | Sesión activa | 200, usuario + CSRF |
| POST | `/auth/logout` | Sesión + CSRF | 200, cierra sesión y cookie |
| GET | `/config` | Sesión | Estados/modalidades y umbrales candidatos |
| GET | `/dashboard` | Sesión | Resumen filtrado por alcance y cinco próximas actividades |
| GET | `/users` | users.manage | Listado, filtros y paginación |
| GET | `/users?role=instructor` | people.manage o users.manage | Selector; people.manage recibe únicamente ID, nombres, activo y especialidad |
| GET | `/instructors` | people.manage o users.manage | Alias GET del selector; no módulo CRUD completo |
| GET | `/users/:id` | users.manage | Perfil sin hash |
| POST | `/users` | users.manage + CSRF | 201, crea perfil y roles |
| PUT | `/users/:id` | users.manage + CSRF | 200, edita perfil; contraseña opcional |
| PUT | `/users/:id/roles` | roles.manage + CSRF | 200, asigna roles |
| GET | `/roles`, `/permissions` | users.manage o roles.manage | Catálogos |
| PUT | `/roles/:id` | roles.manage + CSRF | 200, edita nombre y permisos salvo administrador |
| GET | `/trainings` | Sesión; alcance en servidor | Listado/filtros/paginación |
| GET | `/trainings/:id` | Sesión; alcance en servidor | Detalle; 404 si no corresponde a su cuenta |
| POST | `/trainings` | trainings.manage + CSRF | 201, registra capacitación |
| PUT | `/trainings/:id` | trainings.manage + CSRF | 200, actualiza capacitación |

Asignar roles requiere `roles.manage`. Una cuenta con `users.manage` delegado pero sin `roles.manage` sólo puede crear participantes sin permisos administrativos y no puede editar cuentas con permisos `users.manage` o `roles.manage`. Si el rol participante recibió alguno de esos permisos, también se rechaza el alta delegada. La cuenta administrativa inicial tiene ambos permisos. El catálogo tiene seis roles fijos; no hay POST/DELETE de roles. Se protege el último administrador activo y los permisos del rol administrador.

Alcance: trainings.manage/trainings.view_all ven todo; teaching.manage ve sólo el instructor asignado. Participantes no tienen inscripciones en V1 y obtienen lista vacía. Permisos de reportes/certificados son capacidades de diseño sin endpoints en esta entrega; no habilitan botones simulados.

## Ejemplos sin secretos

Inicio de sesión: usar las credenciales ficticias definidas localmente, no una contraseña de este documento:

```http
POST /api/auth/login
Content-Type: application/json

{"email":"admin@demo.test","password":"<contraseña local definida en .env>"}
```

La respuesta es `{data:{user:{id,first_name,last_name,email,document,active,department,specialty,roles,permissions,...},csrfToken:"<token de esta sesión>"}}`. Nunca incluye `password_hash`. En los siguientes ejemplos los valores entre `<...>` deben sustituirse por los obtenidos en la propia sesión.

```http
POST /api/users
Content-Type: application/json
Cookie: sgc_session=<cookie recibida>
X-CSRF-Token: <csrfToken recibido>

{"first_name":"Persona","last_name":"Ficticia","email":"persona@demo.test","document":null,"active":true,"department":"Área ficticia","specialty":"","password":"<contraseña ficticia de 12 a 128 caracteres>","roles":["participante"]}
```

Devuelve 201 con el usuario persistido. El correo se normaliza a minúsculas; correo y documento opcional son únicos. Nombres/apellidos 1–80 caracteres; área/especialidad hasta120; documento hasta20 sin asumir DNI. Roles al menos uno, sin repetidos. `PUT /users/:id` recibe el perfil completo; omitir password para conservarla y omitir roles si sólo se edita perfil. No se eliminan identidades: active=false conserva referencias.

```http
POST /api/trainings
Content-Type: application/json
Cookie: sgc_session=<cookie recibida>
X-CSRF-Token: <csrfToken recibido>

{"code":"FICT-001","title":"Actividad ficticia","description":"Ejemplo académico","start_date":"2027-01-20","end_date":"2027-01-20","start_time":"09:00","end_time":"11:00","modality":"presencial","location":"Sala ficticia","capacity":20,"status":"planificada","instructor_id":null}
```

Devuelve 201 con ID, campos guardados, responsable tomado de la sesión, marcas temporales, instructor_name, enrolled_count=0 y available_seats=capacity. `sessions` y `enrollments` vacíos son campos reservados, no evidencia de módulos implementados. El PUT usa la misma forma y mantiene al responsable original. El cliente no puede suplantar el responsable enviando otro ID.

Código único sin distinguir mayúsculas (1–30), título3–160, descripción hasta4000, lugar1–240, capacidad entera1–10000. Fecha final igual/posterior a inicial; fechas reales YYYY-MM-DD. Horario diario HH:mm con fin posterior a inicio, incluso para actividades de varios días. Instructor opcional, activo y con rol instructor. Estos límites son supuestos por validar.

Alta sólo planificada/programada. Transiciones: planificada→programada/cancelada; programada→planificada/en_curso/cancelada; en_curso→finalizada/cancelada. Finalizada/cancelada no admiten ediciones. El estado no se calcula automáticamente por reloj.

Verificación de compatibilidad de Adel (17/11/2026, HU-03/HU-04): la extracción de validadores/repositorio conserva estos endpoints y sus formatos. PUT recibe el objeto completo, con los mismos valores predeterminados para descripción, estado e instructor si se omiten; no es PATCH. La prueba de responsable incluye editar desde otra cuenta gestora. Un fallo deliberado de auditoría devuelve 500 genérico y revierte tanto alta como edición. La migración 002 añade a SQLite la validación de fechas/horas que la API ya exigía. Véanse `tests/trainings.test.js`, `tests/training-migration.test.js` y [resultados](PRUEBAS.md).

## Filtros y errores

Usuarios: `search`, `role`, `page`, `pageSize`. Capacitaciones: `search`, `status`, `from`, `to`, `page`, `pageSize`; fechas filtran la fecha de inicio inclusivamente. Filtros vacíos se omiten. Búsqueda literal (se escapan comodines LIKE); consultas SQL parametrizadas. Paginación: page1–100000, pageSize1–100, predeterminados1/20.

| Código | Significado |
|---|---|
| 400 | JSON malformado |
| 401 | Falta sesión/expiró o credenciales inválidas |
| 403 | Falta permiso o CSRF inválido |
| 404 | Registro/ruta ausente o detalle fuera del alcance |
| 409 | Duplicado, transición inválida, cierre o administrador protegido |
| 413 | JSON supera64KiB |
| 415 | Mutación sin application/json |
| 422 | Forma/campos/rango inválidos |
| 429 | Exceso de intentos de login |
| 500 | Error interno con mensaje genérico; detalle sólo servidor |

No se implementan todavía /enrollments, /sessions, /history, /reports ni /certificates. Consultar su diseño en los diagramas y backlog sin confundirlos con rutas disponibles.
# Ampliación de Franshesco - 18/11/2026

Se conservan las rutas y respuestas de usuarios, roles y autenticación. La
implementación separa sus responsabilidades sin cambiar el login por correo.

| Ruta | Autorización | Respuesta |
|---|---|---|
| `GET /api/notifications?page=1&pageSize=10` | Sesión activa, propietario y alcance actual de capacitación | `{data:[{id,training_id,title,message,created_at,read_at}],meta}` |
| `PATCH /api/notifications/:id/read` con `{}` | Sesión, CSRF, propietario y alcance actual | `{data:{message}}`; 404 si es ajeno/no disponible, idempotente |
| `POST /api/notifications/retry` con `{}` | Sesión, CSRF, `trainings.manage` | `{data:{processed,pending}}`; procesa hasta 50 eventos por llamada |

Las nuevas rutas no aceptan `user_id` del cliente para escoger destinatario.
Se generan avisos al crear en programada, al programar o al modificar datos
realmente. Crear planificada y repetir un PUT idéntico no generan eventos.
Los avisos no se envían por correo/WhatsApp ni se entregan en tiempo real.
Un fallo del consumidor conserva el evento para reintento y no convierte en
error una capacitación ya confirmada. Política y límites en
[documentación individual](franshesco/README.md).

## Ampliación Sprint2 de Adel — 13/12/2026

Contrato detallado y ejemplos: [CONTRATOS_API_ADEL_SPRINT2.md](CONTRATOS_API_ADEL_SPRINT2.md).
Rutas nuevas: GET /instructors/:id, POST /instructors, PUT /instructors/:id;
GET/POST /brands, PUT /brands/:id;GET/POST /campaigns;
GET /brands|campaigns/:id/trainings y PUT /brands|campaigns/:id/trainings/:trainingId;
GET/POST /trainings/:id/sessions. Todas con prefijo/api.
Conteos enrolled_count/available_seats y dashboard son reales/scoped;
detalle Training incluye sesiones persistidas. Se conservan rutas/campos anteriores.
No existe todavía POST enrollments ni API de asistencia en este incremento.
Las rutas comerciales dependen de decisiones provisionales documentadas.

## API integrada del Sprint 3 · 22/12/2026

Estado vigente adicional; conserva los antecedentes del documento. Todas estas
rutas requieren sesión. Mutaciones: cookie HttpOnly y `X-CSRF-Token`.

| Método y ruta (prefijo `/api`) | Entrada / respuesta | Autorización |
|---|---|---|
| POST `/trainings/:id/enrollments` | `{participant_id}` → 201 `{data:inscripción}` | `trainings.manage`, participante activo y cupo |
| PATCH `/enrollments/:id` | `{status:inscrito/cancelado}` → `{data}` | `trainings.manage`, estado abierto |
| GET `/trainings/:id/enrollments` | `page,pageSize` → `{data,meta}` | gestor académico, RR. HH. o instructor asignado |
| GET `/enrollments` | `page,pageSize` → `{data,meta}` | datos propios del participante, asignados del instructor o alcance gestor |
| GET `/enrollments/:id/results` | `{data:Result}` | mismo alcance |
| GET `/history` | `page,pageSize,participant_id?` → `{data,meta}` | propio; ajeno solo `history.view` |
| GET `/sessions/:id/attendance` | `{data:marcas[]}` | gestión, instructor asignado o solo marcas propias con inscripción activa |
| PUT `/sessions/:id/attendance` | `{records:[{enrollment_id,status}]}` → `{data:marcas[]}` | gestión o instructor asignado y estado abierto |
| PUT `/enrollments/:id/evaluation` | `{grade,observation?}` → `{data:Result}` | instructor asignado con `teaching.manage` e inscripción activa en curso abierto |
| POST `/enrollments/:id/certificate` | `{type?}` → 201/200 `{data:Result}` | `certificates.manage`, elegibilidad o emisión existente |
| GET `/certificates/:id/download` | `application/pdf`, `Content-Disposition: attachment` | titular con `learning.view` o `certificates.manage`; vigente |

El listado paginado admite hasta 100 filas por página. Incluye el conteo de
sesiones, marcas, porcentaje y datos disponibles de evaluación y emisión.
El detalle de capacitación mantiene la nómina mínima de participación.
Una cuenta de participante recibe solo su inscripción. El control de acceso
se aplica en el servidor. El alta de una inscripción cancelada la reactiva.

Las tres respuestas individuales usan el tipo `Result` de [results.ts](../src/results.ts).
Ejemplo para una inscripción ficticia sin documento emitido.

```json
{"data":{"enrollment_id":7,"attendance":80,"evaluation":{"grade":"14","observation":"Aprobado"},"certificate":null}}
```

La nota se acepta como número o texto decimal de 0 a 20, se persiste como
número y el panel la recibe como texto. La observación admite 2000 caracteres.
Sin evaluación, `evaluation` es null. Sin marcas, `attendance` es null.
Se admiten lotes de 1 a 500 marcas sin repetir inscripciones.

El objeto de emisión incluye `id`, `type`, `issued_at` y `downloadable`.
El tipo predeterminado es `certificado`. La opción `constancia` comparte
los requisitos de aprobación y la restricción de un documento por inscripción.
La primera emisión devuelve 201 y repetir la misma emisión vigente devuelve 200.
Otro tipo o una emisión anulada producen 409. El servidor conserva el PDF
original. Los cambios académicos en actividades cerradas se rechazan.
La certificación está habilitada inicialmente y omitir `certification_enabled`
en una edición mantiene el valor anterior.

Health añade `version: "sprint3-working-increment"` y el identificador del commit si Render lo proporciona. El procesador de avisos
genera recordatorios internos a 24 h y reintenta eventos al arrancar/cada minuto.
Reglas, limitaciones y demostración: [entrega Sprint 3](franshesco/SPRINT_3_ENTREGA.md).

## Ampliación Sprint 3 — HU-13, HU-14, HU-23, HU-25, HU-27 y soporte HU-22 · 23/12/2026

Todas las rutas comparten prefijo `/api`, cookie HttpOnly `sgc_session`, validación Zod, SQL parametrizado en PostgreSQL y `X-CSRF-Token` con `Content-Type: application/json` en mutaciones (incluido `DELETE` con `{}`).

| Método y ruta (prefijo `/api`) | Entrada / respuesta | Autorización |
|---|---|---|
| GET `/history` | `page,pageSize,participant_id?,from?,to?,status?` → `{data,meta}` | Propio (`learning.view`); ajeno e identidad histórica (`history.view`). Snapshot `REPEATABLE READ READ ONLY`. |
| GET `/reports` | `from?,to?,status?,training_id?,instructor_id?,site_id?,page,pageSize` → `{data:{summary,by_status,trainings},meta}` | `reports.view`. Sin dividir entre cero en conjuntos vacíos. |
| GET `/reports/export.csv` | Mismos filtros → `text/csv` con todas las filas coincidentes + fila `TOTAL` (límite 5000 cursos) | `reports.view`. Neutralización de fórmulas CSV (incluido ancho completo). |
| GET `/dashboard` | `include=reports` opcional (+ mismos filtros de reporte) → agrega `reports:{summary,by_status}` | `reports.view` solo cuando se solicita `include=reports`; sin el parámetro conserva la respuesta histórica. |
| GET `/sites`, GET `/sites/:id` | `search?,active?,page,pageSize` → `{data,meta}` / `{data:Site}` | Sesión activa. |
| POST `/sites`, PUT `/sites/:id` | `{name,active?}` → 201/200 `{data:Site}` | `workers.manage` + CSRF. |
| GET `/areas` | `site_id?,active?,page,pageSize` → `{data,meta}` | Sesión activa. |
| POST `/areas`, PUT `/areas/:id` | `{site_id,name,active?}` / `{name,active?}` → 201/200 `{data:Area}` | `workers.manage` + CSRF. |
| GET `/workers`, GET `/workers/:id`, GET `/workers/:id/assignments` | `search?,site_id?,area_id?,page,pageSize` → `{data,meta}` / `{data:Worker}` | `workers.manage` o `history.view`. |
| POST `/workers`, PUT `/workers/:id` | `{user_id,site_id,area_id}` / `{site_id,area_id}` → 201/200 `{data:Worker}` | `workers.manage` + CSRF. Traslados agregan fila en `worker_assignments`. |
| PUT `/trainings/:id/sites` | `{site_ids:number[]}` → 200 `{data:TrainingDetail}` | `trainings.manage` + CSRF. Vacío = sin sede (p. ej. virtual); múltiples = multisede. |
| GET `/trainings` | Añade filtro `site_id?` sobre `training_sites` (404 si sede no existe) | Alcance de sesión conservado (`trainingScope`). Cada curso incluye `sites`. |
| PATCH `/trainings/:id/reschedule` | `{start_date,end_date,start_time,end_time,reason}` → 200 `{data:{training,rescheduling}}` | `trainings.manage` + CSRF. Solo `planificada`/`programada`; rechaza sesiones fuera del nuevo rango (409). |
| GET `/trainings/:id/reschedulings` | `page,pageSize` → `{data,meta}` | `trainings.manage` o instructor asignado con `teaching.manage` (404 para terceros). |
| GET `/requirements`, GET `/requirements/:id` | `active?,site_id?,page,pageSize` → `{data,meta}` / `{data:Requirement}` | `requirements.manage` o `history.view`. |
| POST `/requirements`, PUT `/requirements/:id` | `{name,description?,site_id?,area_id?,compliance,period_start,period_end,training_ids,active?}` | `requirements.manage` + CSRF. `compliance`: `inscripcion`, `asistencia` o `aprobacion`. |
| PUT `/requirements/:id/exemptions/:workerId` | `{reason}` → 200 `{data:Exemption}` | `requirements.manage` + CSRF. |
| DELETE `/requirements/:id/exemptions/:workerId` | `{}` → 200 `{data:{message}}` | `requirements.manage` + CSRF. |
| GET `/pending-workers`, GET `/requirements/:id/pending-workers` | `requirement_id` (en ruta plana), `site_id?,area_id?,search?,status?` (`pendiente\|cumple\|exento\|todos`) → `{data,meta:{...,requirement,summary}}` | `history.view` o `requirements.manage`. |
