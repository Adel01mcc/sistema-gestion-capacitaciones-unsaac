# Sistema de Gestión de Capacitaciones · Paz Sur

## Ampliaci?n del Sprint 2 ? 19/12/2026

Se completan pantallas de instructores, participantes, marcas y campa?as, y el flujo de inscripciones, sesiones y asistencia. La decisi?n vigente es PostgreSQL preparado para Supabase. Consulta [entrega y pendientes reales](docs/CIERRE_SPRINT_2.md) y [API de participaci?n](docs/API_PARTICIPACION.md). La cuenta/proyecto cloud, revisi?n humana e integraci?n se acreditan por separado.

Proyecto académico de Ingeniería de Software I, UNSAAC. **Motor vigente: PostgreSQL, preparado para Supabase**, según la decisión del equipo del 17/12/2026. React/TypeScript/Vite consume Express mediante `/api`; las credenciales de PostgreSQL pertenecen exclusivamente al servidor.

La aplicación conserva login con cookie HttpOnly, CSRF, usuarios/roles, capacitaciones, instructores, cupos, marcas, campañas, sesiones y avisos. Inscripción y asistencia mantienen sus contratos de integración pendientes; no se consideran completas las 28 historias. Revisión humana e integración por PR se registran por separado.

## Configuración con Supabase

Requiere Node 24.16 o posterior de la rama24, npm y un proyecto PostgreSQL que el equipo creará en Supabase. El correo Google del equipo permite administrar ese proveedor; la cuenta administradora de Paz Sur se crea posteriormente dentro de esta aplicación. No se crean cuentas externas desde este repositorio.

```powershell
npm.cmd ci
# Solo si todavía no existe; conservar cualquier .env actual.
Copy-Item .env.example .env
```

Crear `.env.supabase.local` con la conexión real copiada desde **Connect** del proyecto. Elegir conexión directa o Session pooler. Configurar `DATABASE_URL`, `DB_SCHEMA=paz_sur`, `DB_SSL=verify-full` y `DB_SSL_ROOT_CERT` si la CA del proyecto es necesaria. Ese archivo está ignorado por Git. No colocar conexión ni claves privadas en variables `VITE_*`.

Configurar también `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`; documento y área son opcionales, conforme al frontend. El equipo proporcionará los datos reales. No hay contraseña ni correo corporativo inventados.

```powershell
npm.cmd run db:migrate
npm.cmd run db:admin
npm.cmd run local
```

Abrir **http://127.0.0.1:3001** e iniciar sesión con el administrador configurado. `db:admin` solo permite la primera cuenta administradora; las posteriores se gestionan desde **Usuarios** y **Roles y permisos**. No sobrescribe cuentas existentes. El alta inicial conserva hash scrypt, auditoría y validación del sistema.

Para desarrollo separado: `npm.cmd run dev` abre Vite en **http://127.0.0.1:5173** y API en3001, conservando el proxy de misma procedencia. Los scripts cargan `.env`, `.env.postgresql.local` y `.env.supabase.local`; una DATABASE_URL tiene prioridad sobre los campos de conexión DB_*. La conexión remota exige TLS verificado.

## PostgreSQL local y pruebas

Las pruebas usan una base **paz_sur_tests** dedicada con esquemas aleatorios, nunca el proyecto Supabase compartido ni datos de empresa. Se pueden usar PostgreSQL instalado, el servicio de GitHub Actions o los binarios portátiles indicados en la guía.

```powershell
# Si se utiliza PostgreSQL instalado, indicar su carpeta bin antes de inicializar.
# $env:POSTGRES_BIN_DIR = 'C:\Program Files\PostgreSQL\17\bin'
npm.cmd run db:local:init
# En arranques posteriores:
npm.cmd run db:local:start
npm.cmd run check
npm.cmd run test:ui
```

La instancia local escucha en127.0.0.1:55432 y guarda sus datos/configuración en `.local/`, excluida de Git. La inicialización conserva cualquier directorio o archivo existente. Los campos PG_TEST_* pueden configurarse en `.env.postgresql.test.local`. `db:local:status` y `db:local:stop` gestionan únicamente esa instancia.

`npm.cmd run db:seed` prepara solo una demostración local ficticia cuando se define SEED_ADMIN_PASSWORD. No sustituye el alta inicial de Paz Sur ni una importación. Una base SQLite anterior solo se transfiere explícitamente con `db:import:sqlite -- --source ruta.sqlite`, a un destino vacío, conservando la fuente. No existe uso alternativo de SQLite o MariaDB en el backend.

## Integración continua y documentación

`.github/workflows/ci.yml` prepara PostgreSQL17.12, instala dependencias con `npm ci`, ejecuta pruebas/build y Playwright. Las credenciales del servicio CI son ficticias y efímeras. No utiliza claves del proyecto Supabase. Una ejecución local no equivale a una aprobación remota de GitHub Actions.

- [Guía Supabase, SQL y administrador](docs/SUPABASE_POSTGRESQL.md).
- [Cómo documentar la integración continua](docs/PRUEBAS_INTEGRACION_CONTINUA.md).
- [Contrato de implementación](docs/IMPLEMENTATION_CONTRACT.md), [API](docs/API.md) y [arquitectura](docs/ARQUITECTURA.md).
- [Decisiones](docs/DECISIONES_TECNICAS.md), [pruebas ejecutadas](docs/PRUEBAS.md) y [trazabilidad](docs/TRAZABILIDAD.md).
- [Evidencia PostgreSQL](docs/evidencias/postgresql/), [diagnóstico histórico](docs/DIAGNOSTICO_INICIAL.md).

Los documentos y fuentes anteriores se conservan como antecedentes. El [README previo](docs/historico/README_antes_postgresql_2026-12-17.md) y las migraciones de otros motores no son las instrucciones operativas vigentes. Los cambios permanecen en la rama individual hasta su revisión e integración autorizadas.
