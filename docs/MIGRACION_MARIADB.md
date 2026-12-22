> Actualización del17/12/2026: este material se conserva como antecedente. El motor vigente es PostgreSQL preparado para Supabase; consultar docs/SUPABASE_POSTGRESQL.md y el README principal.

# Migración técnica de SQLite a MariaDB

Fecha: **14/12/2026, America/Lima**. Tarea técnica AD-76 y soporte de las HU implementadas. La instrucción vigente del usuario solicita usar MariaDB para todo el proyecto y autoriza cambiar la decisión anterior de SQLite. Las migraciones SQLite 001–006 permanecen como antecedentes; no son las migraciones ejecutables de MariaDB.

## Preparación y ejecución local

El proyecto mantiene Node **24.16 o posterior de la rama 24**, según `package.json`. La instancia comprobada usa **MariaDB 11.4.14 en `127.0.0.1:3307`** y un directorio propio `.local/mariadb-data`. Permanece separada de MySQL; no se reutilizan sus archivos, servicio o credenciales. El servidor se obtiene de la [distribución oficial de MariaDB](https://mariadb.org/download/); la versión y el paquete utilizados se verifican por separado del conector Node.

En Windows se necesitan los binarios `mariadbd.exe` y `mariadb-install-db.exe`. El script busca por defecto `.verification/mariadb-portable/mariadb-11.4.14-winx64/bin`; si se instalaron en otra ubicación, establecer `MARIADB_BIN_DIR` apuntando a esa carpeta `bin`. Los binarios, el datadir y las credenciales locales no se incorporan al repositorio. `npm ci` instala el conector `mariadb` **3.5.5**, no el servidor.

Solo para la primera instalación, con binarios disponibles y sin una instancia local ya preparada:

```powershell
npm.cmd ci
npm.cmd run db:local:init
```

`db:local:init` crea una instancia propia, usuarios separados y contraseñas aleatorias guardadas localmente. Si encuentra datadir o archivos de configuración existentes, aborta y los conserva; no reconstruye la base. La operación ya realizada no debe repetirse para arrancar de nuevo.

Para trabajar con la instancia preparada:

```powershell
npm.cmd run db:local:start
npm.cmd run db:local:status
npm.cmd run db:migrate
```

Después de migrar, elegir el flujo correspondiente. Para conservar datos anteriores, ejecutar la importación descrita abajo **antes de cualquier semilla**, con destino vacío. Para una demostración nueva con datos ficticios, configurar localmente `SEED_ADMIN_PASSWORD` y ejecutar:

```powershell
npm.cmd run db:seed
npm.cmd run local
```

La contraseña de demostración debe cumplir la validación existente de 12 a 128 caracteres; no hay valor predeterminado. La semilla repetida conserva las cuentas ya existentes, pero no debe emplearse para sustituir o simular una importación de datos reales. `local` compila React y arranca Express; `npm.cmd start` sirve una compilación ya existente. El backend abre MariaDB y aplica sus migraciones pendientes.

Tras detener el backend con `Ctrl+C`, la instancia de base de datos puede detenerse por separado con `npm.cmd run db:local:stop`. Ese comando usa exclusivamente la configuración de la instancia propia.

| Configuración | Uso real |
|---|---|
| `.env.example` | Modelo público sin secretos. Sus valores genéricos de puerto pueden adaptarse a otro servidor MariaDB. |
| `.env` | Configuración local anterior, conservada; no se sobrescribe con la migración. Si no existe, prepararla desde el ejemplo y completar los valores privados localmente. |
| `.env.mariadb.local` | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_DATABASE` de la instancia de aplicación. Lo genera `db:local:init`; queda ignorado. |
| `.env.test.local` | Cuenta y conexión `MARIADB_TEST_*` exclusivas para esquemas `paz_sur_test_*`. Las pruebas no toman `DB_DATABASE` de la aplicación. |
| `.local/mariadb-admin.json`, `.local/mariadb.ini` | Administración y configuración privadas de la instancia portable. No deben mostrarse en evidencias. |

Los scripts `start`, `dev:api`, `db:migrate`, `db:seed` y `db:import:sqlite` cargan `.env` y después `.env.mariadb.local`; las variables ya presentes en el entorno del proceso tienen prioridad. El helper de pruebas lee sus variables propias y `.env.test.local`. Los nombres de archivos se documentan para ejecutar el sistema, sin copiar sus contenidos privados. El backend rechaza un servidor que no se identifique como MariaDB aunque exista una instalación MySQL accesible.

## Esquema nuevo y conservación del modelo

`server/migrations/mariadb/001_schema.sql` incorpora las 16 tablas existentes: `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `sessions_auth`, `trainings`, `audit_log`, `training_events`, `notifications`, `enrollments`, `brands`, `campaigns`, `training_brands`, `training_campaigns` y `training_sessions`. Se conservan nombres, campos públicos, relaciones opcionales, estados e identificadores de negocio. `schema_migrations` pertenece al ejecutor de migraciones y no está duplicada en este archivo.

Las tablas usan **InnoDB**, claves foráneas sin borrados en cascada, índices y restricciones únicas equivalentes a los flujos existentes. Los IDs pasan a `BIGINT UNSIGNED AUTO_INCREMENT`, con referencias del mismo tipo; el conector debe conservar números seguros de JavaScript o rechazar valores fuera de ese dominio. Roles y permisos continúan cargándose desde las constantes/semilla del backend, sin valores divergentes introducidos en el esquema.

Las fechas y horas de negocio permanecen como `VARCHAR` ISO (`YYYY-MM-DD`, `HH:mm`); así el contrato JSON no depende de conversiones de zona horaria del conector. Las marcas de creación/actualización conservan cadenas ISO UTC producidas por el reloj del backend. Sus columnas admiten hasta 32 caracteres y no añaden reglas de calendario ajenas a los fixtures históricos de auditoría. `payload` sigue siendo texto JSON válido, comprobado mediante `JSON_VALID`.

Los límites `VARCHAR` de nombres, correo, documento, título y otros datos siguen los validadores actuales. Una importación debe comprobar sus longitudes antes de escribir: los valores históricos que excedan esos límites requieren resolución explícita; no deben truncarse ni descartarse silenciosamente.

## Comparaciones y unicidad

El mínimo técnico de este esquema es **MariaDB 11.4**. Se usa `utf8mb4_uca1400_nopad_as_ci` en correo y código de capacitación: distingue acentos, ignora mayúsculas y conserva espacios finales como caracteres. Se evita `general_ci`/`unicode_ci` porque sus equivalencias de acentos podrían convertir códigos distintos en duplicados. Las variantes UCA 14 y los indicadores `as`, `ci` y `nopad` están descritos por MariaDB. [Collations oficiales](https://mariadb.com/docs/server/reference/data-types/string-data-types/character-sets/supported-character-sets-and-collations).

La comparación anterior `NOCASE` de SQLite solo plegaba letras ASCII; UCA añade equivalencias de mayúsculas Unicode. No se afirma que ambas colaciones sean idénticas. Antes de importar datos debe buscarse cualquier colisión según la colación destino y resolverla con autorización, sin borrar registros. Los demás campos usan `utf8mb4_nopad_bin`: se conservan distinciones de caso, acentos y espacios finales. La clave normalizada de marca continúa produciéndose en la aplicación; el esquema no inventa otra normalización.

Los filtros de búsqueda deben expresar explícitamente su política de mayúsculas; la colación binaria de los datos no sustituye el comportamiento del buscador. El cambio no autoriza renombrar campos de la API.

## Calendario e invariantes entre filas

Los `CHECK` comprueban formato exacto, mes, día y año bisiesto mediante aritmética; no dependen de `ALLOW_INVALID_DATES` ni de que `STR_TO_DATE` corrija o acepte una fecha imposible. Se conservan capacidad 1–10000, estados/modalidades conocidos, intervalo coherente, horario diario y una sesión por capacitación/fecha. MariaDB permite restricciones `CHECK` y documenta que un administrador puede desactivarlas; la conexión de aplicación debe conservarlas activadas. [CHECK oficiales](https://mariadb.com/docs/server/reference/sql-statements/data-definition/constraint), [modos de fechas](https://mariadb.com/docs/server/reference/sql-structure/sql-language-structure/date-and-time-literals).

`002_integrity.sql` usa `SIGNAL SQLSTATE '45000'` y triggers para impedir inscripción activa en capacitación terminal o llena; reactivación/movimiento que exceda cupo; reducción por debajo de inscritos; sesiones fuera del intervalo o sobre capacitación terminal; y cambios del padre que excluyan sesiones ya registradas. Los triggers no crean endpoints de inscripción o asistencia ni cambian la responsabilidad de Franshesco.

Cada decisión de cupo o registro de sesión bloquea la capacitación padre con `SELECT ... FOR UPDATE`; los conteos usan lectura con bloqueo para consultar estado actual. El backend debe ejecutar el caso de uso en una transacción sobre la misma conexión. `READ COMMITTED` evita que otros lectores de negocio reutilicen una instantánea anterior mientras esperan al escritor. Los bloqueos se liberan al confirmar o revertir; un interbloqueo exige revertir/reintentar la operación completa, nunca ignorar la guarda. [FOR UPDATE](https://mariadb.com/docs/server/reference/sql-statements/data-manipulation/selecting-data/for-update), [aislamiento](https://mariadb.com/docs/server/reference/sql-statements/administrative-sql-statements/set-commands/set-transaction).

En MariaDB 11.4.14, un `COUNT ... FOR UPDATE` sobre `enrollments` desde su propio trigger produce el error 1442. Se sustituyó únicamente esa lectura por `LOCK IN SHARE MODE`, manteniendo `FOR UPDATE` sobre el padre. La lectura compartida conserva la consulta del estado actual sin intentar modificar la tabla disparadora. Un caso real inicia un snapshot `REPEATABLE READ` que sigue viendo cero, confirma una inscripción desde otra conexión y comprueba que el trigger rechaza la segunda con `training_full`; la base conserva una sola inscripción. También se aprobaron los dos casos CP-04, incluida la carrera entre conexiones independientes.

## DDL, reintentos y límites de reversión

Cada tabla usa `CREATE TABLE IF NOT EXISTS`; los triggers usan `CREATE OR REPLACE TRIGGER`. El ejecutor interpreta `DELIMITER $$`, serializa migradores y registra versión/checksum únicamente después de completar el archivo. Los reintentos pueden completar un conjunto interrumpido, pero `IF NOT EXISTS` no certifica que una tabla preexistente tenga el esquema esperado.

MariaDB confirma implícitamente determinadas operaciones DDL. No se promete rollback transaccional de una migración completa: una falla puede dejar tablas o triggers ya creados aunque la versión no quede registrada. La atomicidad de una sentencia DDL moderna no equivale a una transacción reversible de todo el archivo. [Confirmación implícita](https://mariadb.com/docs/server/reference/sql-statements/transactions/sql-statements-that-cause-an-implicit-commit), [CREATE TRIGGER](https://mariadb.com/docs/server/server-usage/triggers-events/triggers/create-trigger).

No se debe resolver una discrepancia borrando tablas, eliminando datos ni marcando manualmente un checksum distinto como aprobado. Es necesario inspeccionar el esquema, conservar respaldo y aplicar una corrección explícita. Las transacciones de negocio InnoDB sí deben comprobarse con fallos de auditoría y ausencia de escrituras parciales.

## Datos anteriores y verificación

Crear este esquema **no importa automáticamente** una base SQLite existente ni cambia sus archivos. La transferencia real requiere un respaldo consistente, exportación controlada, verificación de colisiones/longitudes/FK, importación conservando IDs y comparación de conteos/relaciones. La semilla no sustituye esa importación. No se inspeccionan credenciales ni se usan datos reales para probar el motor nuevo.

La herramienta real es `server/import-sqlite.js`. Después de crear el esquema MariaDB y **antes de poblarlo con datos de negocio**, sustituir el siguiente argumento por la ubicación de un respaldo consistente ya preparado:

```powershell
npm.cmd run db:import:sqlite -- --source "RUTA_DEL_RESPALDO.sqlite"
```

La fuente se abre mediante `node:sqlite` en modo de lectura y una transacción de lectura; SQLite se utiliza aquí únicamente para transferir datos anteriores. El runtime de la aplicación y sus repositorios usan MariaDB. Se verifican las tablas requeridas y referencias de origen. El destino debe contener solo el bootstrap original de roles/permisos, sin personas, capacitaciones u otros datos de negocio y sin personalizaciones que se pudieran sobrescribir. Una segunda importación sobre un destino poblado se rechaza.

La escritura destino es una sola transacción InnoDB y conserva IDs, relaciones, personalizaciones, sesiones y estados históricos. Las versiones de `schema_migrations` de SQLite no se transfieren: MariaDB conserva su propio historial con los archivos y checksums del esquema destino. Para padres cerrados se emplea un estado temporal editable dentro de esa misma transacción y se restaura el original antes del commit; no se desactivan los triggers. Si una fila resulta incompatible, se revierte el conjunto y se conserva el bootstrap anterior. Se registra auditoría de la importación confirmada y solo se imprimen cantidades por tabla; la herramienta CLI no imprime filas, credenciales ni el valor de la ruta privada configurada.

En este entorno no se encontró el archivo de la ruta predeterminada `data/paz-sur.sqlite`; eso no demuestra que no exista una fuente en otra ubicación. La configuración anterior debe comprobarse aparte sin publicar su valor. No se afirma que datos reales hayan sido transferidos. Los dos casos de `tests/mariadb-import.test.js` aprobaron con datos ficticios y confirmaron tanto la integridad de destino como el hash inalterado de la fuente; evidencia `docs/evidencias/mariadb/import-tests-final.txt`.

La línea base anterior continúa siendo evidencia de SQLite. Las pruebas de MariaDB deben ejecutarse contra un servidor real y un esquema aislado con datos ficticios. Deben comprobar al menos calendario/horas inválidos, FK, duplicados, atomicidad de negocio, reactivación/movimiento sin cupo, reducción inválida, carreras por el último cupo y carreras entre sesión y edición del intervalo padre. Una prueba omitida por ausencia de servidor no acredita esos criterios.

## Comprobaciones ejecutadas en el motor real

El esquema se aplicó mediante `createTestDatabase` contra **MariaDB 11.4.14**, en un esquema con prefijo exclusivo de pruebas: 16 tablas de aplicación más `schema_migrations`, y seis triggers. No se abrió una base SQLite de trabajo ni se imprimieron credenciales.

El 14/12/2026 se ejecutó:

```powershell
node --test --test-concurrency=1 tests/training-migration.test.js tests/persistence.test.js tests/sprint2-migrations.test.js
```

Resultado final de ese grupo: **11 aprobadas, cero fallos, cero omitidas, salida 0**. Evidencias: `docs/evidencias/mariadb/migraciones-persistencia-verificacion.txt` y `migraciones-persistencia-verificacion-estado.txt`. Se comprobaron reapertura, semilla idempotente, integridad referencial, InnoDB, conservación de personalizaciones y auditoría, fechas/horas inválidas en INSERT/UPDATE, años bisiestos y extremos 0000/9999, fallo DDL parcial sin versión registrada, reintento y rechazo de un checksum alterado. El ensayo adicional de snapshot está incluido en esos 11 casos.

El primer intento del grupo tuvo ocho aprobadas y dos fallos: la comparación de nombres de triggers dependía de la colación de `information_schema`. Se corrigió la ordenación de metadatos mediante `ORDER BY BINARY TRIGGER_NAME`, conservando la comparación exacta de los seis nombres. Ambas salidas se conservan. Los tests históricos de SQLite describen el motor anterior; sus snapshots no se presentan como verificaciones del nuevo.

También se ejecutó `node --test --test-name-pattern='CP-04' tests/sprint2-capacity.test.js`: **dos casos seleccionados aprobados, salida 0**, guardados en `capacidad-shared-lock.txt` y su estado. El ensayo aislado de snapshot figura en `capacidad-snapshot-repeatable-read.txt`. Estas ejecuciones focales no sustituyen la regresión global, el build o Playwright; sus resultados deben registrarse separadamente al concluir la integración.

Los comandos operativos y cifras globales se completan con la integración del backend. La verificación local no equivale a revisión humana, aceptación de reglas comerciales, ejecución remota de GitHub Actions ni transferencia efectiva de la base anterior.
