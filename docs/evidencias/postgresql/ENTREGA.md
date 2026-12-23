# PostgreSQL preparado para Supabase — entrega local del17/12/2026

Rama real: `feature/adel-refactor-backend`. Se conservaron los cambios locales y
esta tarea no ejecutó commits, push, PR ni merge. La solicitud del17/12 reemplazó MariaDB por
PostgreSQL y dejó la creación de correo/cuenta/proyecto en manos del equipo.

En la comprobación final, HEAD ya era97baa00 (`Actualización del backend,
migraciones y funcionalidad del ssprint 2`), distinto de99736e7 observado al
principio. Se conservó esa referencia real sin atribuir su creación a esta tarea
ni reescribirla. Los ajustes finales siguen visibles en estado-git-final.txt;
git-head-observado.txt registra la referencia completa. No se infiere una revisión
humana o integración por observar el commit.

## Resultado comprobado

- Backend, SQL, fixtures y CI preparados para PostgreSQL. `pg`8.23.1 reemplaza al
  conector MariaDB en package.json/lockfile. Frontend y contratos existentes
  conservados; health informa postgresql.
- Esquema privado de16tablas, seis triggers PL/pgSQL, RLS, FK/CHECK e índices.
  Migraciones atómicas y versionadas con checksum; conexión transaccional única.
- Alta inicial del administrador por `db:admin` con campos reales de Usuarios.
  Password/hash, permisos, auditoría y primera cuenta protegidos. Comprobado
  con datos ficticios, sin inventar correo corporativo o crear una cuenta real.
- URL de servidor prioritaria, TLS verificado remoto, claves fuera de React.
  Archivo de prueba y base dedicada separados del proyecto Supabase.
- Workflow con PostgreSQL17.12, npmci/check y Chrome/Playwright; artefactos.
  No se ejecutó en GitHub durante esta tarea.

| Comando / comprobación | Resultado real | Archivo |
|---|---|---|
| npm.cmd run check |153 aprobadas,0 fallos,0 omitidas;build correcto;exit0 | final-check-first.txt y estado |
| npm.cmd run test:ui |14 aprobadas;exit0 | final-ui.txt y estado |
| Focal posterior de núcleo/configuración |11 aprobadas;exit0 | final-config-review.txt |
| Revisión técnica por IA | Un hallazgo de esquema uppercase corregido y revalidado | REVISION_TECNICA.md |
| Fuente de SQL/LaTeX | SQLreal y fragmento de bootstrap;copiasSHA | docs/latex/codigo/postgresql/ |

Motor usado:PostgreSQL17.12 local, puerto55432. Todas las pruebas usan esquemas
aleatorios de paz_sur_tests y datos ficticios. Las capturas reales están en
imagenes/; las históricas se restauraron intactas. No se probaron datos de Paz Sur.

La revisión encontró un caso en que DB_SCHEMA con mayúsculas podía resolverse
distinto entre migrador y pool. Se corrigió rechazándolo antes de conectar,
tanto desde entorno como desde configuración explícita. Los11casos posteriores
incluyen esa comprobación y el núcleo transaccional. No hay hallazgos abiertos
en el alcance revisado; esto no sustituye revisión humana.

## Qué queda en manos del equipo

1. Crear el correo Google y la cuenta/proyecto de Supabase.
2. Copiar la conexión PostgreSQL directa o Session pooler a `.env.supabase.local`,
   con DB_SSL=verify-full y su CA cuando corresponda; nunca enviarla al frontend.
3. Completar los campos ADMIN_* del responsable y ejecutar db:migrate/db:admin.
4. Comprobar login de Paz Sur, registrar evidencia cloud sin secretos y solicitar
   revisión humana. Publicar rama/PR solo con autorización y registrar el run de CI.

La cuenta Supabase del equipo y el administrador dentro de Paz Sur son distintos.
El código está preparado, pero no se creó ni conectó un proyecto cloud que aún
no existe en esta sesión. No se realizó importación de una base de trabajo.

Guías: [Supabase/PostgreSQL](../../SUPABASE_POSTGRESQL.md),
[cómo documentar CI](../../PRUEBAS_INTEGRACION_CONTINUA.md),
[README vigente](../../../README.md). El detalle de códigos, APIs, decisiones,
trazabilidad y LaTeX está en los documentos técnicos actualizados del repositorio.
