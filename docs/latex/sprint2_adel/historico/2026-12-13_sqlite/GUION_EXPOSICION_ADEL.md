# Guion de exposición — Adel Alejandro Merma Ccarhuarupay

Código: **231446**, confirmado por el estudiante en esta sesión. Fecha de preparación: 13/12/2026. Duraciones estimadas; no representan un ensayo cronometrado. Antes de exponer, revisar la tabla final del informe y abrir los archivos indicados. Explicar las verificaciones locales sin llamarlas aprobación remota de GitHub Actions.

## Versión de 10 a 12 minutos

### 0:00–0:55 — Mi responsabilidad y el punto de partida

**Mostrar:** `docs/evidencias/sprint2/adel/git-inicial.txt`, `docs/latex/sprint2_adel/diagramas/arquitectura.mmd` y `git log --oneline -5`.

“Buenos días, profesor. Soy Adel Alejandro Merma Ccarhuarupay. En esta continuación del Sprint 2 me corresponde la arquitectura y el backend de instructores, cupos, marcas, campañas, sesiones y estados. Mi trabajo parte de una aplicación existente del equipo; no volví a construirla desde cero.

La base integrada que revisé es `99736e7`. Ya había usuarios, roles, autenticación, capacitaciones, auditoría y notificaciones. La asignación de instructor y la máquina de estados también tenían código y pruebas. Por eso primero revisé qué funcionaba y ejecuté una línea base antes de modificar. Mi rama ya existía y estaba trece commits detrás de main, sin divergencias ni cambios locales. Se actualizó por fast-forward y conservé las ramas del equipo.”

### 0:55–1:50 — Cómo se comunican las capas

**Mostrar:** `server/app.js`, `server/routes/trainings.js`, `server/services/training-service.js`, `server/repositories/training-repository.js`.

“La arquitectura sigue siendo un monolito modular por capas. El frontend se comunica con `/api`. Express comprueba sesión, CSRF y permisos. La ruta recibe la solicitud y delega en el servicio. El servicio aplica las reglas y controla la transacción. El repositorio contiene las consultas SQL con parámetros.

Esta separación me permite revisar una regla de cupo sin mezclarla con el formulario. También evita confiar en que un botón esté oculto para decidir si alguien está autorizado. No agregué otra aplicación ni un motor de base distinto. SQLite con `node:sqlite` sigue siendo el almacenamiento del incremento local.”

### 1:50–3:00 — Asignación y gestión de instructores

**Mostrar:** `server/services/instructor-service.js`, `server/validation/instructor-validation.js`, `tests/sprint2-instructors.test.js`, `server/repositories/training-repository.js`.

“Para asignar un instructor conservé el PUT de capacitación y el campo `instructor_id`. El servidor comprueba que el usuario esté activo y tenga rol instructor. También impide modificar una capacitación finalizada o cancelada. CP-03 verifica que la asignación queda persistida y que luego puedo consultarla.

Para administrar instructores no creé otra tabla de personas. Un instructor continúa siendo un usuario con ese rol. Añadí alta y edición específicas con permisos acotados. Un coordinador puede gestionar ese perfil sin obtener permiso para convertirlo en administrador. El servicio comprueba también que la cuenta no tenga privilegios adicionales que deban gestionarse desde usuarios.

Aquí se ve DIP de forma concreta: el servicio recibe repositorios, hash, reloj, transacción y auditoría como colaboradores. Reutiliza los puertos de identidad recibidos del equipo. Editar conserva el mismo ID, por lo que no se pierden las capacitaciones que lo referencian.”

### 3:00–4:30 — Cupos y prevención de sobreinscripciones

**Mostrar:** `server/services/capacity-service.js`, `server/repositories/capacity-repository.js`, `server/migrations/004_capacity.sql`, `tests/sprint2-capacity.test.js`, diagrama `secuencia-validar-cupos.mmd`.

“Antes había un máximo válido, pero el conteo de inscritos era cero fijo. Ahora el repositorio cuenta solo las inscripciones activas y calcula disponibles como capacidad menos inscritos. Si intento reducir la capacidad por debajo de los inscritos, el servicio rechaza la operación.

La consistencia no depende solamente de esta función. La migración 004 incorpora el contrato `enrollments` y triggers que rechazan inserciones sin cupo, reactivaciones o movimientos que excedan el máximo y reducciones inválidas. El caso de uso debe ejecutarse con `BEGIN IMMEDIATE`, leer y escribir dentro de la misma transacción. SQLite serializa a los escritores y evita que dos operaciones consuman el mismo último lugar.

Mi módulo establece esa regla, pero no implementa el endpoint de inscripción que corresponde a Franshesco. CP-04 prueba el rechazo en la base aislada y el contrato compartido. No presento esa prueba como una pantalla de inscripción terminada.”

### 4:30–5:40 — Marcas y campañas

**Mostrar:** `server/migrations/005_commercial_catalogs.sql`, `server/validation/commercial-validation.js`, `server/services/commercial-service.js`, `tests/commercial.test.js`.

“Las marcas y campañas no tenían una implementación ejecutable en la base que recibí. Añadí catálogos mínimos y relaciones opcionales con las capacitaciones. Para marcas se valida el nombre y una clave normalizada evita duplicados por mayúsculas o espacios equivalentes. Es una propuesta provisional porque no se había acordado un RUC u otro identificador empresarial.

Desactivar una marca no borra sus asociaciones históricas. Las campañas tienen nombre y período válido. Una campaña puede durar un día, y una capacitación puede existir sin campaña. Utilicé tablas intermedias para conservar una relación flexible. La posibilidad de múltiples campañas y la política de superposición siguen pendientes de validación del negocio. Está documentado antes de introducir la migración, no se presenta como una reunión ya realizada.”

### 5:40–6:50 — Sesiones y asistencia futura

**Mostrar:** `server/services/session-service.js`, `server/validation/session-validation.js`, `server/migrations/006_training_sessions.sql`, `tests/sprint2-sessions.test.js`.

“Antes la capacitación tenía un intervalo general, pero su lista de sesiones siempre estaba vacía. Ahora cada sesión tiene un ID persistido, capacitación, fecha, título y horario. El día debe existir, estar dentro del intervalo y el fin debe ser posterior al inicio. Si el cliente manda la forma anterior, con fecha y título, se toma el horario de la capacitación.

Conservé la unicidad de una sesión por día y capacitación que ya describía el contrato. No generé sesiones ficticias para capacitaciones históricas. También se impide editar el intervalo de la capacitación si eso deja sesiones fuera de rango.

Franshesco podrá referenciar el ID real desde asistencia. Su módulo deberá comprobar que la inscripción y la sesión pertenecen a la misma capacitación. La asistencia y un instructor independiente por sesión siguen fuera de esta entrega.”

### 6:50–7:35 — Estados, principios y patrones

**Mostrar:** `server/constants.js`, `tests/trainings.test.js` y `tests/sprint2-states.test.js`.

“Para estados conservé el mapa de transiciones y la matriz de veinticinco pares existentes. El filtro consulta el estado persistido. No incorporé una clase por estado porque las reglas actuales siguen siendo pequeñas y comprensibles.

SRP se ve en la separación de validadores, servicios y SQL. Repository se usa para encapsular las consultas. Observer y la bandeja de notificaciones ya habían sido implementados por Franshesco; los conservé y ejecuté su regresión, sin atribuirme su desarrollo.”

### 7:35–8:30 — Transacciones y rollback

**Mostrar:** `server/db.js`, función `transaction`, y pruebas de rollback en `tests/commercial.test.js` y `tests/sprint2-sessions.test.js`.

“Una operación puede necesitar varias escrituras. Por ejemplo, registrar una sesión también deja auditoría. Si la auditoría falla, no debe quedar la sesión guardada a medias. `transaction` abre `BEGIN IMMEDIATE`, confirma si termina bien y revierte ante una excepción.

En las pruebas uso un fallo controlado dentro de una base ficticia. Compruebo tanto el error como la ausencia de filas parciales. Esto demuestra rollback con un efecto observable; no solo que existe la palabra ROLLBACK en el código.”

### 8:30–9:35 — Pruebas, aserciones y TDD real

**Mostrar:** `tests/sprint2-capacity.test.js`, `tests/sprint2-session-rules.test.js` y `docs/evidencias/sprint2/adel/`.

“Distingo pruebas unitarias de integración. Una regla pura puede probarse con entradas y salidas sin servidor. Cuando la prueba atraviesa API, servicio, repositorio y SQLite, la considero integración aunque use el mismo runner.

Una aserción expresa la expectativa. Por ejemplo, puedo comparar el cupo disponible con cero, exigir un 409 o comprobar que el conteo de filas no cambió después del rechazo. No basta con imprimir que una operación falló.

En las rutas nuevas se registró RED real: se esperaba 201 y se recibió 404 antes de implementarlas. Después se guardaron las ejecuciones GREEN. No eliminé una funcionalidad para simular el fallo y no atribuyo un paso de refactorización adicional si no existe evidencia separada.”

### 9:35–10:35 — Regresión, CI y contratos del equipo

**Mostrar:** `.github/workflows/ci.yml`, `docs/CONTRATOS_API_ADEL_SPRINT2.md`, `docs/latex/sprint2_adel/resultados.tex`.

“La línea base aprobó 96 pruebas backend y el resultado final fue 133 aprobadas, cero fallos: se añadieron 37 pruebas. Playwright aprobó 14 casos antes y 14 después, y TypeScript con Vite compiló correctamente. Las salidas reales acompañan esta tabla. Hubo una ejecución intermedia de 131 casos con 130 aprobados y un fallo: una prueba histórica abría un esquema anterior, sin las tablas nuevas. Corregí la lectura compatible de tablas ausentes sin cambiar esa prueba de Franshesco. El control completo aprobó después de la corrección.

El workflow actual instala con `npm ci` y ejecuta `npm run check`. Las pruebas nuevas entran por el patrón de archivos existente. Playwright todavía no está incluido en ese workflow; dejé la limitación para coordinar con Franshesco y conservé su configuración.

Daniela recibe endpoints, campos, ejemplos, validaciones y errores. Franshesco recibe el contrato de capacidad y los identificadores de sesión. No afirmo que sus interfaces ya estén conectadas ni que GitHub Actions haya aprobado un cambio que solo probé localmente.”

### 10:35–11:30 — Resultado y demostración breve

**Mostrar:** terminal, `docs/latex/sprint2_adel/resultados.tex` y registros finales.

“El resultado es una ampliación del backend compatible con la base recibida. Las pruebas y los límites están documentados. Continúan pendientes la validación de supuestos, la integración con los módulos responsables y la revisión humana. Preparé una propuesta de commits y de PR hacia main, pero no hice commit, push ni merge.

Para demostrar una regla ejecutaré una prueba concreta. Aquí el caso de capacidad completa comprueba que el intento se rechaza y que la base conserva el estado anterior. Luego puedo abrir la implementación y seguir el recorrido de la regla hasta el trigger. Los datos utilizados son ficticios y la base está aislada.”

## Demostración práctica reproducible

Desde la raíz del repositorio y con las dependencias ya instaladas:

```powershell
git branch --show-current
git diff --stat
node --test --test-name-pattern="CP-03" tests/sprint2-instructors.test.js
node --test --test-name-pattern="CP-04" tests/sprint2-capacity.test.js
node --test tests/sprint2-sessions.test.js
npm.cmd run check
npm.cmd run test:ui
```

El comando por nombre debe seleccionar el caso correspondiente; verificar la salida y no confundir casos omitidos con aprobados. Para una exposición corta, ejecutar solo los dos casos CP y mostrar los registros completos del resto. Si falla una herramienta, explicar el fallo observado; no sustituirlo por resultados inventados.

No ejecutar `db:seed`, no abrir `.env` y no mostrar una base real durante la exposición. Las fixtures existentes crean datos ficticios. Para una demostración manual de la aplicación, usar únicamente un entorno de demostración ya preparado y autorizado.

## Versión breve de cinco minutos

### 0:00–0:45 — Punto de partida

**Mostrar:** diagnóstico y arquitectura.

“Soy Adel Merma y me corresponde arquitectura y backend de siete historias. Partí de `99736e7`, una versión integrada que ya tenía usuarios, autenticación, capacitaciones, estados, auditoría y notificaciones. Revisé el código y ejecuté las pruebas antes de editar. Reutilicé mi rama y la actualicé por fast-forward, sin descartar trabajo.”

### 0:45–1:40 — Instructores y capas

**Mostrar:** `instructor-service.js` y `training-repository.js`.

“Conservé la asignación por `instructor_id`, que exige usuario activo con rol instructor. Completé el alta y la edición de ese perfil usando el modelo de usuario existente. Los permisos del coordinador quedan acotados y no permiten dar privilegios administrativos.

El recorrido es ruta, servicio, repositorio y SQLite. La ruta controla HTTP; el servicio aplica negocio; el repositorio ejecuta SQL parametrizado. El servicio de instructores recibe sus colaboradores por inyección, reutilizando la composición de identidad.”

### 1:40–2:35 — Cupos y transacciones

**Mostrar:** `capacity-service.js`, `004_capacity.sql`, CP-04.

“Antes el conteo de inscritos era fijo en cero. Ahora se cuentan inscripciones activas y se calcula el disponible. Se rechaza reducir el máximo por debajo de los inscritos. Triggers protegen inserciones, reactivaciones y movimientos sin cupo.

La operación de inscripción debe leer y escribir en `BEGIN IMMEDIATE`. Entregué esa regla y su contrato a Franshesco; no implementé su endpoint. CP-04 prueba el rechazo en una base aislada. Si una escritura posterior falla, `transaction` revierte la operación completa.”

### 2:35–3:30 — Catálogos y sesiones

**Mostrar:** ER y migraciones 005/006.

“Añadí marcas y campañas con relaciones opcionales. Los datos mínimos y la normalización se documentan como decisiones provisionales. Desactivar una marca conserva historia; una capacitación puede no tener campaña.

Las sesiones ahora tienen ID persistido, fecha, título y horario. Se valida que pertenezcan al intervalo de la capacitación. El formato anterior sin horas sigue funcionando porque hereda su horario. No se inventan sesiones históricas. El ID queda disponible para la integración de asistencia por Franshesco.”

### 3:30–4:20 — Pruebas y responsabilidad del equipo

**Mostrar:** tabla comparativa y pruebas.

“Conservé la máquina de estados y las pruebas previas, incluida la matriz de veinticinco pares. Añadí pruebas de negocio e integración. Las aserciones comprueban respuestas y efectos persistidos, también que un rechazo no deje cambios parciales.

Hay RED real en rutas nuevas y GREEN después de implementarlas. No llamo TDD a un desarrollo que solo tenga pruebas verdes. Tampoco atribuyo como mío el Observer de Franshesco ni el frontend de mis compañeras.”

### 4:20–5:00 — Resultado y próximos pasos

**Mostrar:** contratos, workflow y comando CP-04.

“Pasé de 96 a 133 pruebas backend aprobadas, con cero fallos al final; Playwright aprobó 14 antes y 14 después, y el build terminó correctamente. Corregí una regresión intermedia de 130 aprobadas y un fallo entre 131 casos, causada por lecturas en un esquema histórico sin las tablas nuevas. Las evidencias registran ambos estados.

El workflow ejecuta `npm run check`; Playwright sigue pendiente de incorporar por su responsable. Las ejecuciones de esta sesión fueron locales.

Dejé contratos para Daniela y Franshesco, propuesta de commits y PR. La revisión humana, los acuerdos de negocio y la integración permanecen pendientes. Termino mostrando CP-04 y el trigger que protege la capacidad, usando datos ficticios.”
