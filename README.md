# Sistema de Gestión de Capacitaciones · Paz Sur

**Actualización del 22/12/2026 — Sprint 3 de Franshesco:** evaluaciones,
resultados, certificados PDF y alertas internas para inscritos implementados
localmente, junto con las APIs de inscripción/asistencia que necesitan.
El usuario informa un despliegue previo en Render; esta actualización aún debe
publicarse y comprobarse allí. [Entrega, reglas, demostración y pasos manuales](docs/franshesco/SPRINT_3_ENTREGA.md).
Los apartados fechados siguientes conservan antecedentes de incrementos previos.

Proyecto académico de Ingeniería de Software I, UNSAAC. Primer incremento funcional para inicio de sesión, usuarios, roles y registro/edición de capacitaciones. Las reglas son supuestos documentados pendientes de validación con Paz Sur. Los datos de semilla son ficticios.

**Estado:** V1 implementada para revisión. No constituye el producto completo de 28 historias ni una versión publicada. Se preservaron los documentos y ramas de integrantes. [Diagnóstico inicial](docs/DIAGNOSTICO_INICIAL.md).

## Ejecutar en Windows / PowerShell

Requiere Node **24.16 o posterior de la rama 24**, npm y una conexión PostgreSQL.
La arquitectura vigente usa `pg` y migraciones de `server/migrations/postgresql/`.
Supabase alojará la base y Render ejecutará Express junto con la interfaz compilada.
Consulta [preparación de Supabase](docs/SUPABASE_POSTGRESQL.md) y
[despliegue en Render](docs/DESPLIEGUE_RENDER.md). Las versiones de las dependencias
se encuentran en `package-lock.json`.

```powershell
npm.cmd ci
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
```

Si ya existe `.env`, actualizar sus variables de conexión conservando la configuración
privada que corresponda. Para Supabase, definir `DATABASE_URL`, `DB_SCHEMA=paz_sur`
y `DB_SSL=verify-full`. Para PostgreSQL local, completar los parámetros `DB_*`
de `.env.example`.

En una base vacía de demostración, definir `SEED_ADMIN_PASSWORD` con una contraseña
de entre 12 y 128 caracteres. Conservar `SEED_ADMIN_EMAIL=admin@demo.test` o elegir
un correo ficticio. `.env`, bases y cachés están excluidos de Git.

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

Abre **http://127.0.0.1:5173**. La API escucha por defecto en **http://127.0.0.1:3001/api**. El proxy Vite toma `PORT` y `HOST` de la configuración local para conservar la conexión con la API. Mantén el mismo hostname durante la sesión.

La semilla crea cuatro cuentas: el administrador indicado en `.env`, `coordinacion@demo.test`, `instructor@demo.test` y `participante@demo.test`. Todas reciben la contraseña de demostración definida localmente. Repetir la semilla conserva cuentas y contraseñas existentes; cambiar `.env` no cambia sus contraseñas. También se crean dos capacitaciones ficticias.

En Linux/macOS usa `npm` y `cp .env.example .env` en lugar de `npm.cmd` y `Copy-Item`.

## Comprobar y demostrar

Para ejecutar **interfaz y API con PostgreSQL**, con dependencias, conexión y cuenta ya preparadas:

```powershell
npm.cmd run local
```

Este comando compila el frontend y arranca Express, que sirve la web y `/api` desde **http://127.0.0.1:3001** (o el puerto configurado). No necesitas iniciar Vite aparte. Conserva la terminal abierta; `Ctrl+C` detiene el servidor. Las migraciones pendientes se aplican al abrir la base. El comando conserva las cuentas y datos existentes, sin cambiar sus contraseñas ni repetir la semilla. Para la primera instalación sigue los pasos de configuración y semilla anteriores.

```powershell
npm.cmd test
npm.cmd run build
# Después del build, servir interfaz y API desde un solo proceso:
npm.cmd start
```

El modo compilado se abre en **http://127.0.0.1:3001**. Mantén `NODE_ENV=development` para HTTP local. En producción, la cookie Secure requiere HTTPS y alojamiento configurado; este incremento no se ha desplegado.

1. Entra como administrador; consulta panel, usuarios y permisos.
2. Registra una persona ficticia. Repite el correo y comprueba el rechazo sin duplicar datos.
3. Crea una capacitación; edita título, cupo y estado. Prueba cupo cero y fechas invertidas.
4. Reinicia el proceso y consulta el mismo registro en la base PostgreSQL configurada.
5. Entra como coordinador: puede gestionar capacitaciones, pero no usuarios ni roles. El instructor sólo ve actividades asignadas; el participante todavía no tiene inscripciones en V1.

Consulta [PRUEBAS.md](docs/PRUEBAS.md) para resultados ejecutados y límites de verificación.
Las pruebas usan PostgreSQL aislado mediante `PG_TEST_*` en el entorno del proceso
o `.env.postgresql.test.local`, con la base dedicada `paz_sur_tests`.

## Organización para aprender

| Carpeta | Responsabilidad |
|---|---|
| `src/` | Interfaz React/TypeScript: formularios, sesión y peticiones HTTP |
| `server/routes/` | Rutas Express, autorización y respuestas JSON |
| `server/services/` | Casos de uso, reglas y coordinación de transacciones; usuarios y autenticación reciben colaboradores por inyección |
| `server/validation/`, `server/repositories/` | Entradas Zod y SQL parametrizado separados para usuarios, roles, autenticación, capacitaciones y avisos |
| `server/db.js`, `server/migrations/postgresql/` | Conexión PostgreSQL, integridad y migraciones versionadas |
| `server/security.js`, `server/auth/` | Fachada compatible, hash scrypt, sesiones opacas y protección CSRF |
| `tests/` | Integración de API, seguridad y persistencia |
| `docs/` | Requisitos, backlog, diagramas, decisiones, proceso y evidencia |
| `docs/latex/` | Informe universitario y bitácora continua |

Por ejemplo, guardar una capacitación envía JSON desde `src/Trainings.tsx` a `POST /api/trainings`; la ruta comprueba permisos y llama a `training-service.js`, que valida fechas/cupo y guarda capacitación y auditoría en una misma transacción. El formulario muestra éxito después de la respuesta real del servidor.

La [segunda etapa de Adel](docs/adel/REFACTOR_BACKEND.md), del 17/11/2026,
documenta la ampliación histórica sobre SQLite. El motor vigente y su procedimiento
de migración se describen en [SUPABASE_POSTGRESQL.md](docs/SUPABASE_POSTGRESQL.md).
Los apartados de entrega siguientes conservan los resultados de sus fechas originales.

`.env` y los archivos SQLite ya estaban rastreados en el commit inicial de esta etapa pese al `.gitignore`. Se retiraron del seguimiento conservando los archivos locales. Siguen presentes en el historial anterior; esta acción no elimina ni verifica los secretos que pudiera contener ese historial.

## Documentación

- [Endpoints V1](docs/API.md) · [Arquitectura](docs/ARQUITECTURA.md) · [Decisiones](docs/DECISIONES_TECNICAS.md).
- [Requisitos](docs/REQUISITOS.md) · [28 historias](docs/BACKLOG.md) · [Aceptación](docs/CRITERIOS_ACEPTACION.md) · [Trazabilidad](docs/TRAZABILIDAD.md).
- [Proceso propuesto](docs/PROCESO_DESARROLLO.md) · [Sprint 1](docs/SPRINT_1.md) · [Continuación](docs/ESTADO_SESION.md).
- [Informe LaTeX](docs/latex/main.tex); comandos de compilación y resultados en `docs/PRUEBAS.md`.

V2 propone participantes e instructores; V3, sesiones/asistencia/historial/evaluación; V4, integración y estabilización de prioridades acordadas. Certificados son opcionales y aún no están implementados. El registro inicial de V1 no acreditaba tags, PR, revisión humana ni despliegue. Para los commits y la publicación de la segunda etapa, consulta [la entrega de Adel](docs/adel/REFACTOR_BACKEND.md). Un PR no implica revisión humana ni integración. La ejecución remota del workflow CI debe verificarse por separado.

## Segunda etapa de Franshesco (18/11/2026)

[Analisis, arquitectura, pruebas y limites](docs/franshesco/README.md). Punto Inicio Fran: etiqueta local `punto-inicio-fran` en `98f8d5a`. Usuarios y autenticacion separan validacion, reglas y SQL; los servicios reciben colaboradores por inyeccion. Observer publica programacion/modificacion a una bandeja interna con eventos recuperables. Migracion aditiva 003; `npm run db:migrate` antes de iniciar la nueva version. No repita la semilla si ya tiene cuenta. [Guion para el profesor](docs/franshesco/GUION_PROFESOR.md).

## Continuación Sprint2 de Adel — 13/12/2026

Backend ampliado sobre la integración real99736e7 en feature/adel-refactor-backend.
Gestión restringida de instructores, conteos reales y defensas de cupos, marcas,
campañas opcionales y sesiones. Frontend y módulos de otros integrantes conservados.
[Contratos](docs/CONTRATOS_API_ADEL_SPRINT2.md),
[entrega y resultados](docs/evidencias/sprint2/adel/RESULTADOS_FINALES.md),
[informe Overleaf/guion/preguntas](docs/latex/sprint2_adel/README.md).

`npm.cmd run check` verifica133 pruebas backend y build en esta entrega local;
la UI tiene14 casos previos conservados. No se publica una nueva versión ni se
acredita CI remoto. La aplicación abre SQLite y aplica migraciones004–006:
antes de usar una base previa, detener escritores y preparar respaldo consistente.
Esta tarea solo migró bases de prueba aisladas. HU06/inscripción y HU08/asistencia
siguen a cargo de Franshesco; estas APIs no se añaden aquí. Los supuestos
comerciales y de sesiones requieren validación de negocio y revisión humana.
