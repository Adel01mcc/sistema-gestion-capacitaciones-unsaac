# Sprint 2: guía de Franshesco y contrato para Brenda

Fecha: 14/12/2026, America/Lima. Diagnóstico y propuesta para revisión del equipo.
Este documento no implementa las API pendientes ni acredita historias terminadas.

## 1. Qué te corresponde

La distribución adjunta asigna desarrollo backend y pruebas a Franshesco:

| Tarea del encargo | Resultado esperado | Estado observado en esta rama |
| --- | --- | --- |
| AD-42 / HU-22 | Trabajadores por sede y área | Falta modelo organizativo, migración, servicio y API. `users.department` no implementa sedes ni áreas relacionadas. |
| AD-6 / HU-06 | Inscribir personas existentes en una capacitación | Pendiente. Crear una cuenta con rol participante no equivale a inscribirla. |
| AD-7 / HU-07 | Instructor consulta capacitaciones asignadas | Hay una base funcional: GET `/api/trainings` y detalle filtran por instructor cuando solo tiene `teaching.manage`. Falta comprobar los criterios del Sprint. |
| AD-11 / HU-11 | Participante consulta capacitaciones inscritas | Pendiente. Actualmente obtiene lista vacía porque no existen inscripciones. |
| AD-8 / HU-08 | Asistencia por sesión e inscripción | Pendiente; depende también de sesiones, a cargo de Adel. |
| Tarea técnica de CI | Automatizar verificaciones en GitHub Actions | Existe `.github/workflows/ci.yml`; falta adecuar la separación de pruebas al alcance actual y verificar una ejecución remota. |

El encargo contiene pruebas de integración y de sistema además de unitarias.
La indicación actual de Franshesco es centrarse en **pruebas unitarias**. Esta
guía prioriza ese alcance y señala las otras comprobaciones como pendientes;
no cambia la distribución del equipo ni declara satisfecha su Definition of Done.

- **Unitaria:** llama a un validador, política o servicio con colaboradores
  simulados. Comprueba una regla sin servidor HTTP ni base real.
- **De integración:** comprueba varias piezas juntas, por ejemplo Express,
  servicios y SQLite mediante Supertest. Una base en memoria no la convierte
  automáticamente en unitaria.
- **De sistema:** recorre la aplicación completa, por ejemplo con Playwright.
- **Integración continua (CI):** ejecuta comandos automáticamente ante cambios.
  Puede ejecutar solo unitarias y compilación; no es un tipo de prueba.

Sí habrá que modificar código para implementar lo pendiente y escribir sus
pruebas. El primer entregable para desbloquear a Brenda puede ser este contrato,
sin esperar a terminar todas las API. No hace falta rehacer el proyecto.

## 2. Git: situación y siguientes pasos

Verificación de lectura con `git ls-remote --heads origin dev/franshesco
integracion/pruebas-equipo main`, el 14/12/2026:

| Rama en GitHub | Commit observado |
| --- | --- |
| `dev/franshesco` | `b4b434c39b6b921108a8486852125dd5d0484e66` |
| `integracion/pruebas-equipo` | `7a470d25b831f000141de2f557dbf70cc464c691` |
| `main` | `99736e7795132ca56894de927839bcff2453218a` |

Rama local activa: `dev/franshesco`, en `b4b434c` (`Punto final fran 1`).
Comparación local con integración: 0 commits exclusivos de Franshesco y 6 de
integración. Incluyen cambios frontend de compañeros. La consulta remota
confirmó los hashes; no se hizo fetch, merge, commit, push ni PR en este diagnóstico.
La referencia local de main está desactualizada respecto a GitHub.

Rama compartible:
https://github.com/Adel01mcc/sistema-gestion-capacitaciones-unsaac/tree/dev/franshesco

Puedes seguir usando **`dev/franshesco`**; ya cumple la regla de rama individual.
Crear otra rama por historia es opcional si el equipo adopta esa organización.
El destino del PR es `integracion/pruebas-equipo`, según la distribución adjunta.

Había un cambio local previo en `.env.example`, que este trabajo conserva.
Antes de actualizar la rama, revisa y guarda tus cambios pendientes de forma
deliberada. No copies secretos de `.env` a `.env.example` ni los incluyas en Git.
Con el árbol de trabajo preparado, estos son los pasos sugeridos, **no ejecutados**:

```powershell
git fetch origin
git switch dev/franshesco
git merge --ff-only origin/integracion/pruebas-equipo
```

Si el avance directo falla porque las ramas divergieron, revisa el historial y
coordina la integración. No fuerces la actualización ni descartes aportes.
Después: implementar una historia, ejecutar las unitarias pertinentes, revisar
el diff, seleccionar archivos concretos con `git add`, hacer un commit asociado
a la tarea y subir `dev/franshesco`. Ejemplo de mensaje futuro, solo cuando exista
ese cambio: `test(AD-8): rechazar asistencia de inscripciones ajenas`.

No subas una captura como sustituto del código de pruebas. Las evidencias
acompañan al código y deben proceder de ejecuciones reales. No se ha consultado
Jira ni el historial de ejecuciones de Actions en este diagnóstico.

## 3. Convenciones para el frontend

Las rutas siguientes usan prefijo `/api` y nombres en inglés para conservar
el contrato existente. Las marcadas **propuestas** no funcionan todavía.
Brenda puede simularlas, identificándolas como datos ficticios.

- Éxito individual: `{ "data": { ... } }`.
- Listado: `{ "data": [], "meta": { "page": 1, "pageSize": 20,
  "total": 0, "totalPages": 0 } }`.
- Error: `{ "error": { "message": "...", "fields": { "campo": "..." } } }`;
  `fields` es opcional.
- Paginación existente: `page` entre 1 y 100000, `pageSize` entre 1 y 100;
  valores predeterminados 1 y 20.
- Sesión con cookie HttpOnly. Login y GET `/api/auth/me` devuelven
  `data.csrfToken`. Las mutaciones autenticadas requieren `X-CSRF-Token`
  y JSON. Conservar el uso de `src/api.ts`, que ya gestiona estas peticiones.
- Las respuestas nunca llevan contraseñas ni `password_hash`.
- GET no lleva cuerpo. POST crea, PUT reemplaza los campos editables definidos
  y PATCH modifica el estado indicado. No se propone DELETE: desactivar o
  cancelar conserva referencias e historial.

## 4. Participantes e identidad: disponible hoy

HU-06 inscribe una identidad existente. No exige crear una segunda tabla de
personas ni duplicar la cuenta del trabajador.

| Método y ruta existentes | Permiso | Uso |
| --- | --- | --- |
| GET `/api/users?role=participante&page=1&pageSize=20` | `users.manage` o `people.manage` | Seleccionar participantes. |
| GET `/api/users/:id` | `users.manage` | Consultar perfil completo. |
| POST `/api/users` | `users.manage` | Crear identidad, si todavía no existe. |
| PUT `/api/users/:id` | `users.manage` | Editar perfil completo; contraseña opcional. |

`people.manage` sin `users.manage` recibe un selector reducido: `id`,
`first_name`, `last_name`, `active`, `specialty`. No debe construir una pantalla
que suponga correo o documento en esa respuesta. Ejemplo de GET para esa cuenta:

```json
{
  "data": [{ "id": 4, "first_name": "Persona", "last_name": "Ficticia", "active": true, "specialty": "" }],
  "meta": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 }
}
```

Ejemplo ficticio de entrada POST `/api/users`:

```json
{
  "first_name": "Persona", "last_name": "Ficticia",
  "email": "persona@demo.test", "document": "FICTICIO-01",
  "active": true, "department": "Área ficticia", "specialty": "",
  "password": "Clave-ficticia-2026!", "roles": ["participante"]
}
```

Devuelve 201 con `data` que contiene `id`, nombres, correo, documento, estado,
área, especialidad, roles, permisos y fechas `created_at`/`updated_at`; no
devuelve la contraseña. PUT devuelve 200 con el mismo tipo de perfil.
Validaciones existentes: nombres y apellidos 1–80 caracteres, correo válido
hasta 254 y normalizado a minúsculas, documento opcional hasta 20 y único,
área/especialidad hasta 120, contraseña 12–128, roles válidos sin duplicados.
No se asume que el documento sea DNI. Datos desconocidos se rechazan.

Asignar roles requiere `roles.manage`. Sin él, un gestor de usuarios solo puede
crear participantes sin privilegios administrativos y tiene restricciones para
editar cuentas privilegiadas. El coordinador estándar tiene `people.manage`,
pero no acceso automático al POST de usuarios; no prometerle esa alta en el
frontend. `/api/participants` como CRUD especializado está diseñado en el
contrato general, pero **no implementado** y no se promete en este incremento.

## 5. Trabajadores por sede y área: propuesta AD-42

Propuesta de primer incremento: vincular una cuenta existente a una sede y área
actuales. `worker.id` será el `users.id`, sin una identidad duplicada. Los campos
`site_id`, `area_id`, los catálogos y el permiso nuevo `workers.manage` aún no
existen. Requieren migración, validadores y acuerdo de alcance con el equipo.

Se propone conceder `workers.manage` a administrador y RR. HH. mediante una
migración explícita, conservando otros permisos. Tener el rol RR. HH. hoy no
otorga este permiso inexistente. No reutilizar `history.view` para modificar
trabajadores. El alcance por sede de los gestores y el historial de traslados
siguen pendientes de definición; no declarar HU-22 completa con esta propuesta.

| Método y ruta propuestos | Entrada | Salida |
| --- | --- | --- |
| GET `/api/sites` | Sin cuerpo | 200, catálogo paginado `{id,name,active}`. |
| POST `/api/sites` | `{ "name": "Sede ficticia", "active": true }` | 201, `{data:{id,name,active}}`. |
| PUT `/api/sites/:id` | Mismos campos que POST | 200, mismo objeto. |
| GET `/api/areas?site_id=1` | Sin cuerpo | 200, catálogo paginado `{id,site_id,name,active}`. |
| POST `/api/areas` | `{ "site_id": 1, "name": "Área ficticia", "active": true }` | 201, `{data:{id,site_id,name,active}}`. |
| PUT `/api/areas/:id` | Mismos campos que POST | 200, mismo objeto. |
| GET `/api/workers?site_id=1&area_id=2&search=&page=1&pageSize=20` | Sin cuerpo | 200, trabajadores paginados. |
| GET `/api/workers/:id` | Sin cuerpo | 200, ficha de trabajador. |
| POST `/api/workers` | `{ "user_id": 4, "site_id": 1, "area_id": 2 }` | 201, ficha vinculada. |
| PUT `/api/workers/:id` | `{ "site_id": 1, "area_id": 3 }` | 200, ficha actualizada. |

Todos requerirán `workers.manage`, sesión y CSRF en las mutaciones. Ejemplo
completo de ficha simulada, también usada como elemento del listado:

```json
{
  "data": {
    "id": 4, "first_name": "Persona", "last_name": "Ficticia", "active": true,
    "site_id": 1, "site_name": "Sede ficticia",
    "area_id": 2, "area_name": "Área ficticia"
  }
}
```

Reglas propuestas: IDs enteros positivos, nombres 1–120 caracteres; nombres
de sede únicos y nombres de área únicos por sede sin distinguir mayúsculas;
cuenta y catálogos activos; área perteneciente a la sede; una vinculación actual
por cuenta. Referencias inexistentes: 404; combinación inválida: 422;
vinculación duplicada o desactivación de catálogo con referencias activas: 409.
PUT de trabajador no modifica identidad, roles ni contraseña. En este
incremento la desactivación de la cuenta seguiría mediante PUT `/api/users/:id`
por un gestor autorizado. El traslado histórico requiere un diseño adicional.

## 6. Capacitaciones asignadas: base disponible AD-7

GET `/api/trainings?page=1&pageSize=20` y GET `/api/trainings/:id` existen.
La asignación del instructor es `trainings.instructor_id`, coordinada con Adel;
no hace falta inventar una API `/assignments` para consultar HU-07.

Con `teaching.manage` y sin permisos globales, la lista y el detalle solo
incluyen capacitaciones asignadas a `req.user.id`. Si además tiene
`trainings.manage` o `trainings.view_all`, el alcance actual es global.
No enviar un `instructor_id` del cliente como sustituto de la identidad de sesión.
Detalle ajeno: 404. Sin asignaciones: 200 con lista vacía.

Ejemplo de respuesta de listado, con datos ficticios:

```json
{
  "data": [{
    "id": 10, "code": "FICT-010", "title": "Capacitación ficticia",
    "description": "Ejemplo académico",
    "start_date": "2027-01-20", "end_date": "2027-01-20",
    "start_time": "09:00", "end_time": "11:00",
    "modality": "presencial", "location": "Sala ficticia",
    "capacity": 20, "status": "programada", "instructor_id": 3,
    "responsible_id": 1, "instructor_name": "Instructor Ficticio",
    "enrolled_count": 0, "available_seats": 20,
    "created_at": "2026-12-14T15:00:00.000Z",
    "updated_at": "2026-12-14T15:00:00.000Z"
  }],
  "meta": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 }
}
```

El detalle devuelve `{data:objeto}` con `sessions:[]` y `enrollments:[]`.
Actualmente esos arrays son reservados y `enrolled_count` es siempre cero;
no acreditan sesiones, inscripciones ni control real de cupos.

## 7. Inscripciones y capacitaciones inscritas: propuesta AD-6 / AD-11

| Método y ruta propuestos | Permisos y alcance | Respuesta |
| --- | --- | --- |
| POST `/api/trainings/:id/enrollments` | `people.manage`; capacitación gestionable | 201, inscripción creada. |
| GET `/api/trainings/:id/enrollments?page=1&pageSize=20` | `people.manage` o `trainings.manage`; instructor con `teaching.manage` solo si está asignado | 200, inscripciones paginadas. |
| PATCH `/api/enrollments/:id` | `people.manage`; capacitación gestionable | 200, inscripción actualizada. |
| GET `/api/enrollments?page=1&pageSize=20` | `learning.view`; exclusivamente `participant_id=req.user.id` | 200, inscripciones propias paginadas con resumen de capacitación. |

GET `/api/enrollments` es una ampliación propuesta al contrato general para
mostrar claramente el estado de inscripción en HU-11. En paralelo se debe
extender el filtro de GET `/api/trainings` y su detalle para permitir al
participante consultar únicamente capacitaciones con inscripción propia activa.
Hoy ese filtro siempre devuelve vacío para participantes sin otros permisos.

POST recibe `{ "participant_id": 4 }`. El ID de capacitación está en la ruta.
Ejemplo de respuesta 201; es también el objeto base del listado de inscritos:

```json
{
  "data": {
    "id": 21, "training_id": 10, "participant_id": 4,
    "status": "inscrito", "participant_name": "Persona Ficticia",
    "participant_email": "persona@demo.test",
    "created_at": "2026-12-14T15:00:00.000Z",
    "updated_at": "2026-12-14T15:00:00.000Z"
  }
}
```

PATCH recibe `{ "status": "cancelado" }`, devuelve el mismo objeto actualizado
y libera cupo. Se propone también aceptar `inscrito` para reactivar la misma
inscripción cancelada, revalidando cupo y estado. Repetir el estado vigente
devuelve 200 sin duplicar ni cambiar fechas. Esta política requiere acuerdo.

Ejemplo de consulta propia (los cancelados también se mostrarían, identificados):

```json
{
  "data": [{
    "id": 21, "training_id": 10, "participant_id": 4, "status": "inscrito",
    "created_at": "2026-12-14T15:00:00.000Z",
    "updated_at": "2026-12-14T15:00:00.000Z",
    "training": {
      "id": 10, "code": "FICT-010", "title": "Capacitación ficticia",
      "start_date": "2027-01-20", "end_date": "2027-01-20",
      "start_time": "09:00", "end_time": "11:00",
      "modality": "presencial", "location": "Sala ficticia",
      "status": "programada", "instructor_name": "Instructor Ficticio"
    }
  }],
  "meta": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 }
}
```

Reglas propuestas: participante existente, activo y con rol participante;
inscripción única por `(training_id, participant_id)`, incluidas canceladas;
POST repetido: 409, reactivación mediante PATCH; cupo agotado: 409; capacitación
finalizada/cancelada: 409; persona con rol/estado inválido: 422. Se propone
permitir altas y reactivaciones solo en planificada/programada; confirmar con
Adel y Brenda antes de fijar esa regla. Cancelar se permitiría mientras no esté
finalizada/cancelada. Las operaciones que cambian cupo deben ser transaccionales.
GET propio no aceptará `participant_id` para consultar terceros; filtro
desconocido: 422. Consultas vacías devuelven 200 con `data:[]`.

## 8. Asistencia: propuesta AD-8

Depende de `training_sessions` de Adel. Mantener el diseño de
`docs/IMPLEMENTATION_CONTRACT.md`, sin crear otra entidad de sesión.
GET `/api/trainings/:id` deberá devolver sesiones reales para seleccionarlas.

| Método y ruta propuestos | Uso | Respuesta |
| --- | --- | --- |
| GET `/api/sessions/:id/attendance` | Consultar marcas de la sesión | 200, `{data:[...]}` sin paginación en este primer contrato. |
| PUT `/api/sessions/:id/attendance` | Crear/corregir marcas de un lote | 200, `{data:[...]}` con las marcas enviadas, en el orden del lote. |

Ambos requerirán `trainings.manage` o `teaching.manage` con instructor asignado.
El participante no tiene acceso al listado de asistencia de otras personas.
PUT requiere CSRF y recibe:

```json
{
  "records": [
    { "enrollment_id": 21, "status": "presente" },
    { "enrollment_id": 22, "status": "ausente" }
  ]
}
```

Respuesta ficticia para PUT y misma forma de listado para GET:

```json
{
  "data": [
    { "id": 31, "session_id": 7, "enrollment_id": 21, "status": "presente", "recorded_by": 3, "updated_at": "2026-12-14T15:00:00.000Z" },
    { "id": 32, "session_id": 7, "enrollment_id": 22, "status": "ausente", "recorded_by": 3, "updated_at": "2026-12-14T15:00:00.000Z" }
  ]
}
```

Reglas: `presente`, `ausente` o `tardanza`; IDs positivos; lote no vacío,
sin `enrollment_id` repetido; inscripciones activas y de la misma capacitación
que la sesión. Estado/desconocido o lote inválido: 422. Sesión ajena al
instructor: 404; falta permiso: 403. Finalizada/cancelada: 409.
Un lote inválido no guarda ninguna marca. Repetir una pareja
`(session_id,enrollment_id)` actualiza la existente, conservando su ID.
Omitir una inscripción del lote no borra su asistencia. `recorded_by` viene
de la sesión autenticada, nunca del cuerpo enviado por el navegador.

El lote y las respuestas deberán respetar el límite JSON existente de 64 KiB;
Brenda puede enviar varios lotes pequeños. La atomicidad propuesta se aplica
a cada petición, no a varios lotes independientes.

## 9. Errores para simular en el frontend

Mantener los códigos y envoltorios existentes. Los mensajes siguientes para
operaciones nuevas son propuestas, no respuestas ya observadas:

| Código | Caso |
| --- | --- |
| 400 | JSON malformado. |
| 401 | Sin sesión válida. |
| 403 | Sin permiso o CSRF inválido. |
| 404 | Ruta/registro inexistente o recurso fuera del alcance. |
| 409 | Inscripción duplicada, cupo agotado, operación sobre capacitación cerrada. |
| 413 | JSON mayor de 64 KiB. |
| 415 | Mutación sin `application/json`. |
| 422 | Campos inválidos, sede/área incoherentes, asistencia con estado o pertenencia inválidos. |
| 429 | Límite de intentos de login. |
| 500 | Fallo interno, mensaje genérico sin datos privados. |
| 503 | Base de datos ocupada; reintentar después. |

```json
{ "error": { "message": "La persona ya está inscrita en esta capacitación." } }
```

```json
{
  "error": {
    "message": "Revise los campos indicados.",
    "fields": { "records.0.status": "Seleccione presente, ausente o tardanza." }
  }
}
```

Brenda puede simular éxito, vacío, carga, error de validación, conflicto,
sesión expirada y falta de permisos con estos formatos. Estos mocks no prueban
que el backend cumpla el contrato; sirven para construir las interfaces.

## 10. Plan concreto de pruebas unitarias

Separar validadores, políticas y servicios de rutas y repositorios. Inyectar
repositorios, transacción, reloj y auditoría como ya hace `createUserService`.
Usar objetos simulados y verificar resultados y efectos; no iniciar Express
ni SQLite para las nuevas unitarias.

| Historia | Casos unitarios mínimos propuestos |
| --- | --- |
| AD-42 | Sede y área válidas; área de otra sede; cuenta inactiva; sin permiso; error no llama a guardar. |
| AD-6 | Inscripción válida; duplicada; cupo cero; persona inválida; capacitación cerrada; error no inserta. |
| AD-7 | Alcance del instructor usa su identidad; recurso ajeno denegado; lista vacía. |
| AD-11 | Consulta propia usa identidad de sesión; intento de cambiar participante rechazado; lista vacía. |
| AD-8 | Estados válidos; estado desconocido; inscripción ajena/cancelada; instructor ajeno; lote con duplicados; corrección conserva ID; lote inválido no llama a guardar. |

Ejemplos de aserciones a implementar: `assert.rejects(..., {status:409})`
para duplicados; `assert.equal(insertCalls, 0)` tras un rechazo;
`assert.deepEqual(savedRecords, expectedRecords)` para un lote válido.
No son pruebas existentes ni resultados ejecutados.

Importante: una unitaria puede verificar que se solicita una transacción y
que el servicio evita escribir ante errores previstos. **No demuestra** el
rollback real, las restricciones SQL ni la seguridad del último cupo bajo
concurrencia. Esas verificaciones son de integración y quedan fuera de la
evidencia unitaria, pendientes para la aceptación integral de las historias.

`tests/franshesco-auth.test.js` contiene ejemplos de colaboradores simulados.
`tests/franshesco-users.test.js` mezcla unitarias con pruebas de API y SQLite:
no presentar todo ese archivo como unitario. El comando actual `npm.cmd test`
ejecuta todos los `tests/*.test.js`, incluidos los de integración.

Propuesta futura: colocar las nuevas unitarias en `tests/unit/*.test.js` y
añadir a `package.json` un script `test:unit` que ejecute
`node --test tests/unit/*.test.js`. **Ese script y esa carpeta aún no existen.**
Conservar las pruebas anteriores; ejecutar `npm.cmd run test:unit` únicamente
después de crear el script y los casos reales.

CI ya tiene checkout, Node 24, `npm ci` y `npm run check`, tanto en push como
en PR. `check` ejecuta actualmente la suite mixta y la compilación. Una vez
creada la suite unitaria se puede añadir un job específico de unitarias y
compilación, conservando el job previo para regresión. Si el equipo decide
ejecutar solo unitarias en esta entrega, documentar el cambio de alcance al
modificar el workflow. No hace falta introducir pruebas de sistema para ello.

## 11. Orden recomendado y coordinación pendiente

1. Compartir el diagnóstico y este contrato como propuesta. Confirmar con Brenda
   campos, estados y el alcance del formulario de participantes.
2. Actualizar tu rama con la integración, conservando cambios locales.
3. Coordinar con Adel IDs y forma de sesiones, transacciones de cupos y permiso
   de inscripción; acordar responsables de archivos compartidos.
4. Implementar AD-6 y AD-11 con unitarias; luego AD-8 cuando exista el contrato
   de sesiones. Desarrollar AD-42 según sede/área e historial acordados.
5. Revisar AD-7 y añadir sus casos de alcance. Separar la ejecución unitaria
   en CI; guardar evidencias reales por tarea.
6. Subir commits propios a `dev/franshesco` y abrir PR hacia integración.
   La revisión humana y una ejecución verde de Actions siguen siendo necesarias
   según el acuerdo del Sprint; no están acreditadas por este documento.

Acuerdos pendientes: alta especializada de participantes por coordinador;
catálogos y alcance de RR. HH.; historial de traslados; estados que admiten
inscripción; reactivación de cancelados; correcciones de asistencia; contrato
definitivo de sesiones. Brenda puede avanzar con mocks marcados como propuesta.

## 12. Mensaje listo para enviar a Brenda

> Hola, Brenda. Revisé mi rama `dev/franshesco`: ya tiene autenticación,
> usuarios/roles, capacitaciones y notificaciones. La consulta de capacitaciones
> asignadas al instructor tiene una base implementada. Trabajadores por sede/área,
> inscripciones y asistencia están pendientes; todavía no puedo presentarlas
> como API operativas. Preparé un contrato propuesto con rutas, métodos, JSON,
> permisos y errores para que avances con datos simulados. HU-06 será inscribir
> a una persona existente; crear su cuenta es una operación distinta. La consulta
> de asignadas utiliza GET /api/trainings. Coordinaremos con Adel sesiones y
> cupos antes de cerrar los contratos. El documento está en
> docs/franshesco/SPRINT_2_GUIA_Y_CONTRATO.md de mi copia local; te lo comparto
> como adjunto hasta subirlo a la rama. Mi rama en GitHub es
> https://github.com/Adel01mcc/sistema-gestion-capacitaciones-unsaac/tree/dev/franshesco

## Fuentes y verificación

Diagnóstico basado en la distribución adjunta, `AGENTS.md`, `README.md`,
`docs/IMPLEMENTATION_CONTRACT.md`, `docs/REQUISITOS.md`, `docs/BACKLOG.md`,
`docs/CRITERIOS_ACEPTACION.md`, `docs/API.md`, rutas/servicios/repositorios y
migraciones de `server/`, `src/api.ts`, `package.json`, workflow y pruebas
de Franshesco. La distribución nueva orienta el Sprint 2 aunque el backlog
histórico sitúe estas historias en incrementos posteriores.

Comprobaciones: inspección de archivos, `git status`, `git branch -vv`,
`git rev-list --left-right --count`, `git log`, `git diff --name-only` y consulta
remota `git ls-remote`. La consulta remota funcionó tras autorizar acceso de red.
Solo se añadió este documento. No se ejecutaron pruebas ni compilación por
tratarse de un cambio documental; no se certifica el funcionamiento actual
de la aplicación ni una ejecución de Actions. No se leyó `.env`.