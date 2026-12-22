# Revisión técnica por IA del incremento Sprint 2

Fecha: 13/12/2026, America/Lima. Base: `99736e7`; rama de trabajo
`feature/adel-refactor-backend`. Revisión de lectura del código nuevo de
instructores, capacidad y sesiones, sus migraciones/pruebas y montaje en Express.
El agente revisor no escribió esos módulos. El catálogo comercial sí fue
implementado por este mismo agente: su comprobación no se presenta como una
revisión independiente. No equivale a revisión humana ni aprobación académica.

**Estado final de revisión:** R-01 y R-02 corregidos y revalidados el
13/12/2026. Sin hallazgos críticos ni hallazgos funcionales abiertos de esta
revisión. Las observaciones iniciales se conservan como registro del proceso.

## Hallazgos reproducidos

### R-01 — consulta insuficiente para editar instructores existentes (media, cerrado)

`server/routes/users.js` conserva correctamente GET `/instructors` como selector
mínimo para el coordinador: id, first_name, last_name, active y specialty. El
nuevo PUT `/instructors/:id` exige además correo y permite modificar documento
y departamento, pero no existía GET `/instructors/:id` para recuperar ese perfil.
El coordinador no tiene acceso a GET `/users/:id`. Por ello no puede completar
una edición de una persona existente a partir de la consulta autorizada.

Reproducción real con `fixture()` en memoria y sesión ficticia de coordinador:

```json
{"instructorListKeys":["id","first_name","last_name","active","specialty"],"instructorDetailHttp":404}
```

Recomendación: incorporar el detalle de instructor con permisos de gestión y
la misma protección de cuentas privilegiadas del servicio, conservando el
selector actual. Añadir comprobaciones de perfil propio gestionable, 404
inexistente/no instructor y 403 para cuentas con privilegios adicionales.

Corrección revisada: `server/routes/instructors.js` monta GET
`/instructors/:id`; `createInstructorService.get` comprueba actor y cuenta
gestionable, usando las mismas reglas de protección de privilegios. El selector
mínimo anterior permanece. La prueba nueva consulta el perfil completo, lo usa
en PUT y verifica persistencia, ausencia de hash, 401/403/404/422 y protección
de cuenta administrativa con rol instructor. Revalidación independiente:
detalle HTTP 200, campos editables disponibles, `password_hash` ausente.

### R-02 — resumen de inscripciones contradice los datos persistidos (media, cerrado)

`server/repositories/training-repository.js` ya calcula `enrolled_count` real
en listados/detalles, pero `readTrainingDashboard` conservaba `enrollments: 0`.
Tras persistir una inscripción ficticia mediante el contrato SQL compartido,
la capacitación informa 1 y el panel 0.

```json
{"trainingEnrolled":1,"dashboardEnrolled":0}
```

La reproducción se realizó en una base en memoria, mediante un INSERT de prueba
en `enrollments` y las funciones `getTraining`/`dashboard`, sin usar datos ni base
de trabajo. Recomendación: contar inscripciones activas dentro del mismo alcance
de capacitaciones autorizado; probar canceladas excluidas y alcance instructor.
Esto corrige una consulta existente y no añade un endpoint de inscripción.

Corrección revisada: `readTrainingDashboard` cuenta inscripciones activas con
JOIN a `trainings` y aplica el mismo `scope.where`/`scope.args` que las demás
consultas. Excluye canceladas y respeta instructor asignado, gestor global y
participante sin acceso aún implementado. La prueba nueva compara esos alcances
y vuelve a consultar después de cancelar una inscripción. Reproducción
independiente final en memoria: capacitación 1, panel 1.

## Revalidación ejecutada por el revisor

Comando del 13/12/2026:

```text
node --test --test-name-pattern 'consulta perfil editable completo|dashboard cuenta inscritos activos' tests/sprint2-instructors.test.js tests/sprint2-capacity.test.js
```

Salida real, código de proceso 0:

```text
✔ AD-53/HU-19: dashboard cuenta inscritos activos dentro del alcance del usuario (1619.4024ms)
✔ AD-51/HU-17: consulta perfil editable completo con autorización y protección de cuentas (1223.459ms)
ℹ tests 2
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2072.6713
```

Se repitió además la reproducción inicial mediante `node --input-type=module`
con `fixture()` en memoria, `GET /api/instructors/3`, INSERT de prueba en el
contrato `enrollments` y lectura de `getTraining`/`dashboard`. Código 0:

```json
{"instructorDetailHttp":200,"editableFieldsAvailable":true,"passwordHashExposed":false,"trainingEnrolled":1,"dashboardEnrolled":1}
```

Se revisó también la compatibilidad de consultas con esquemas anteriores:
`enrollmentCountExpression` devuelve cero únicamente cuando no existe la tabla
de inscripciones; los repositorios de sesiones devuelven lista vacía/ausencia de
conflicto únicamente cuando no existe su tabla. No capturan ni ocultan errores
SQL arbitrarios. La API normal abre la base mediante las migraciones completas.
No se detectaron problemas críticos nuevos en estas correcciones.

La evidencia central `final-check.txt` registra 133 pruebas aprobadas, 0 fallos
y compilación TypeScript/Vite exitosa. El intento anterior con una regresión se
conserva en `regresion-primer-intento.txt`; no se eliminaron ni cambiaron las
pruebas históricas para resolverlo. Leer esa evidencia no se presenta como una
ejecución global realizada por este revisor.

## Controles de lectura sin hallazgos críticos

- El nuevo router de instructor no duplica GET `/instructors`: amplía detalle,
  altas y ediciones. Identidad y roles se reutilizan; no existe una tabla Instructor.
  Revalida actor y cuenta objetivo tras el hash asíncrono y dentro de la
  transacción; no permite asignar roles adicionales ni editar cuentas elevadas.
- En la API, las escrituras requieren sesión, permisos y CSRF común. Las
  consultas de sesiones delegan el alcance en `getTraining`; no abren acceso a
  capacitaciones ajenas. Las respuestas no contienen hashes.
- Capacidad usa `BEGIN IMMEDIATE`, conteo de inscripciones activas, unicidad del
  par y triggers que cubren inserción, reactivación, movimiento y reducción.
  La prueba de dos conexiones compitiendo por un cupo es una comprobación real,
  no una simulación de conteo. La operación HTTP de inscripción sigue pendiente
  de Franshesco; no se identifica como implementada.
- Las sesiones conservan date/title y añaden horas opcionales heredables. SQL
  valida calendario/horas, claves foráneas, una sesión diaria y conservación de
  intervalos al editar la capacitación. No se generan sesiones históricas
  ficticias ni se modifica la máquina de estados anterior.
- Las migraciones son aditivas/versionadas, sin reconstrucción de tablas de
  usuarios/capacitaciones ni borrado de datos. Hay pruebas de migración desde
  003 y reapertura, y de rollback ante fallo de auditoría.
- Observer y el workflow de Franshesco permanecen intactos. Las nuevas pruebas
  siguen el patrón `tests/*.test.js` del comando común.

## Límites de la revisión

Revisión estática, reproducción aislada y dos pruebas dirigidas de los hallazgos
anteriores. No
se ejecutó la suite global durante esta revisión para no duplicar la ejecución
central. Sus resultados deben consultarse en las evidencias finales reales.
Las pruebas de cada módulo y las suites históricas se leyeron como apoyo; leer
una prueba no acredita ejecutarla. No se comprobó CI remota ni aceptación de
políticas provisionales con el cliente. No hubo modificaciones a módulos de
compañeros por parte de este revisor durante esta tarea.
