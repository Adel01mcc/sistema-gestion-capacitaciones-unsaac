# Diccionario de datos — ampliación backend Sprint 2

Fuente normativa de tipos y restricciones: `server/migrations/004_capacity.sql`, `005_commercial_catalogs.sql` y `006_training_sessions.sql`. Fecha: 13/12/2026. Todas las tablas nuevas son `STRICT`. Las decisiones comerciales son provisionales; no se presentan como validación del cliente.

## `enrollments` — contrato de capacidad con HU-06

| Campo | Tipo SQLite | Obligatorio | Regla / referencia |
|---|---|---|---|
| `id` | INTEGER | PK | Identificador estable. |
| `training_id` | INTEGER | Sí | FK `trainings.id`. |
| `participant_id` | INTEGER | Sí | FK `users.id`; el módulo de inscripción debe comprobar elegibilidad del participante. |
| `status` | TEXT | Sí | `inscrito` o `cancelado`; predeterminado `inscrito`. |
| `created_at` | TEXT | Sí | Marca temporal de creación. |
| `updated_at` | TEXT | Sí | Marca temporal de última modificación. |

`UNIQUE(training_id,participant_id)` evita duplicar la relación. Índice `(training_id,status)` facilita conteo. Triggers impiden ocupar cupo en capacitación terminal o llena al insertar, reactivar o mover una inscripción, y reducciones de `trainings.capacity` inferiores a los inscritos. No se implementa una API de inscripción, asistencia, evaluación ni certificado.

## `brands` — HU-20

| Campo | Tipo SQLite | Obligatorio | Regla / significado |
|---|---|---|---|
| `id` | INTEGER | PK | Identificador técnico usado en selección/relaciones. |
| `name` | TEXT | Sí | Nombre visible validado por servidor. |
| `normalized_name` | TEXT | Sí | Clave interna única; normalización NFC, espacios y minúsculas desde la aplicación. No se trata como RUC. |
| `active` | INTEGER | Sí | Booleano 0/1; API devuelve booleano. |
| `created_at` | TEXT | Sí | Creación. |
| `updated_at` | TEXT | Sí | Última modificación. |

Una marca inactiva conserva sus relaciones históricas. La normalización es una política provisional documentada; un escritor directo en SQL es responsable de aportar la clave correcta y el servicio es la entrada soportada.

## `campaigns` — HU-21

| Campo | Tipo SQLite | Obligatorio | Regla / significado |
|---|---|---|---|
| `id` | INTEGER | PK | Identificador técnico. |
| `name` | TEXT | Sí | Nombre validado. No se impone una unicidad no acordada. |
| `start_date` | TEXT | Sí | Fecha real `YYYY-MM-DD`. |
| `end_date` | TEXT | Sí | Fecha real, igual o posterior al inicio. |
| `created_at` | TEXT | Sí | Creación. |
| `updated_at` | TEXT | Sí | Última modificación. |

Los períodos de un día son válidos. La superposición entre campañas no se rechaza sin política aprobada; no se obliga a que la capacitación esté dentro del período comercial.

## Relaciones comerciales opcionales

| Tabla | Campo | Tipo / integridad |
|---|---|---|
| `training_brands` | `brand_id` | INTEGER FK `brands.id`. |
| `training_brands` | `training_id` | INTEGER FK `trainings.id`. |
| `training_campaigns` | `campaign_id` | INTEGER FK `campaigns.id`. |
| `training_campaigns` | `training_id` | INTEGER FK `trainings.id`. |

Cada tabla usa PK compuesta por sus dos IDs. La cardinalidad N:M evita un campo obligatorio en la capacitación. El uso de múltiples marcas/campañas es provisional y requiere validación. Asociar un par existente es idempotente; no se crea auditoría repetida por una operación sin efecto.

## `training_sessions` — HU-28

| Campo | Tipo SQLite | Obligatorio | Regla / significado |
|---|---|---|---|
| `id` | INTEGER | PK | Referencia estable para futura asistencia. |
| `training_id` | INTEGER | Sí | FK `trainings.id`. |
| `date` | TEXT | Sí | Fecha real `YYYY-MM-DD` dentro del intervalo de capacitación. |
| `title` | TEXT | Sí | Entre 1 y 160 caracteres después de validar espacios. |
| `start_time` | TEXT | Sí en DB | `HH:mm`; API puede heredar el valor de la capacitación. |
| `end_time` | TEXT | Sí en DB | `HH:mm`, posterior al inicio; dentro del horario de capacitación. |
| `created_at` | TEXT | Sí | Creación de la sesión. |

`UNIQUE(training_id,date)` conserva una sesión por día según contrato previo. Triggers rechazan inserción/edición fuera del intervalo o sobre capacitación terminal, y cambios del intervalo padre que excluyan sesiones. No se generan sesiones históricas automáticamente. La tabla de asistencia sigue pendiente: debe usar `session_id` FK e impedir relaciones entre capacitaciones distintas.

## Tablas existentes conservadas

`users`, `roles`, `user_roles`, `trainings`, `audit_log` y tablas de autenticación/notificación se reutilizan. No se añade tabla Instructor. `trainings` no recibe columnas obligatorias de marca/campaña ni se altera su estado: sus nuevos triggers protegen capacidad e intervalo de sesiones. La auditoría utiliza las mismas columnas y la misma transacción de negocio recibidas del equipo.
