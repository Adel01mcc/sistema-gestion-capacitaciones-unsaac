# Entrega técnica del Sprint 2

Actualización: 19/12/2026. Adel Alejandro Merma Ccarhuarupay, código 231446.
Docente del encargo individual: Alfredo Rozas Dávila.

El usuario autorizó completar las pantallas e integrar participantes,
inscripciones y asistencia al pedir continuar los pendientes del Sprint 2.
Esta ampliación sucede a la distribución histórica de responsabilidades;
no acredita una reunión ni una revisión de los compañeros. Se conservan sus
implementaciones y la arquitectura React → Express → PostgreSQL.

## Alcance local

| Historia o dependencia | Resultado implementado | Evidencia que corresponde |
| --- | --- | --- |
| HU-05 Asignar instructor | Selector existente, elegibilidad, reemplazo y desasignación conservados | Regresión API/UI |
| HU-17 Instructores | Alta, consulta paginada, edición y desactivación desde pantalla; identidad única con usuarios/roles | API y navegador |
| HU-19 Cupos | Conteo real de inscritos, bloqueo del padre, cancelación/reactivación y rechazo de sobrecupo | Concurrencia SQL/API y navegador |
| HU-20 Marcas | Alta, edición/desactivación, búsqueda y asociación con capacitaciones existentes | API y navegador |
| HU-21 Campañas | Alta con período, búsqueda, asociación y consulta de capacitaciones relacionadas | API y navegador |
| HU-28 Sesiones | Alta y consulta desde detalle; fecha/horas dentro de la capacitación | API y navegador |
| HU-15 Estados | Máquina existente y bloqueo académico al finalizar/cancelar | Regresión y nuevas rutas |
| HU-06/07/08/11 Integración | Perfiles de participantes, inscripción, consulta por alcance y asistencia por sesión | Pruebas de permisos, atomicidad y flujo completo |
| Tarea PostgreSQL/Supabase | Motor único `pg`, migración incremental, esquema privado y diagnóstico de solo lectura | Fixtures PostgreSQL; conexión cloud pendiente |

Las siete historias de Adel son el núcleo de este incremento. No se extiende
el cierre a las 28 historias candidatas: evaluaciones, certificados, reportes
completos, sedes e historial integral conservan su planificación correspondiente.

## Reproducir la verificación

```powershell
npm.cmd ci
npm.cmd run db:local:start
npm.cmd run check
npm.cmd run test:ui
```

Los fixtures leen exclusivamente `.env.postgresql.test.local` o `PG_TEST_*`.
Usan una base dedicada y un esquema aleatorio por fixture, con datos ficticios.
Nunca se ejecutan contra el proyecto Supabase del equipo. Configuración y
versiones del entorno: [guía PostgreSQL](SUPABASE_POSTGRESQL.md).

Los registros de esta entrega están en [evidencias](evidencias/cierre-sprint2/).
`baseline.txt` y `baseline-estado.txt` acreditan 153 pruebas y build iniciales,
salida 0. Los resultados posteriores se documentan al finalizar los controles;
no se reutilizan las cifras históricas del 13 o 17 de diciembre.

## Conectar el proyecto real y crear el administrador

El equipo creará su correo y proyecto Supabase. No existe configuración
`.env.supabase.local` en el entorno inspeccionado de esta entrega. Seguir
[SUPABASE_POSTGRESQL.md](SUPABASE_POSTGRESQL.md) para completar en privado la
URL PostgreSQL, TLS, esquema y campos `ADMIN_*`. Luego:

```powershell
npm.cmd run db:migrate
npm.cmd run db:admin
npm.cmd run db:verify
npm.cmd run local
```

`db:verify` no migra ni escribe: comprueba la conexión, versión PostgreSQL,
checksums de todas las migraciones, RLS y existencia de administrador activo.
Sale con código 1 si falta alguno de esos requisitos. No imprime URL,
contraseña, correo de usuario ni credenciales. No sustituye probar login,
autorización y persistencia en el despliegue real.

La cuenta del proveedor y el usuario administrador de Paz Sur son identidades
distintas. El frontend usa el login actual, cookie HttpOnly y CSRF; no contiene
credenciales de base ni alta pública privilegiada. La semilla es ficticia y no
debe utilizarse para crear el administrador de empresa.

## Documentar CI y cerrar la DoD

Registrar comando, fecha, entorno aislado, resultado y limitaciones; conservar
salidas y capturas reales. El workflow ejecuta backend, compilación y todos
los `*.spec.ts`, y adjunta las capturas de esta entrega. Para acreditar CI
remota, registrar URL del run y SHA exacto; para revisión humana, registrar
revisor y observaciones reales. Guía: [integración continua](PRUEBAS_INTEGRACION_CONTINUA.md).

Preparar la revisión desde `feature/adel-refactor-backend`. No se realizaron
commit, push, PR, merge ni publicación en esta sesión. El `origin/main` local
estaba contenido en HEAD al comprobarlo; esa comprobación no acredita cambios
posteriores en el servidor remoto.

El cierre académico exige además revisión humana e integración autorizada,
según [Definition of Done](PROCESO_DESARROLLO.md#10-definition-of-done-común).
La verificación local no permite declarar cumplidos esos pasos ni la conexión
cloud. El informe individual y el guion están en [sprint2_adel](latex/sprint2_adel/).
