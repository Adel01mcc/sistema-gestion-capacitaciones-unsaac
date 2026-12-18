# Arquitectura y datos reales del incremento — AD76

13/12/2026, America/Lima. Monolito modular por capas; sin nueva librería.
Diagramas editables actualizados en `docs/latex/sprint2_adel/diagramas/`:
arquitectura, entidad-relacion, componentes-backend, secuencia-asignar-instructor,
secuencia-validar-cupos y secuencia-registrar-sesion. El informe incluye figuras
vectoriales compilables con TikZ; los .mmd son las fuentes editables adicionales.

## Recorrido y decisiones de diseño

Express monta rutas bajo `/api`, aplica sesión y CSRF comunes. Las rutas validan
IDs y permisos y delegan en servicios. `instructor-service` recibe repositorios,
hash, reloj, auditoría y transacción como puertos: DIP real con pruebas aisladas.
Reutiliza la identidad y los componentes de usuarios anteriores; no se atribuye
su refactorización a este Sprint. `session-service` y `commercial-service`
coordinan validación, SQL a través de repositorios y auditoría transaccional.
`capacity-service` expone una regla pura y consultas para reutilización de HU06.
Estos módulos siguen SRP al separar HTTP, reglas y persistencia; no implementan
Strategy, Adapter o State con clases. Repository ya estaba presente.

Se conserva Observer/outbox003 de Franshesco. Crear/editar Training sigue usando
su puerto de eventos, y los nuevos conteos no cambian el contrato de publicación.
Las nuevas altas de catálogo/sesión tienen auditoría, sin inventar eventos ni
destinatarios. Cambiar esa política requiere coordinación explícita.

## Diccionario de tablas nuevas

Todas son SQLite STRICT, sin borrados en cascada. `INTEGER PRIMARY KEY` produce
IDs técnicos; fechas se expresan como TEXT ISO. Las API nunca devuelven hashes.

| Tabla / columna | Tipo y nulabilidad | Clave / significado |
|---|---|---|
| enrollments.id | INTEGER PK | Identificador futuro de inscripción |
| enrollments.training_id | INTEGER NOT NULL | FK trainings.id |
| enrollments.participant_id | INTEGER NOT NULL | FK users.id; rol y elegibilidad a cargo de HU06 |
| enrollments.status | TEXT NOT NULL default inscrito | CHECK inscrito/cancelado |
| enrollments.created_at, updated_at | TEXT NOT NULL | ISO provisto por futuro servicio HU06 |
| brands.id | INTEGER PK | Marca técnica, no razón social |
| brands.name | TEXT NOT NULL | Nombre visible1..160 |
| brands.normalized_name | TEXT NOT NULL UNIQUE | NFC, trim/colapso espacios y minúsculas; clave interna |
| brands.active | INTEGER NOT NULL default1 | CHECK0/1; API boolean |
| brands.created_at, updated_at | TEXT NOT NULL | ISO UTC del servicio |
| campaigns.id | INTEGER PK | Campaña técnica |
| campaigns.name | TEXT NOT NULL | Nombre1..160, sin unicidad asumida |
| campaigns.start_date, end_date | TEXT NOT NULL | Calendario válido YYYY-MM-DD; end>=start |
| campaigns.created_at, updated_at | TEXT NOT NULL | ISO UTC |
| training_brands.brand_id, training_id | INTEGER NOT NULL | PK compuesta; FK brands.id/trainings.id |
| training_campaigns.campaign_id, training_id | INTEGER NOT NULL | PK compuesta; FK campaigns.id/trainings.id |
| training_sessions.id | INTEGER PK | ID estable para session_id de futura asistencia |
| training_sessions.training_id | INTEGER NOT NULL | FK trainings.id |
| training_sessions.date | TEXT NOT NULL | Fecha real YYYY-MM-DD dentro de capacitación |
| training_sessions.title | TEXT NOT NULL | Título1..160 |
| training_sessions.start_time, end_time | TEXT NOT NULL | HH:mm, fin>inicio, dentro de horario diario |
| training_sessions.created_at | TEXT NOT NULL | ISO UTC |

Unicidades: enrollments(training_id,participant_id),
training_sessions(training_id,date), pares de ambas tablas puente.
Índices: idx_enrollments_capacity(training_id,status),
idx_training_brands_training(training_id), idx_training_campaigns_training(training_id).
La unicidad de sesiones ya indexa capacitación/fecha. No cambia el esquema de
users ni trainings: las columnas nuevas de respuesta son cálculos y sesiones
se consultan por relación, sin copiar datos personales.

## Invariantes y concurrencia

`transaction` usa BEGIN IMMEDIATE/COMMIT/ROLLBACK con función síncrona. Capacidad
y conteo se comprueban en la misma transacción antes de guardar; triggers004
impiden sobrecupo al insertar, reactivar o mover una inscripción activa y al
reducir capacity. Un cancelado no ocupa lugar. Unicidad impide duplicar la persona.
Dos workers con conexiones separadas prueban el último cupo sobre una base
temporal: una escritura se acepta y la otra se rechaza; los valores201/409 de
esa prueba son etiquetas del resultado del servicio, **no** HTTP de un endpoint
de inscripción. No se mide rendimiento ni se prueba producción multiinstancia.

La sesión y su auditoría son atómicas. Triggers006 validan pertenencia al
intervalo y protegen cambios directos; el servicio produce errores HTTP claros
y el trigger respalda la integridad. Cambiar el intervalo padre que excluiría
sesiones se rechaza, sin borrarlas o desplazarlas automáticamente. No se
implementa borrado, asistencia ni instructor por sesión.

## Migración y operación segura

004/005/006 son aditivas; el migrador existente ordena versiones y registra cada
una dentro de su transacción. Se probó actualización desde003 y preservación
exacta de usuarios, roles, permisos, capacitaciones y auditoría; reapertura sin
duplicar versiones y PRAGMA foreign_key_check vacío. No se crearon sesiones ni
inscripciones históricas ficticias. También se preservan fixtures que abren
explícitamente un esquema anterior para probar002/003: las lecturas de tablas
todavía inexistentes devuelven el vacío histórico, sin capturar errores SQL de
otra naturaleza. En arranque normal createDatabase aplica todas las versiones.

No se ejecutó db:migrate sobre la base de trabajo. Para integrar: detener
escritores; obtener respaldo consistente de SQLite (API backup de node:sqlite
o copia con todas las conexiones cerradas, teniendo en cuenta WAL); revisar
versiones y coordinar nombres con Franshesco; aplicar `npm.cmd run db:migrate`
solo sobre la base elegida; verificar datos y abrir la API. No reconstruir ni
borrar la base. Antes de revertir, exportar las nuevas relaciones y acordar
procedimiento; este incremento no incluye un down destructivo automático.

## Limitaciones abiertas

Reglas comerciales provisionales: nombre como identificador de marca,
relaciones N:M opcionales, campañas superpuestas y horario de sesión dentro
del padre. Cuenta instructor, especialidad opcional, un instructor/curso y una
sesión/fecha conservan el modelo anterior. Pendiente validar con negocio.
HU06 y HU08 quedan a Franshesco, interfaces a Daniela/Brenda; la documentación
es el contrato para coordinar, no una aprobación ni mensaje enviado al equipo.
