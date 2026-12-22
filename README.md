
# Sistema de Gestión de Capacitaciones · Paz Sur

Proyecto académico de Ingeniería de Software I — UNSAAC.

## Sprint 3 integrado en dev/franshesco · 22/12/2026

La gestión de participantes, inscripciones, sesiones y asistencia se conecta con evaluaciones, certificados PDF, resultados y alertas para los inscritos. Consulta la [guía de validación y despliegue](docs/franshesco/SPRINT_3_ENTREGA.md) antes de iniciar la aplicación con una base compartida.

## Estado del proyecto — 19/12/2026

Ampliación del Sprint 2 del Sistema de Gestión de Capacitaciones para Importadora Paz Sur.

El sistema comprende los siguientes módulos y funcionalidades:

- Autenticación y gestión de sesiones.
- Usuarios, roles y permisos.
- Gestión de capacitaciones.
- Gestión de instructores y participantes.
- Control de cupos.
- Marcas proveedoras y campañas comerciales.
- Inscripciones, sesiones y asistencia.
- Avisos y notificaciones.
- Auditoría de operaciones.

La implementación y validación de cada historia de usuario se documentan en el cierre del Sprint 2 y en la matriz de trazabilidad. No se considera acreditada la totalidad de las 28 historias de usuario.

- [Cierre del Sprint 2](docs/CIERRE_SPRINT_2.md).
- [API de participación](docs/API_PARTICIPACION.md).
- [Trazabilidad](docs/TRAZABILIDAD.md).

## Tecnologías

| Componente | Tecnología |
|---|---|
| Frontend | React, TypeScript y Vite |
| Backend | Node.js y Express |
| Base de datos | PostgreSQL |
| Conector SQL | pg |
| Alojamiento de base de datos | Supabase |
| Despliegue previsto | Render |
| Pruebas backend | Node.js Test Runner |
| Pruebas de interfaz | Playwright |
| Integración continua | GitHub Actions |
| Metodología | Scrum |

PostgreSQL es el motor vigente desde la decisión del equipo del 17/12/2026. SQLite y MariaDB se conservan únicamente como antecedentes históricos.

La decisión del 18/12/2026 establece la preparación de Render para ejecutar Express junto con la interfaz compilada.

## Requisitos

- Node.js 24.16 o posterior de la rama 24.
- npm.
- PostgreSQL local o conexión a Supabase.
- Git.

Las versiones de las dependencias se encuentran en `package-lock.json`.

## Instalación en Windows / PowerShell

```powershell
npm.cmd ci
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item .env.example .env
}
```

Si existe un archivo `.env`, conservar su configuración privada y actualizar únicamente los parámetros necesarios.

En Linux y macOS utilizar `npm` en lugar de `npm.cmd`.

## Configuración con Supabase

Crear el archivo `.env.supabase.local` utilizando la conexión PostgreSQL proporcionada por Supabase.

Configurar:

```dotenv
DATABASE_URL=
DB_SCHEMA=paz_sur
DB_SSL=verify-full
DB_SSL_ROOT_CERT=
```

Utilizar la conexión directa o Session pooler según las condiciones de conectividad.

Las credenciales pertenecen exclusivamente al servidor. No deben incluirse en variables `VITE_*`, archivos del frontend ni commits de Git.

Consultar:

- [Configuración de Supabase](docs/SUPABASE_POSTGRESQL.md).
- [Despliegue en Render](docs/DESPLIEGUE_RENDER.md).

## Creación del administrador

Configurar las variables correspondientes en el entorno privado:

```dotenv
ADMIN_FIRST_NAME=
ADMIN_LAST_NAME=
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

Ejecutar:

```powershell
npm.cmd run db:migrate
npm.cmd run db:admin
npm.cmd run local
```

Abrir:

http://127.0.0.1:3001

El comando `db:admin` permite crear la primera cuenta administradora. Las cuentas posteriores se gestionan mediante los módulos de usuarios, roles y permisos.

La cuenta administradora de Paz Sur es independiente de la cuenta utilizada para administrar Supabase.

## PostgreSQL local

Para inicializar la instancia local:

```powershell
npm.cmd run db:local:init
```

Para iniciarla posteriormente:

```powershell
npm.cmd run db:local:start
```

Comandos adicionales:

```powershell
npm.cmd run db:local:status
npm.cmd run db:local:stop
npm.cmd run db:verify
```

La instancia local utiliza el puerto 55432 según la configuración documentada y almacena sus datos en `.local/`, excluido de Git.

Consultar la guía de PostgreSQL para los requisitos de los binarios locales.

## Datos de demostración

Para preparar una base ficticia, configurar:

```dotenv
SEED_ADMIN_EMAIL=admin@demo.test
SEED_ADMIN_PASSWORD=
```

La contraseña debe tener entre 12 y 128 caracteres.

Ejecutar:

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed
```

La semilla de demostración contempla las cuentas:

- Administrador configurado localmente.
- coordinacion@demo.test
- instructor@demo.test
- participante@demo.test

La semilla no sustituye el alta inicial del administrador real de Paz Sur.

No utilizar datos ficticios de demostración en producción.

## Ejecutar en desarrollo

```powershell
npm.cmd run dev
```

Direcciones locales:

- Frontend: http://127.0.0.1:5173
- API: http://127.0.0.1:3001/api

El proxy de Vite conserva la comunicación de misma procedencia con la API.

Los scripts correspondientes cargan los archivos de entorno locales según la configuración definida en `package.json`.

## Ejecutar la aplicación compilada

```powershell
npm.cmd run local
```

Este comando compila el frontend y ejecuta Express, que sirve la interfaz y la API desde:

http://127.0.0.1:3001

También es posible ejecutar:

```powershell
npm.cmd run build
npm.cmd start
```

En producción se requiere HTTPS y una configuración segura de las cookies y del proxy.

## Arquitectura del sistema

El proyecto utiliza una arquitectura de monolito modular organizada por capas.

| Carpeta | Responsabilidad |
|---|---|
| `src/` | Interfaz React y TypeScript |
| `server/routes/` | Endpoints, autorización y respuestas HTTP |
| `server/services/` | Reglas de negocio y transacciones |
| `server/repositories/` | Acceso a datos mediante SQL parametrizado |
| `server/validation/` | Validación de entradas |
| `server/migrations/postgresql/` | Migraciones versionadas |
| `server/auth/` | Autenticación y sesiones |
| `server/security.js` | Funciones de seguridad |
| `tests/` | Pruebas automatizadas |
| `docs/` | Documentación técnica y funcional |
| `docs/latex/` | Informe académico y bitácora |

El frontend consume la API REST de Express. Los servicios coordinan las reglas de negocio y los repositorios gestionan el acceso a PostgreSQL.

Las operaciones transaccionales utilizan una sola conexión por transacción.

## Seguridad

- Contraseñas protegidas mediante scrypt.
- Sesiones con cookies HttpOnly.
- Protección CSRF.
- Autorización en el servidor.
- Consultas SQL parametrizadas.
- Validación de entradas.
- Auditoría de operaciones.
- Credenciales privadas mediante variables de entorno.
- TLS verificado para conexiones remotas.

Los archivos `.env` y las bases locales no deben publicarse en Git.

Los archivos sensibles rastreados históricamente pueden permanecer en commits anteriores. Retirarlos del seguimiento no elimina su historial ni sustituye la revisión y rotación de posibles credenciales expuestas.

## Pruebas automatizadas

Las pruebas utilizan PostgreSQL aislado mediante una base dedicada denominada `paz_sur_tests`.

Nunca deben ejecutarse sobre la base compartida de Supabase ni sobre datos reales de la empresa.

Configuración de pruebas:

```dotenv
PG_TEST_HOST=127.0.0.1
PG_TEST_PORT=55432
PG_TEST_DATABASE=paz_sur_tests
PG_TEST_USER=paz_sur_test
PG_TEST_PASSWORD=
```

También puede utilizarse `.env.postgresql.test.local`.

Ejecutar:

```powershell
npm.cmd run check
```

Pruebas de interfaz:

```powershell
npx playwright install chromium
npm.cmd run test:ui
```

Los resultados y límites de verificación se registran en:

- [Pruebas del sistema](docs/PRUEBAS.md).
- [Evidencias PostgreSQL](docs/evidencias/postgresql/).
- [Trazabilidad](docs/TRAZABILIDAD.md).

## Integración continua

El workflow `.github/workflows/ci.yml` utiliza GitHub Actions para ejecutar:

1. Preparación de PostgreSQL 18.4.
2. Configuración del puerto 55432.
3. Configuración de Node.js mediante `.nvmrc`.
4. Instalación de dependencias.
5. Verificación de TypeScript.
6. Pruebas automatizadas.
7. Compilación del frontend.
8. Pruebas de interfaz con Playwright y Chromium.
9. Publicación de evidencias disponibles.

Las credenciales de PostgreSQL utilizadas por CI son ficticias y efímeras.

Una ejecución local satisfactoria no equivale a una aprobación remota de GitHub Actions.

Consultar:

[Documentación de integración continua](docs/PRUEBAS_INTEGRACION_CONTINUA.md).

## Importación histórica desde SQLite

SQLite no constituye un motor alternativo del backend vigente.

Una base SQLite anterior puede importarse explícitamente mediante:

```powershell
npm.cmd run db:import:sqlite -- --source ruta.sqlite
```

La importación requiere un destino apropiado y vacío. Debe conservarse la fuente original y prepararse un respaldo consistente antes de realizar la operación.

## Documentación

### Requisitos y planificación

- [Requisitos](docs/REQUISITOS.md).
- [Backlog de 28 historias](docs/BACKLOG.md).
- [Criterios de aceptación](docs/CRITERIOS_ACEPTACION.md).
- [Trazabilidad](docs/TRAZABILIDAD.md).
- [Proceso de desarrollo](docs/PROCESO_DESARROLLO.md).
- [Sprint 1](docs/SPRINT_1.md).
- [Cierre del Sprint 2](docs/CIERRE_SPRINT_2.md).

### Documentación técnica

- [API REST](docs/API.md).
- [API de participación](docs/API_PARTICIPACION.md).
- [Arquitectura](docs/ARQUITECTURA.md).
- [Decisiones técnicas](docs/DECISIONES_TECNICAS.md).
- [Contrato de implementación](docs/IMPLEMENTATION_CONTRACT.md).
- [Supabase y PostgreSQL](docs/SUPABASE_POSTGRESQL.md).
- [Despliegue en Render](docs/DESPLIEGUE_RENDER.md).
- [Pruebas](docs/PRUEBAS.md).
- [Estado de sesión](docs/ESTADO_SESION.md).

### Documentación académica

- [Informe LaTeX](docs/latex/main.tex).
- [Diagnóstico inicial](docs/DIAGNOSTICO_INICIAL.md).
- [Evidencias](docs/evidencias/).

## Entregas históricas de los integrantes

### Segunda etapa de Adel — 17/11/2026

Refactorización del backend, separación de responsabilidades y ampliación histórica sobre SQLite.

[Documentación de la entrega](docs/adel/REFACTOR_BACKEND.md).

### Segunda etapa de Franshesco — 18/11/2026

Separación de validación, reglas de negocio y acceso SQL para usuarios y autenticación. Incorporación de inyección de dependencias y del patrón Observer para avisos internos.

- [Análisis, arquitectura y pruebas](docs/franshesco/README.md).
- [Guion para el profesor](docs/franshesco/GUION_PROFESOR.md).

Punto histórico de inicio: `punto-inicio-fran`, commit `98f8d5a`.

### Continuación del Sprint 2 de Adel — 13/12/2026

Ampliación del backend sobre la integración `99736e7`.

- Gestión de instructores.
- Control de cupos.
- Marcas proveedoras.
- Campañas comerciales.
- Gestión de sesiones.

Documentación:

- [Contratos API](docs/CONTRATOS_API_ADEL_SPRINT2.md).
- [Resultados de la entrega](docs/evidencias/sprint2/adel/RESULTADOS_FINALES.md).
- [Informe y guion académico](docs/latex/sprint2_adel/README.md).

Esta entrega histórica registró 133 pruebas backend y 14 casos previos de interfaz. Estos resultados corresponden a su fecha original y no acreditan automáticamente la versión integrada actual.

### Ampliación del Sprint 2 — 19/12/2026

Ampliación de módulos de instructores, participantes, marcas, campañas, inscripciones, sesiones y asistencia.

Consolidación de PostgreSQL como motor vigente y preparación de Supabase y Render.

El estado de aceptación, revisión humana, integración, despliegue y pruebas remotas debe verificarse mediante sus respectivas evidencias.

## Antecedentes

Los documentos anteriores se conservan para mantener la trazabilidad del desarrollo.

- [README anterior a PostgreSQL](docs/historico/README_antes_postgresql_2026-12-17.md).

Las instrucciones históricas de SQLite y MariaDB no representan la configuración operativa vigente.
