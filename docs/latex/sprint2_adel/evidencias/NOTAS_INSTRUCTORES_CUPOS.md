# HU-05, HU-17 y HU-19: implementación y contratos comprobados

Fecha: 2026-12-13, America/Lima. Base inspeccionada: `99736e7`, rama
`feature/adel-refactor-backend`. Esta nota distingue contribuciones nuevas de
funciones preexistentes. No equivale a coordinación humana realizada ni a cierre
de la Definition of Done.

## Diagnóstico previo

| Historia / subtarea | Estado inicial | Código existente | Trabajo añadido | Dependencia |
|---|---|---|---|---|
| HU-05 / AD-5 / AD-49 | Implementada parcialmente | Asignación `instructor_id` en POST/PUT trainings; instructor activo con rol; catálogo GET instructors; estado terminal bloqueado | CP-03 explícito por API, sustitución/desasignación, consulta por instructor, rechazo sin cambios | Frontend de Daniela conservado; un instructor por capacitación sigue siendo supuesto |
| HU-17 / AD-17 / AD-51 | Implementada parcialmente | users, user_roles, especialidad y estado; GET instructors; usuario genérico administrativo | POST/PUT instructors y GET instructors/:id acotados a people.manage/users.manage; validación común, auditoría, revocación de sesiones, pruebas | Externos sin cuenta y relación con marcas pendientes de negocio |
| HU-19 / AD-19 / AD-53 | Implementada parcialmente | capacity entero 1..10000; transacción BEGIN IMMEDIATE; conteo constante cero | Conteo persistido, disponibilidad, reducción protegida, tabla compartida y triggers, puerto de capacidad; CP-04 SQL/servicio y concurrencia real | Endpoint/flujo de inscripción y cancelación de Franshesco no implementado aquí |

## Decisiones técnicas propuestas para registro central

1. **Identidad común para instructores.** Reutilizar users/user_roles,
   validación de usuarios, hash y repositorios. Alternativa descartada: tabla
   Instructor con datos personales duplicados. Es compatible con el contrato
   vigente. Conserva una cuenta con contraseña para cada instructor: no resuelve
   el caso de externos sin cuenta. Especialidad sigue siendo opcional, como en
   el modelo existente; no se inventa una obligación.
2. **Caso de uso restringido independiente.** Nuevo servicio de instructores
   recibe puertos por inyección y no importa Express ni SQL. No modifica las
   políticas del servicio de usuarios de Franshesco. La creación fija instructor;
   la edición conserva los roles actuales. Solo admite perfiles con roles
   instructor/participante y permisos teaching.manage/learning.view. Una cuenta
   privilegiada se gestiona por la vía administrativa existente. Crear con un
   rol instructor que recibió permisos adicionales se rechaza para impedir una
   escalada mediante una asignación aparentemente inocua.
3. **Contrato compartido de cupos.** La migración 004 crea enrollments según el
   contrato anterior, sin crear rutas de inscripción ni duplicar participantes.
   Alternativa de devolver siempre cero descartada porque produce información
   falsa cuando comienza la integración. Alternativa de crear un segundo registro
   de ocupación descartada por duplicación. Franshesco debe reutilizar esta tabla,
   evitar otra migración con el mismo nombre y validar participantes/permisos en
   su operación. La preparación del contrato no prueba aceptación de ese integrante.
4. **Consistencia en SQLite.** BEGIN IMMEDIATE serializa escritores; los triggers
   verifican INSERT activo, reactivación y movimiento hacia otro curso, y reducción
   de capacidad. Una cancelación libera cupo por excluir status cancelado del
   conteo. UNIQUE(training_id,participant_id) exige reactivar la fila, sin crear
   una segunda inscripción histórica. Es el comportamiento del contrato previo;
   listas de espera y sobrecupos no están autorizados ni añadidos.
5. **CP-04 por capa compartida.** La prueba usa el puerto y SQL real, incluida una
   carrera entre dos workers/conexiones contra una base aislada; obtiene una
   aceptación y un rechazo. No afirma probar POST enrollments, que no existe.
6. **Corrección de regresión sobre esquemas anteriores.** El ensayo preexistente
   de Franshesco para migración003 usa seedDemo con esquemas001/002. Las consultas
   ampliadas que asumían enrollments provocaron un fallo real porque004 no se
   había aplicado en ese ensayo. Se conserva la prueba anterior y se consulta
   explícitamente sqlite_schema: antes de004, sin tabla enrollments, el conteo es
   cero. Después se ejecuta la consulta real. No se capturan ni silencian otros
   errores. La aplicación ordinaria sigue aplicando todas las migraciones. El
   mismo tratamiento cubre readCapacity y dashboard en esos esquemas históricos.

## API de instructores

Se monta `createInstructorRouter(db)` en `/api`. GET `/api/instructors` permanece
en la ruta de usuarios preexistente, con paginación y proyección reducida para
coordinador. GET por ID, POST y PUT son nuevos. Las mutaciones requieren sesión activa y
`X-CSRF-Token`, con permiso `people.manage` o `users.manage`. No basta ocultar
acciones en la interfaz.

### GET /api/instructors/:id

Devuelve200 con `{data: usuario}` completo, sin password_hash, para recuperar
email, document, department y specialty necesarios en la edición. La lista
reducida existente conserva su contrato. Requiere sesión y permiso
people.manage/users.manage; no requiere CSRF al ser lectura. Aplica la misma
protección que PUT:403 para perfiles con roles/permisos adicionales y404 para
personas sin rol instructor o inexistentes. ID inválido devuelve422. El
participante recibe403 y una sesión ausente401. El ejemplo de usuario de POST
representa también el esquema de esta respuesta.

### POST /api/instructors

Ejemplo ficticio (la contraseña se utiliza exclusivamente en pruebas):

```json
{
  "first_name": "Persona",
  "last_name": "Ficticia",
  "email": "instructor-nuevo@demo.test",
  "password": "Pruebas-ficticias-2026!",
  "specialty": "Seguridad ficticia",
  "active": true
}
```

Campos: first_name y last_name string obligatorios 1..80; email string válido
hasta254, normalizado a minúsculas; password string obligatorio12..128;
document string opcional máximo20 o null, único si informado; active boolean
opcional defaulttrue; department/specialty strings opcionales hasta120 default
vacío. `roles` puede omitirse o contener exactamente `["instructor"]`; otras
asignaciones reciben403. Campos desconocidos reciben422.

Respuesta201: `{ "data": { "id": 5, "first_name": "Persona", "last_name":
"Ficticia", "email": "instructor-nuevo@demo.test", "document": null,
"active": true, "department": "", "specialty": "Seguridad ficticia",
"roles": ["instructor"], "permissions": ["teaching.manage"], "created_at":
"2026-12-13T12:00:00.000Z", "updated_at": "2026-12-13T12:00:00.000Z" } }`.
ID y fechas son ejemplos, no evidencia de una fila real. Nunca devuelve hash.

### PUT /api/instructors/:id

ID entero positivo seguro. Objeto completo de perfil con los mismos campos;
password es opcional. Omisiones de active/department/specialty conservan los
valores predeterminados del validador común, por lo que el cliente debe enviar
el perfil completo. Ejemplo:

```json
{
  "first_name": "Persona",
  "last_name": "Ficticia",
  "email": "instructor-nuevo@demo.test",
  "document": null,
  "active": false,
  "department": "Área ficticia",
  "specialty": "Especialidad actualizada"
}
```

Respuesta200 con el mismo esquema de usuario. Mantiene ID, relaciones con
trainings y roles actuales, aunque el payload incluya instructor. Cambiar
contraseña o desactivar revoca las sesiones del instructor. No borra historia.

Errores JSON comunes `{ "error": { "message": "...", "fields": { ... } } }`
con fields solo cuando corresponde:401 sesión ausente;403 permiso/CSRF,
`La gestión de instructores no permite asignar otros roles.`, cuenta privilegiada
o rol alterado;404 `El instructor no existe.`;409 `El correo ya está registrado.`
o `El documento ya está registrado.`;422 `Revise los campos indicados.`;500
genérico ante fallo inesperado con rollback. No se devuelve el mensaje interno
de auditoría/SQLite.

## Asignación y capacidad: contratos existentes ampliados

POST/PUT `/api/trainings` sigue recibiendo el objeto completo y `instructor_id`
nullable. Mantiene la máquina de estados y elegibilidad previa. GET
`/api/trainings` y GET `/api/trainings/:id` devuelven ahora conteos reales
`enrolled_count` y `available_seats`. `capacity` sigue entero1..10000. PUT
rechaza409 con campo capacity si la reducción queda por debajo de activos;
no cambia capacitación ni auditoría.

GET `/api/dashboard` cuenta ahora inscripciones activas mediante JOIN con
trainings y el mismo alcance del usuario: global para gestores, asignadas para
instructor. No incluye canceladas. Conserva el alcance vacío de participantes
que ya tenía el servicio; la consulta de capacitaciones inscritas pertenece a
Franshesco y no se desarrolla aquí.

Puerto interno para Franshesco:

```js
transaction(db, () => {
  assertAvailableSeat(db, trainingId);
  // Validar participante, duplicidad y permisos; insertar en enrollments
  // con el repositorio de inscripción de HU-06. Esta parte no se añade aquí.
});
```

`readCapacity(db,id)` devuelve `{id,capacity,status,enrolled_count,available_seats}`.
`assertAvailableSeat(db,id)` devuelve lo mismo si puede inscribir;404 si no
existe,409 si no hay cupo o está finalizada/cancelada. `calculateAvailableSeats`
es la regla aislada. No sustituye la transacción; llamar antes del BEGIN abre una
ventana de carrera. Los triggers son defensa adicional para escritores directos.
Sus errores SQLite no tienen una ruta HTTP propia; el futuro endpoint debe usar
el puerto dentro de la transacción y mapear conflictos esperados adecuadamente.

## Diccionario de datos: enrollments (004)

| Campo | Tipo SQLite | Restricción / significado |
|---|---|---|
| id | INTEGER | PK, identificador de inscripción |
| training_id | INTEGER | NOT NULL FK trainings(id), sin borrado en cascada |
| participant_id | INTEGER | NOT NULL FK users(id); HU-06 verifica rol/estado de participante |
| status | TEXT | NOT NULL, inscrito/cancelado, default inscrito |
| created_at | TEXT | NOT NULL, fecha ISO provista por servicio de inscripción |
| updated_at | TEXT | NOT NULL, fecha ISO actualizada por servicio de inscripción |

Combinación única training_id+participant_id; índice training_id+status para
conteo. Triggers: enrollments_capacity_insert, enrollments_capacity_update,
trainings_capacity_update. No se reconstruye ninguna tabla histórica.
Las pruebas aplicaron004 únicamente sobre bases aisladas; no se ejecutó
db:migrate contra la base de trabajo.

## Pruebas y evidencia

`tests/sprint2-instructors.test.js`: nueve pruebas, incluidas reglas unitarias,
integración API, validación/duplicidad, permisos/CSRF, historial, rollback y CP-03.
`tests/sprint2-capacity.test.js`: ocho pruebas, incluidas regla aislada, CP-04,
reducción, cancelación, movimiento/reactivación, terminales, FK, rollback,
preservación/idempotencia004 y carrera con dos conexiones independientes.
Las dos pruebas añadidas tras la revisión técnica comprueban recuperar un perfil
completo y editarlo, así como el conteo del dashboard global/por instructor,
excluyendo canceladas y sin ampliar el alcance del participante.

TDD observado: `tdd-instructor-red.txt` documenta esperado201/actual404 y exit1
antes de crear el endpoint. `tdd-instructor-green.txt` ejecuta la misma prueba y
registra1 aprobada exit0. Se separaron validador/servicio/ruta con repositorios
existentes durante la implementación. No se afirma un ciclo REFACTOR adicional
si no hay una modificación separada que lo pruebe.

`instructores-cupos-verificacion.txt` guarda la primera comprobación15/15;
`instructores-cupos-revision.txt` registra la comprobación posterior con las17
pruebas de estos módulos y las9 preexistentes de eventos de Franshesco. Estos
controles no acreditan ejecución remota de GitHub Actions, revisión humana,
integración a main ni cierre completo de HU-19 sin el flujo de inscripción.
