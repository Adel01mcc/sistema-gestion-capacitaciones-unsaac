# Evidencia de comprobación — 2026-11-12 (America/Lima)

Entorno: Windows, Node24.16.0, npm11.13.0, SQLite3.53.0. Datos ficticios, bases en memoria y archivos temporales propios en `.verification/`; no se usa la base de demostración del usuario para pruebas. Registro de una ejecución local asistida por IA; **revisión humana, aceptación de Paz Sur, integración y CI remota pendientes**.

## Comandos y resultados observados

| Comando | Resultado real |
|---|---|
| `node --version`, `npm.cmd --version` | v24.16.0 y11.13.0 |
| Prueba directa `DatabaseSync(':memory:')` | SQLite3.53.0, abre/consulta/cierra |
| `npm.cmd install --cache .npm-cache --fetch-timeout=30000 --fetch-retries=1` |129 paquetes; auditoría npm:0 vulnerabilidades |
| `npm.cmd install --save-dev --save-exact @playwright/test --cache .npm-cache ...` |3 paquetes más,133 auditados;0 vulnerabilidades reportadas. No sustituye una auditoría de seguridad |
| `npm.cmd test` (primera ejecución) |23 aprobadas,0 fallidas,10.80s |
| `npm.cmd test` (regresiones intermedias) |26 aprobadas en12.61s;27 aprobadas en12.34s;0 fallidas |
| `npm.cmd run check` (final) |**28 pruebas aprobadas,0 fallidas**,12.52s; TypeScript y build Vite aprobados |
| `npm.cmd run build` (inicial) |Falló TS2882 por declaración del import CSS; se añadió `src/vite-env.d.ts` |
| `npm.cmd run build` (final, dentro de check) |**TypeScript y Vite aprobados**,22 módulos; CSS32.18kB y JS264.10kB antes de gzip |
| `npm.cmd run test:ui` (final) |**4 aprobadas,0 fallidas**,9.0s; Chrome real instalado, modo headless, servidor/base aislados |
| `npm.cmd run dev` y peticiones HTML/health/proxy |Vite listo en232ms; interfaz5173, API3001 y health mediante proxy:200. Base aislada `.verification/dev-smoke.sqlite` |
| `xelatex --disable-installer -interaction=nonstopmode -halt-on-error main.tex` |Falló código1: falta `xelatex.fmt` y su generación no se completó |
| `pdflatex --disable-installer -interaction=nonstopmode -halt-on-error main.tex` (primer intento) |Llegó al capítulo5; detectó conflicto Babel con `>=Latex` de TikZ. Se corrigió cargando biblioteca babel; se repite la compilación |
| `pdflatex` tras corrección Babel |Recorrió informe y anexos; falló al generar fuente bitmap en MiKTeX. Se cambió a Latin Modern vectorial |
| `pdflatex`, `bibtex main`, dos pasadas posteriores de `pdflatex` |**PDF A4 de50 páginas generado**, sin referencias/citas indefinidas ni cajas Overfull en la pasada revisada; quedan advertencias menores de sustitución tipográfica y cajas Underfull |

El análisis de tipos se ejecutó como primer paso de `build` (`tsc --noEmit`); no se presenta el script `typecheck` como ejecución separada. Los resultados posteriores de PDF/capturas se incorporan al cierre de esta página.

## Cobertura ejecutada de API y persistencia

`tests/api.test.js` contiene12 pruebas: sesión/health, registro con hash y auditoría, duplicados sin efectos parciales, campos/roles inválidos, búsqueda literal y paginación, edición/asignación, último administrador, alta/consulta/edición de capacitación, restricciones de cupo/fecha/horario/instructor, transiciones, filtros/dashboard y frontera de fecha en Lima. Incluye regresión de filtros vacíos que envía la interfaz.

`tests/security.test.js` contiene13 pruebas: cookie HttpOnly/SameSite, token almacenado con hash, credenciales genéricas, sesión obligatoria, CSRF ausente/ajeno/Unicode, JSON/formato/tamaño/inyección, permisos de coordinador, alcance de instructor/participante, actualización efectiva de permisos, prevención de escalamiento por users.manage delegado y por privilegios indirectos de participante, revocación por contraseña/inactividad, logout/vencimiento, límite de intentos y prevención de su reinicio mediante login correcto. Algunos escenarios se agrupan en la misma prueba; el número de solicitudes HTTP es mayor.

`tests/persistence.test.js` contiene3 pruebas: semilla y migración repetibles con reapertura de archivo, rollback y claves foráneas, segunda migración sin reinsertar catálogos ni sobrescribir personalizaciones. También se comprueba el CHECK SQL de capacidad cero. Las bases temporales se eliminan sólo tras verificar que el destino está dentro de `.verification/`.

## Navegador y capturas reales

`tests/ui.spec.ts`, Playwright1.65.0, Chrome del sistema. Cuatro escenarios: credenciales erróneas/login/logout y cookie HttpOnly; panel escritorio1440×900 y móvil390×844 con menú y control de desbordamiento; alta/edición/duplicado de usuario; validación de horario y alta/edición/detalle de capacitación. No hay interceptores que simulen éxito de guardado.

Las capturas `docs/evidencias/v1-escritorio.png` y `v1-movil.png` se obtuvieron de esta aplicación mediante `page.screenshot`, con datos ficticios del servidor de pruebas. No son imágenes generadas ni evidencia de una revisión humana. Se corrigió la captura durante una transición CSS y se ajustaron los títulos que se recortaban en390px; la prueba final comprueba sus límites visibles y la ausencia de desbordamiento antes de tomar la captura estable.

Para repetir: `npm.cmd ci`, `npm.cmd run build`, `npm.cmd run test:ui`. El navegador Chrome debe estar instalado. No se descargó un navegador adicional ni se modificó su instalación. Los perfiles temporales se dirigen a `.verification/browser-tmp` para evitar C: lleno. El servidor de E2E en3101 usa SQLite en memoria y se detiene al terminar.

## Defectos detectados y corregidos

| Problema observado | Corrección | Evidencia de regresión |
|---|---|---|
| TypeScript no reconocía import CSS |Tipos de cliente Vite |build aprobado |
| Logout enviaba POST sin JSON |Cuerpo `{}` y content-type |Escenario UI de login/logout |
| Filtros vacíos chocaban con enum/fecha |Vacío equivale a filtro omitido |API y listados UI |
| Segunda migración reinserta catálogo |Carga inicial sólo con001 |Prueba incremental con002 aislada |
| users.manage delegado podía elevar roles |roles.manage obligatorio y protección de cuentas privilegiadas |Regresión de escalamiento |
| CSRF Unicode podía causar500 por tamaño de buffer |Validar formato de64 dígitos hex antes de comparación |CSRF Unicode devuelve403 |
| Agenda comparaba fechas UTC |Fecha de negocio America/Lima |Prueba con reloj fijo:21enero02:00UTC conserva actividades del20enero en Lima |
| Login correcto reiniciaba límite porIP |Conservar bucket hasta vencimiento |Prueba de alternar fallos y login correcto |
| Mensajes de Zod por defecto en inglés |Locale española global |Validación inválida observada y revisión de configuración |

Estos ajustes pertenecen a la construcción de V1; no se inventa una V2 histórica ni commits previos de refactorización.

## Límites y revisión pendiente

- Las84 especificaciones de casos CP del backlog están diseñadas; no son84 ejecuciones automatizadas. El alcance posterior no se certifica con las32 pruebas de V1.
- No se ejecutaron pruebas de PostgreSQL, carga, concurrencia de inscripciones, accesibilidad integral, entrega de alertas ni certificados: esas funciones no están implementadas.
- Workflow de GitHub Actions preparado para `npm ci` y `npm run check`, sin ejecución remota acreditada.
- C: reportó cero bytes libres; el ejecutor aislado falló con error112. Los comandos autorizados fuera del aislamiento funcionaron. No se borraron archivos del usuario ni se cambió la configuración global.
- La revisión de agentes detectó fallos y motivó correcciones, pero no reemplaza revisión de compañeros ni aprobación del cliente.

Protocolo humano propuesto: seguir el README, registrar una identidad ficticia y una capacitación, repetir el correo, probar cupo cero, reiniciar y recuperar registros; comparar permisos con coordinador/instructor. Anotar fecha, resultado y observaciones antes de aprobar e integrar.

## HU-03 · Primera refactorización · 2026-11-18 (America/Lima)

Base verificada mediante `git status` y `git rev-parse`. La rama `feature/daniela-refactor-capacitaciones` estaba limpia y apuntaba al commit `eb00464`, igual que la etiqueta `daniela-base-v1`. Las pruebas se ejecutaron en Windows con Node 24.18.0 y datos ficticios.

| Comprobación | Antes, build de `daniela-base-v1` | Después, árbol de trabajo |
| --- | --- | --- |
| `npm.cmd run check` | El primer intento se detuvo por dependencias ausentes. Después de `npm.cmd ci`, pasaron 28 pruebas Node, TypeScript y el build. | Pasaron 28 pruebas Node, TypeScript y el build. |
| `npm.cmd run test:ui -- --grep "valida horarios y guarda y edita"` | Pasó el escenario original. El escenario ampliado falló de forma esperada contra el build original porque la API recibió la solicitud y devolvió el error de horario diario. | Pasó el escenario ampliado. Verifica el error junto a Hora de fin en fechas iguales y distintas sin emitir un POST, el mensaje de código duplicado junto al campo, el alta con cupo 1 e instructor vacío, la edición y la consulta del detalle. |

La regresión usa inicio el 15/01/2027 a las 10:00 y fin el 16/01/2027 a las 09:00. El build original mostró el aviso general «Revise los campos indicados. end_time: La hora final debe ser posterior a la inicial (horario diario).». La captura de ese fallo y su contexto se guardaron localmente en `.verification/hu03-antes/`.

Playwright informó el resultado de cada escenario, pero el servidor auxiliar de Windows quedó escuchando hasta que se terminó su proceso. Los comandos devolvieron código 0 para el escenario original y el refactorizado, y código 1 para la regresión contra V1. Se ejecutó solo el escenario filtrado para preservar las capturas versionadas. Vite avisó de un bloque JavaScript superior a 500 kB en ambos builds. La revisión humana queda pendiente.

## HU-04 · Segunda refactorización · 2026-11-18 (America/Lima)

La rama `feature/daniela-refactor-capacitaciones` comenzó en `0647086`, con
HU-03 guardada. La etiqueta `daniela-base-v1` sigue en `eb00464`. Se usaron
Node 24.18.0, Playwright con Chrome y datos ficticios. El servidor para
Playwright usa SQLite en memoria. Las pruebas de Node usan bases aisladas.

| Comprobación | Base `0647086` | Después de HU-04 |
| --- | --- | --- |
| `npm.cmd run check` | 28 pruebas aprobadas, TypeScript y build correctos. | 29 pruebas aprobadas, 0 fallidas u omitidas, TypeScript y build correctos. |
| `npm.cmd run test:ui -- --grep "valida horarios y guarda y edita"` | 1 escenario aprobado. | 1 escenario aprobado. El alta inicia en planificada y ofrece planificada y programada. Conserva la validación de horario diario sin emitir POST, el código duplicado junto al campo, el alta válida y el detalle. |
| `npm.cmd run test:ui -- --grep "HU-04 precarga el detalle vigente"` | La nueva regresión falló como se esperaba contra el build base. Después de un cambio en la API mostró «Sala original» en vez de «Sala actualizada antes de abrir». | Pasó al ejecutar la suite de HU-04. Conserva el lugar vigente al actualizar título y cupo, con el mismo ID y responsable. |
| `npm.cmd run test:ui -- --grep "HU-04"` | Se reprodujo el caso de precarga indicado arriba. | 9 escenarios ejecutados y aprobados. |
| `git diff --check` | No aplica a la línea base. | Código de salida 0. |

Los nueve escenarios de HU-04 verifican precarga y persistencia, carga con
reintento y cierre detectado, respuesta tardía, transiciones y estados
terminales, sustitución del instructor inactivo, desasignación explícita,
recuperación del catálogo tras un error de red, catálogo con 403 y consulta
de la versión vigente tras un conflicto de estado. Las altas, actualizaciones
y lecturas de persistencia usan la API real. Las pruebas de red y permisos
simulan fallos de consulta en el navegador. La prueba de integración añade
rechazos de PUT por horario, instructor, permiso y estado cancelado, con
lectura posterior para comprobar que el registro se conservó.

Se ejecutaron filtros de Playwright para preservar las capturas versionadas.
En Windows el servidor auxiliar quedó escuchando tras pasar o fallar los
escenarios. Se cerró su proceso aislado para que Playwright terminara y
devolviera el resultado. Vite mantuvo el aviso por un bloque superior a
500 kB. Queda pendiente la revisión humana de HU-04 y la recompilación del
PDF versionado desde las fuentes LaTeX actualizadas.


## Cierre del informe y del entorno

`docs/latex/main.pdf`: 50 páginas A4, 674909 bytes. SHA-256: `DB4F0F531C8E0C206C21F8E838C9E85B64F527C260BD10456A2BD12792469EAD`.

Se renderizaron las 50 páginas con Poppler y se inspeccionaron en hojas de contacto. Tras ajustes finales, Poppler se interrumpió en este equipo; se instaló PyMuPDF 1.24.14 únicamente en `.verification/python`, con temporales en D:, y se renderizaron de nuevo las **50 páginas definitivas**. Se comprobó además por extracción de texto que la tabla contiene las 28 pruebas aprobadas. La primera descarga del renderizador alternativo falló por temporales en C:; se completó al dirigirlos a D:.

Se revisaron a mayor tamaño portada, arquitectura/estados, tabla de evidencia y bitácora. Se corrigió un salto de párrafo que situaba el título junto al espacio del escudo. Las tablas y diagramas revisados son legibles y no presentan solapamientos ni texto cortado. Las advertencias restantes de sustitución de fuente y Underfull no impidieron compilar; no hay citas/referencias indefinidas ni Overfull en la última pasada. Las fuentes Mermaid se entregan sin certificación de renderizado por un motor Mermaid. La herramienta de revisión PDF no es una dependencia de la aplicación.

Se ejecutó `docs/latex/preparar-overleaf.ps1`: copias actuales de tres archivos reales de código,11 fuentes Mermaid y dos capturas, con manifiesto `FUENTES_SHA256.txt`. El informe puede prepararse como proyecto autónomo en Overleaf; no se subió a ese servicio.

`git diff --check` terminó sin errores. El diff de `docs/coordinacion/` y `docs/IMPLEMENTATION_CONTRACT.md` quedó vacío. Se comprobaron los puertos3001,3101 y5173 sin procesos escuchando después de detener los servidores propios de verificación. No hubo commit, staging, push, merge, tag ni despliegue.

## Segunda etapa de Adel — 17 de noviembre de 2026

Fecha de las ejecuciones: **2026-11-17, America/Lima**. Referencia inicial real `eb004641b114d8c71f86af08b05f0f9e073baf73`; rama `feature/adel-refactor-backend` desde `main`. Esta entrada conserva el registro histórico anterior y documenta únicamente la refactorización HU-04, soporte HU-03 e integridad temporal. No modifica las historias ni acredita revisión humana, CI remota o integración.

Las pruebas utilizan SQLite en memoria o archivos ficticios propios en `.verification/`; no leen `.env`, no utilizan `DATABASE_PATH` ni abren la base de trabajo. Se conservan Node Test Runner, Supertest, Zod, TypeScript, Vite y Playwright existentes; no se añade una dependencia para esta refactorización.

### Comandos y resultados reales

| Comando o comprobación | Resultado esperado | Resultado obtenido | Estado |
| --- | --- | --- | --- |
| `npm.cmd test`, antes de modificar | Conocer la regresión de la referencia funcional | 28 pruebas aprobadas, 0 fallos | Aprobada |
| `node --test --test-concurrency=1 tests/trainings.test.js`, antes de extraer módulos | Caracterizar alta, edición y contrato existente | 35 pruebas aprobadas: 10 de primer nivel y 25 subcasos de estados | Aprobada; ejecución focal |
| `node --test --test-concurrency=1 tests/training-migration.test.js tests/persistence.test.js` | Migración segura y persistencia sin pérdida | 8 aprobadas, 0 fallos; código de salida 0 | Aprobada; ejecución focal |
| `npm.cmd run check`, después de refactorizar | Suite completa, tipos y build sin errores | 68 aprobadas: 43 de primer nivel y 25 subcasos; 0 fallos; TypeScript y Vite correctos; código 0 | Aprobada |
| `node --test --test-concurrency=1 tests/trainings.test.js tests/security.test.js`, agente revisor IA | Detectar regresiones de contrato, acceso o transacción | 48/48 aprobadas; código 0; revisión técnica sin hallazgos bloqueantes | Aprobada; revisión IA, no humana |
| `npm.cmd run test:ui`, primer intento | Completar cuatro casos de navegador y cerrar runner | Cuatro casos marcados `ok`, pero cierre trabado; runner interrumpido con código 1 | Casos completados; comando sin éxito final |
| `npm.cmd run test:ui`, repetición con permisos ampliados | Repetir y acreditar terminación del runner | 4 aprobadas en 8,7 s; código de salida 0 | Aprobada |
| `Get-Command` y búsqueda en ubicaciones MiKTeX/registro Windows | Localizar compilador disponible para actualizar el informe | No se encontró compilador en PATH ni en las ubicaciones consultadas | Compilación LaTeX no ejecutada |
| `powershell -NoProfile -File .\docs\latex\preparar-overleaf.ps1` | Preparar fuentes autónomas y copias reales de código para Overleaf | Finalizó con código 0; capítulo individual y fuentes reales disponibles | Preparación aprobada; no compilación PDF |

El build informó una advertencia de tamaño del paquete JavaScript de **504,11 kB**. No bloqueó TypeScript ni Vite. El diff no cambia fuentes frontend ni dependencias; no se ejecutó un build previo al refactor para comparar esa advertencia. No se presenta como una medición de tiempo de respuesta ni como un defecto nuevo corregido.

### Casos relevantes comprobados

| Prueba | Resultado esperado | Resultado obtenido | Estado |
| --- | --- | --- | --- |
| POST/PUT con cada campo obligatorio ausente | 422 con campo de error, sin alta/edición/auditoría parcial | El registro y los conteos conservan el estado anterior | Aprobada |
| Calendario, años bisiestos y horarios límite | Aceptar fechas reales y horario válido; rechazar fechas/formatos/intervalos inválidos | API conserva respuesta válida y rechaza inválidos con 422 sin efectos | Aprobada |
| GET/PUT inexistentes o identificadores inválidos | Distinguir 404 de 422 sin cambios persistentes | Códigos y ausencia de mutaciones comprobados | Aprobada |
| PUT realizado por otro gestor | Actualizar campos permitidos y conservar ID, responsable original y creación | Detalle recuperado coincide con respuesta de edición; auditoría identifica al gestor | Aprobada |
| Código duplicado en edición sin distinguir mayúsculas | 409 y ninguna modificación parcial | Fila y auditoría inalteradas | Aprobada |
| Matriz de estados | Cumplir grafo en los 25 pares y bloquear toda edición terminal | Transiciones aceptadas y rechazos 409 coinciden con expectativas explícitas | Aprobada |
| Fallo de auditoría forzado por trigger en base ficticia | 500 genérico y rollback completo de POST/PUT | No queda alta, edición ni auditoría parcial; detalle interno no aparece en respuesta | Aprobada |
| Edición seguida de reapertura de SQLite y aplicación | Conservar modificación y eventos de auditoría | GET posterior devuelve exactamente la edición persistida | Aprobada |
| Filtros literales, paginación y fechas inclusivas | Mantener `{data,meta}` y alcance sin interpretar texto del cliente como SQL | Coincidencias, páginas y campos del contrato comprobados | Aprobada |
| Migración desde 001 | Mantener filas, IDs, auditoría, personalizaciones y claves foráneas; reapertura idempotente | Conservación verificada y 002 registrada una vez | Aprobada |
| INSERT/UPDATE SQL directo temporalmente inválido | Rechazar fecha inexistente u hora fuera de formato | Triggers abortan la escritura; la fila anterior permanece | Aprobada |
| Migración con histórico inválido | Abortar 002 y conservar datos para decisión explícita | No registra 002 ni crea sus triggers; filas intactas | Aprobada |
| Reversión y reaplicación de 002 | Eliminar sólo controles nuevos y su versión, sin pérdida de datos | Reversión, rollback de reversión fallida y reaplicación comprobados | Aprobada |

Las 68 pruebas incluyen subcasos; no representan 68 historias ni una correspondencia uno a uno con los casos CP del backlog. La matriz de estados utiliza expectativas explícitas, sin importar `TRANSITIONS` como oráculo. Las pruebas de error de auditoría son deliberadas y no indican un fallo inesperado de la ejecución.

### Navegador, capturas y LaTeX

La ejecución de Playwright completó los cuatro escenarios existentes: autenticación; adaptación escritorio/móvil; usuarios; validación, registro y edición de capacitación. El primer runner quedó trabado después de marcar cuatro casos `ok` y se interrumpió con código 1; no se presenta como comando aprobado. La repetición con permisos ampliados terminó correctamente: **4 aprobadas en 8,7 s y código de salida 0**. La limitación observada fue el cierre del proceso del primer intento, no una prueba de interfaz fallida.

Las capturas generadas por esa prueba cambiaron inicialmente `docs/evidencias/v1-escritorio.png` y `v1-movil.png`. Se conservaron las nuevas en `.verification/adel-ui/` y se restauraron los archivos versionados exactamente desde `eb00464`, para no reemplazar evidencia histórica ni incorporar cambios ajenos. La carpeta `.verification/` no se versiona.

No se encontró compilador LaTeX en PATH, ubicaciones MiKTeX consultadas ni registro Windows. No se generó un PDF de esta segunda etapa. `docs/latex/main.pdf` ya estaba en `eb00464`; los datos y la revisión visual descritos en el registro del 12/11 pertenecen a ese informe previo. Las fuentes nuevas están en `docs/latex/capitulos/09_refactorizacion_adel.tex`; el procedimiento de preparación y compilación en Overleaf está en `docs/latex/README.md`. No se afirma revisión visual del capítulo sin renderizado.

### Seguridad del seguimiento Git y límites

Se detectó por nombres del índice que `.env` y los tres archivos SQLite/WAL/SHM ya estaban rastreados en la referencia inicial, a pesar de `.gitignore`. Se retiraron del índice conservando los archivos locales y sus cambios, en el commit real **`63cdbd9`**, `chore(security): excluir entorno y bases locales del seguimiento`. Se verificó su presencia en disco; no se leyeron contenidos de `.env` ni de la base de trabajo. El historial anterior y su copia remota siguen conteniendo esos archivos: esta acción no sanea historia ni acredita revocación de credenciales.

La revisión técnica asistida por IA y las pruebas automatizadas no sustituyen revisión de un compañero humano ni validación de las reglas por Paz Sur. Quedan pendientes revisión humana, validación comercial, integración real y aplicación controlada de 002 a cualquier base propia. No se ejecutaron pruebas de nuevos módulos fuera de HU-03/HU-04, ni se atribuye una ejecución remota de CI a los controles locales.

Commits reales de esta etapa ya creados: `63cdbd9` (seguridad), `36b2f2d` (extracción del backend), `1440c84` (migración temporal y sus pruebas) y `541a3bf` (regresión de API). El commit documental se registra fuera de sí mismo para evitar una referencia circular. La publicación y el PR sólo se acreditarán con sus resultados reales.

Comprobación documental final (17/11/2026): `git diff --check` terminó sin errores. Un script local de verificación en `.verification/verificar-entrega.mjs` comprobó 13 inclusiones LaTeX presentes, seis copias de fuentes idénticas a `server/` y ausencia de `.env`/SQLite en el índice; terminó con código 0. Las dos copias del antes en `docs/adel/antes/` se compararon byte a byte con `git show eb00464:<ruta>`; coincidieron. El diff exportado y sus hashes están en `docs/adel/ANTES_DESPUES.diff` y `EVIDENCIAS_SHA256.txt`. Estos controles no sustituyen compilación ni revisión visual de PDF.

## Arranque conjunto solicitado — 17/11/2026, America/Lima

Tarea técnica RNF-06/07/10 y soporte transversal HU-01/02/03/04/16. La solicitud posterior autoriza ejecutar los componentes juntos. Se añade `npm.cmd run local` (build seguido de start), se alinea el proxy de Vite con HOST/PORT del proceso o exclusivamente de `.env`, y se deja sin contraseña el archivo de ejemplo. La configuración privada existente no se cambió ni se imprimió; una comprobación sólo informó si la contraseña de semilla cumplía sus reglas, sin revelar su valor.

Antes de arrancar sobre la base existente se ejecutó `node --env-file-if-exists=.env .verification/respaldar-local.mjs`, utilizando `backup` de `node:sqlite` con conexión origen de sólo lectura. Se creó el respaldo consistente `.verification/backups/paz-sur-pre-arranque-2026-11-18T04-19-01-225Z.sqlite`; el nombre registra UTC, correspondiente al 17/11 en Lima. Es un archivo local ignorado, sin contenido publicado. La aplicación abrió la base mediante sus migraciones habituales, sin reinicializarla, ejecutar la semilla ni cambiar contraseñas. Esto es una operación local solicitada; las pruebas automatizadas siguientes utilizan sus propias bases y archivos ficticios.

| Comando/comprobación | Resultado esperado | Resultado obtenido | Estado |
| --- | --- | --- | --- |
| `npm.cmd run local` | Compilar y mantener web/API/SQLite disponibles bajo la misma procedencia | Build correcto y servidor iniciado en `http://127.0.0.1:3001` | Activo al cerrar la sesión de trabajo |
| `node .verification/comprobar-disponibilidad.mjs` | Disponibilidad de web, health y recursos compilados, sin mutaciones de negocio | Web 200; `/api/health` 200, SQLite; dos recursos compilados con 200 | Aprobada, comprobación operativa de lectura |
| `node --test --test-concurrency=1 tests/dev-config.test.js` | Destino coherente con backend sin exponer secretos | 7/7; ausencia de archivo, precedencia del proceso, vacíos, archivos por modo ignorados, puerto inválido y destinos IPv6/comodín | Aprobada; fixtures aisladas |
| `npm.cmd run check` | Suite completa y build sin errores | 75/75, incluidos 25 subcasos; TypeScript/Vite correctos; código 0 | Aprobada |
| `npm.cmd run test:ui` | Login/logout, panel, usuarios y registro/edición de capacitación completos | 4/4, código 0, servidor y base ficticia aislados en 3101 | Aprobada |

El build conserva la advertencia del bundle de 504,11 kB; las fuentes frontend no cambiaron. Las nuevas capturas se conservan en `.verification/arranque-ui/`; las históricas se restauran desde Git. El servidor local en 3001 se mantiene separado de las pruebas en 3101. No se fusionan ramas ni se presenta el arranque como despliegue o revisión humana. No se compiló un nuevo PDF LaTeX.
# Verificación de Franshesco - 18/11/2026

Referencia inicial: `punto-inicio-fran`, commit `98f8d5a`, con Brenda y Adel ya
integrados. `npm.cmd run check` en copia aislada: 75/75 pruebas, TypeScript y Vite
correctos. `npm.cmd run test:ui`: 4/4 escenarios, código 0.

Después de refactorizar: `npm.cmd run check`, 95/95 (70 pruebas de primer nivel y
25 subcasos), cero fallos, tipos/build correctos, código 0. Las 20 pruebas propias
están en `tests/franshesco-{users,auth,events}.test.js`. Incluyen inyección de
dependencias, registro simultáneo sin duplicado, permisos revocados durante
hashing, autorización directa, rollback, lotes, errores y eventos/avisos.

`npm.cmd run build` y `npm.cmd run test:ui` en una copia aislada actual: cinco
escenarios correctos, código 0; se preservaron las capturas históricas originales.
El nuevo escenario verifica programación real, aviso, marcado, persistencia al
recargar y ancho móvil. La migración 003 conserva datos ficticios y recupera un
evento pendiente después de reabrir SQLite, sin duplicar avisos.

Captura comparativa ejecutada con `scripts/capture-franshesco.mjs`: antes la ruta
de avisos responde 404; después responde 200 y devuelve dos avisos tras programar
y modificar. Medición de página 100/404: 302 SELECT antes, cuatro después,
excluyendo autenticación; no es una prueba de 400 conexiones simultáneas.
Metadatos y SHA-256: `docs/franshesco/evidencias/`. Verificación reproducible:
`node scripts/verify-franshesco.mjs`.

Build aislado sin `.env`: 266,99 kB JS. Build en raíz con el entorno local
development: 508,76 kB y advertencia de tamaño sin fallo. No se alteró `.env` ni
se ejecutaron pruebas contra la base de trabajo. No se acredita revisión humana,
cliente, despliegue ni ejecución remota de CI por estos resultados locales.

## Revisión posterior de imágenes de Franshesco

Se regeneraron las imágenes de código con notas de refactorización, principios y
patrones, líneas resaltadas y referencias de versión; se añadió el código real
Observer. Nueve fragmentos son transcripciones literales verificables.
Se ejecutaron los recorridos de captura en ambas versiones con Chrome, API y
SQLite en memoria: registro duplicado 409, creación programada 201, modificación
200; avisos 404 antes y 200 después con dos mensajes. También marcado como leído,
reintento con cero pendientes y vistas móviles. Se conservaron los formularios de
los compañeros y no se modificó código del producto en esta revisión.

Resultado gráfico: 33 capturas originales, nueve imágenes de código explicado y
14 láminas comparativas (56 PNG). Las láminas conservan sus capturas de origen y
las anotaciones se ubican fuera de la interfaz. Manifiestos por fase y
comparaciones_visuales.json con SHA-256; comprobación reproducible mediante
node scripts/verify-franshesco.mjs. Índice en
docs/latex/imagenes/franshesco/README.md. PDF individual recompilado y revisión
visual realizada sobre su renderizado. Los resultados 95/95 y 5/5 anteriores
corresponden a la implementación; no se atribuyen como una nueva ejecución aquí.

## Selección final de imágenes solicitada

La carpeta de Franshesco conserva 14 comparacion_visual_* con los mismos hashes
anteriores y contiene nueve comparacion_codigo_* nuevas: cada una reúne código
anterior y refactorizado con sus versiones y explicación del diseño. Los 42 PNG
individuales anteriores se apartaron a docs/franshesco/evidencias/archivo_png/ para
conservar su procedencia, sin mezclarlos con las láminas finales. Se actualizaron
las rutas de manifiestos e informe. El verificador compara archivos originales,
fragmentos literales de Git/árbol actual y hashes de las 14 visuales intactas.
No se modificó el código del producto ni se atribuye una nueva ejecución de la
suite backend a esta reorganización de documentación.

## Cierre de Franshesco — Punto final fran 1

18/11/2026, America/Lima. Se volvió a ejecutar la verificación sobre una copia
actual de la entrega, sin `.env` ni datos de trabajo. `npm.cmd run check`:
95/95 pruebas backend, cero fallos, TypeScript y Vite correctos, código 0.
`npm.cmd run test:ui`: cinco escenarios aprobados, código 0. Salidas preservadas
en `docs/franshesco/evidencias/validacion_*_entrega.txt` y resumen estructurado
en `validacion_entrega.json`. Las advertencias de color del navegador no cambian
el resultado de salida.

Se revisaron las 23 láminas contra código y manifiestos. Las 14 visuales permanecen
intactas y los 29 fragmentos literales de los manifiestos coinciden con la
referencia inicial o los archivos de entrega. El informe individual se reorganizó
por problema, solución, diseño y comprobación, con alcance parcial de HU-26 y
contribuciones de compañeros diferenciadas. Las imágenes conservan sus rótulos
históricos anteriores al commit; la entrega se identifica por el mensaje
`Punto final fran 1`. No se acredita revisión humana ni integración por PR.

## Sprint 2 de Brenda · 14/12/2026

Resultados locales en [despues](evidencias/sprint2/despues/) frente a [antes](evidencias/sprint2/antes/). El Laboratorio 10 corresponde a otro estado de la rama.

| Comando | Salida | Resultado |
|---|---|---|
| node --test tests/title.test.js | red.txt | 2 pasan y 3 fallan antes del cambio |
| node --test tests/title.test.js tests/participation.test.js | green.txt | 10 unitarias aprobadas |
| npm.cmd test | node.txt | 106/106 frente a 96/96 |
| npm.cmd run build | build.txt | TypeScript y Vite correctos |
| npm.cmd run test:ui | ui.txt | 16/16 frente a 14/14 en Chrome |
| pdflatex "-output-directory=.verification/sprint2" -interaction=nonstopmode -halt-on-error docs/latex/sprint2-brenda.tex | [PDF](latex/sprint2-brenda.pdf) | 2 páginas según pdfinfo, copiado desde el directorio de salida |

Crear el directorio de salida antes de compilar. MiKTeX necesitó acceso al perfil y la ruta entre comillas. Node local 24.12.0 inferior al mínimo 24.16.0, dependencias existentes. Datos ficticios y bases aisladas. Tras los casos se detuvo el proceso del servidor E2E que quedó abierto en Windows y Playwright terminó con código 0. Capturas automáticas en .verification/screenshots para preservar evidencias previas. El escenario AD-7 intercepta permisos del cliente y listado. CP-01 y CP-02 son simulaciones locales. Sin ejecución remota de CI ni revisión humana. Véase el [guion](GUION_SPRINT2_BRENDA.md).

## Interfaces y AD-74 · 14/12/2026 · ejecución posterior a la auditoría

[Salidas y capturas](evidencias/sprint2/interfaces/) · [Matriz unitaria](MATRIZ_UNITARIAS_SPRINT2.md) · [Auditoría completa](AUDITORIA_INTERFACES_SPRINT2.md). Se conservan antes/ y despues/ sin alterar. Los comandos se ejecutan desde la raíz con dependencias existentes. SQLite aislada y datos sintéticos para integración. Las unitarias no inician servidores, motor SQL ni navegador.

| Control local | Resultado y archivo |
|---|---|
| node --test tests/organization.test.js, tres momentos | red.txt, 1/2 aprobado. green.txt y refactor.txt, 2/2 aprobados. La ruta absoluta de la traza roja se redujo al nombre relativo. Se preservó el original fuera de Git. |
| npm.cmd run test con Node 24.12.0 | local-test.txt, 152/152 provisionales por incompatibilidad. |
| node --test tests/organization.test.js tests/participation.test.js tests/participationApi.test.js tests/trainingViews.test.js tests/title.test.js | unit.txt, 56/56 con 24.16.0. Conteo adicional mediante instrumentación temporal de assert/strict en ejecución secuencial, aserciones.txt. Se registraron 59 llamadas, incluyendo las cuatro del caso de identificadores inválidos. |
| npm.cmd run build con 24.16.0 | build.txt, TypeScript y Vite correctos. |
| npm.cmd run check con CI=true y 24.16.0 | check.txt, 152 aprobadas, cero fallidas u omitidas y compilación correcta. Incluye npm run test. |
| npm.cmd run test:ui con 24.16.0, Chrome local y SPRINT2_EVIDENCE=1 | ui.txt, 21/21 aprobadas. Cinco capturas ad64.png a ad72.png tomadas por los escenarios nuevos. AD-68 con servicio real local, las otras cuatro con rutas simuladas. |
| Revisión de dist/assets y comparación de nombres de casos | verificacion.txt, sin marcadores comprobados del prototipo ni fixtures. Permanecen los 96 Node y 14 escenarios de la línea base, y los 16 escenarios del corte anterior. |
| pdflatex y pdfinfo | 11 páginas, 20 secciones, carátula, escudo, cinco capturas, código y diagrama. Sin desbordes en la compilación final. Revisión de páginas renderizadas con pdftoppm. |

La primera ejecución de las unitarias HTTP detectó una ruta TypeScript sin extensión. Se corrigieron las importaciones ejecutadas directamente por Node. En Windows, el filtro de pruebas con barras verticales se pasó directamente a la CLI de Playwright al fallar su interpretación por npm.cmd. La corrida completa final usa npm.cmd run test:ui sin filtros.

La auditoría de cierre del servidor registró acceso denegado a taskkill en el entorno restringido. El mismo control fuera de esa restricción pasó dos escenarios y cerró el servidor automáticamente. La ejecución completa actual finalizó con código cero y puerto 3101 libre. Se conserva scripts/serve-e2e.js sin cambios.

### Node en Windows x64

El proyecto exige >=24.16.0 y <25. La versión del sistema sigue en 24.12.0. Se verificó el ejecutable portátil oficial 24.16.0 con la suma SHA-256 de la distribución. Para usarlo en esta copia local, en una terminal PowerShell nueva desde la raíz:

    $env:Path=(Resolve-Path .verification/node2416).Path+';'+$env:Path
    node -v
    npm.cmd run check
    npm.cmd run test:ui

Para actualizar Windows de forma permanente, cerrar procesos de Node y descargar el instalador Windows x64 node-v24.16.0-x64.msi desde el [archivo oficial](https://nodejs.org/en/download/archive/v24.16.0). Comprobar la firma del instalador y su hash contra SHASUMS256.txt de la misma distribución. Ejecutar el asistente con la opción de PATH, cerrar y volver a abrir VS Code y PowerShell. Verificar Get-Command node -All, node -v y npm.cmd -v en una terminal sin la ruta portátil. En el repositorio ejecutar npm.cmd ci, npm.cmd run check y npm.cmd run test:ui. La instalación limpia y GitHub Actions remotos no se ejecutaron en esta verificación.

### Informe individual desde la raíz

    New-Item -ItemType Directory -Force .verification/informe14
    pdflatex "-output-directory=.verification/informe14" -interaction=nonstopmode -halt-on-error docs/latex/sprint2-brenda.tex
    pdfinfo .verification/informe14/sprint2-brenda.pdf

Repetir pdflatex para actualizar los marcadores. Copiar el PDF verificado a docs/latex/sprint2-brenda.pdf. El informe se apoya en el escudo original, las capturas y los archivos TypeScript reales del repositorio.

## Sprint 2 de Adel — 13 de diciembre de 2026, America/Lima

Base99736e7; rama feature/adel-refactor-backend. Todas las pruebas usan datos
ficticios y bases aisladas (memoria o temporales en .verification), nunca la base
de trabajo. No se aplicó db:migrate sobre esa base ni se leyó .env.

| Comando real | Inicial | Final | Evidencia bajo docs/evidencias/sprint2/adel/ |
|---|---|---|---|
| npm.cmd test |96 aprobadas,0 fallos, exit 0 |133 aprobadas,0 fallos,0 omitidas dentro de check | inicial-test.txt/estado; final-check.txt/estado |
| npm.cmd run build |Aprobado, exit 0 |Aprobado TypeScript/Vite dentro de check, exit 0 | inicial-build.txt/estado; final-check.txt |
| npm.cmd run test:ui |14 aprobadas, exit 0 en reintento |14 aprobadas, exit 0 | inicial-ui-reintento.txt/estado; final-ui.txt/estado |
| npm.cmd run check |Inicial test/build por separado |133+build, exit 0 | final-check.txt/estado |
| node --test tests/commercial.test.js |RED: 404, esperado 201, exit 1 |11 aprobadas, exit 0 | catalogos-red.txt; catalogos-green.txt |
| node --test instructores/cupos |RED de instructor: 404, exit 1 |17 nuevas +9Fran=26 aprobadas en revisión, exit 0 | tdd-instructor-red/green; instructores-cupos-revision.txt |
| node --test tests/sprint2-sessions.test.js |RED: 404, esperado 201, exit 1 |5 aprobadas, exit 0 | tdd-sesiones-red/green.txt |
| node --test sesiones-reglas/estados/migraciones |No existían |4 aprobadas, exit 0 | sesiones-estados-migraciones.txt |
| Verificador de informe/copias/fragmentos |No existía informe individual |Fuentes verificadas, exit 0; no compilación | verificacion-informe-fuentes.txt |

Se añadieron37 pruebas conservando las96previas:17 instructores/cupos,
11 comerciales y9 sesiones/reglas/estados/migraciones. Las reglas unitarias aíslan
capacidad, calendario/horarios, normalización comercial y revocación durante hash.
CP03 verifica asignación real por API. CP04 ejecuta puerto y SQL, incluso dos
workers/conexiones independientes compitiendo por último cupo; solo uno escribe.
Las etiquetas201/409 del ensayo concurrente NO son respuestas HTTP: la API HU06
corresponde a Franshesco y sigue pendiente. No se reclama cobertura completa.

Se comprobaron FK, unicidad, preservación003→006, reapertura idempotente, relaciones,
permisos/CSRF y rollback de escritura+auditoría. La matriz previa25 pares de
estados y los casos UI de instructores inactivos permanecen intactos.

Incidencias conservadas: primer intento de UI completó14 comprobaciones pero no terminó;
se interrumpió con salida1. Reintento fuera aislamiento14 pass17.7 s/exit 0;
finalUI14 pass17.0 s/exit 0. Esos tiempos son del runner, no latencias del producto.
Primer check intermedio falló1/131 por no existir enrollments en el esquema
histórico del ensayo003. Se corrigieron lecturas explícitas de ausencia de
nuevas tablas, sin modificar pruebasFran ni ocultar otros errores. Salida
regresion-primer-intento.txt/estado. RevisiónIA encontró perfil instructor no
consultable y total del panel constante; ambas correcciones tienen dos pruebas.
Revisión independiente revalidó esos hallazgos, sin sustituir revisión humana.

Capturas inicial/final reales en imagenes/; originales v1 restauradas byte a byte
desde99736e7, manifiestos capturas-inicial/final.json. No se inventaron capturas.
TDD documenta RED→GREEN real de tres rutas faltantes; no se simula un REFACTOR
separado ni se atribuye TDD al trabajo previo. La primera regresión y losRED
confirman códigos de salida distintos de cero al fallar.

ci.yml conservado:Node24, npm ci, npm run check; incluye tests/*.test.js y build,
pero NO Playwright. Nota para Franshesco:coordinar incorporación del navegador
y npm run test:ui en CI; no se sobrescribió su workflow ni se envió mensaje externo.
No se publicó la rama ni se ejecutó Actions remoto. Sin nuevas dependencias,
package.json y lockfile conservados; npm ci no se repitió innecesariamente sobre
node_modules existente. No se acredita una instalación limpia nueva en CI.

Sin pdflatex/xelatex/latexmk ni Poppler disponibles en el entorno consultado;
informe autónomo Overleaf con231446 confirmado por usuario, sin PDF nuevo ni
revisión visualPDF atribuida. Verificación de fuentes no equivale a compilación.
[Resultados y límites completos](evidencias/sprint2/adel/RESULTADOS_FINALES.md),
[contratos](CONTRATOS_API_ADEL_SPRINT2.md) e
[informe](latex/sprint2_adel/README.md). Revisión humana, reglas provisionales e
integración a main continúan pendientes según DoD.

## Frontend de marcas, campañas y sesiones

Verificación del 18/12/2026 en `feature/daniela-refactor-capacitaciones` con Node 24, Chrome y esquemas PostgreSQL aislados, usando datos ficticios.

- `node --test --test-concurrency=1 tests/commercial.test.js tests/sprint2-sessions.test.js tests/sprint2-session-rules.test.js` aprobó 18 pruebas.
- La suite de navegador `tests/ui.spec.ts` aprobó 21 pruebas. Los cuatro nuevos escenarios cubren marcas, campañas, sesiones y permisos. Se usó el procedimiento aislado para Windows: Express en un puerto temporal, Playwright apuntando al servidor iniciado por la prueba y cierre del servidor con eliminación del esquema en `finally`. No se depende del cierre automático de `webServer`.
- `npm.cmd run typecheck`, `npm.cmd run build` y `git diff --check` aprobaron.

La edición y el borrado de campañas o sesiones quedan fuera de la interfaz porque las rutas activas carecen de esas operaciones.

## Auditoría frontend de Daniela

La [matriz de auditoría](AUDITORIA_FRONTEND_DANIELA_SPRINT2.md) relaciona las siete historias con criterios, implementación y pruebas. La corrida focal de `node --test tests/frontend-forms.test.js` aprobó los 10 casos de instructores, capacitación, catálogos, fechas y sesiones.

La primera corrida de `npm.cmd run check` obtuvo 158 aprobadas y tres fallos. Dos casos SQL se interrumpieron por timeout de conexión a PostgreSQL y un caso de cupos recibió HTTP 500 al actualizar la capacitación. El build del encadenamiento quedó sin ejecutar; el build independiente sí pasó. En la primera corrida aislada de Chrome pasaron 22 de 23 casos. El caso nuevo de HU-17 se detuvo durante el login del coordinador porque la API devolvió un error genérico, antes de abrir Instructores. No se atribuye a ese fallo de login una causa interna que el registro no identifica.

### Cierre para integración · 18/12/2026

Vite excluye `.verification` del watcher. Una prueba con un servidor Vite real y un archivo temporal bajo `.verification/browser-tmp` confirmó que el árbol no se vigila y que el archivo no generó eventos. `git check-ignore` confirmó la exclusión de los perfiles y resultados y `git ls-files -- .verification` no devolvió rutas.

Las capturas del panel que habían sustituido las imágenes históricas se respaldaron byte a byte como `docs/evidencias/sprint2-panel-escritorio-resguardo.png` y `docs/evidencias/sprint2-panel-movil-resguardo.png`. Las dos rutas `v1-*.png` se restauraron a sus versiones históricas. La prueba existente captura ahora en el directorio de resultados de Playwright.

La propuesta local de Daniela para el workflow utilizó PostgreSQL 17 con `pg_isready` y variables `PG_TEST_*`. Posteriormente, la rama remota de integración incorporó PostgreSQL 18.4, instalación de Chromium y ejecución automatizada de Playwright. Se conservará la configuración compartida del equipo, previa verificación y coordinación con Franshesco. Los resultados de GitHub Actions sobre la versión integrada permanecen pendientes. La verificación local en Windows utilizó el lanzador aislado.

Las dos capturas de resguardo se conservan exclusivamente en el entorno local y no forman parte de los archivos publicados en el repositorio.

`npm.cmd run check` aprobó **161 pruebas, cero fallos y cero omitidas**, seguido del build. El build independiente y `git diff --check` también aprobaron. La primera corrida de navegador de este cierre aprobó 23 de 24 casos. El caso HU-20 encontró dos elementos con rol `status` durante la recarga del vínculo. Se ajustó el localizador para identificar el aviso de asociación y la suite completa posterior aprobó **24 de 24 casos**.

| Vista revisada | Chrome 1440 × 900 | Chrome 390 × 844 |
|---|---|---|
| Marcas | [Escritorio](evidencias/sprint2-marcas-escritorio.png) | [Móvil](evidencias/sprint2-marcas-movil-390.png) |
| Campañas | [Escritorio](evidencias/sprint2-campanas-escritorio.png) | [Móvil](evidencias/sprint2-campanas-movil-390.png) |
| Instructores | [Escritorio](evidencias/sprint2-instructores-escritorio.png) | [Móvil](evidencias/sprint2-instructores-movil-390.png) |
| Sesiones | [Escritorio](evidencias/sprint2-sesiones-escritorio.png) | [Móvil](evidencias/sprint2-sesiones-movil-390.png) |

Las ocho capturas se inspeccionaron a partir de la ejecución real con registros ficticios. Las tablas anchas conservan desplazamiento horizontal dentro de su panel. La prueba verificó que la página no desborda el ancho del viewport. En Instructores, la evidencia visual se tomó con el permiso de administrador; la ausencia de la columna de correo para Coordinación se comprueba en el caso HU-17.

## Comprobación local de PostgreSQL del 18/12/2026

Consulta del usuario sobre el funcionamiento después del cambio de SQLite a
PostgreSQL. Entorno Windows, Node v24.18.0. Se inspeccionó la configuración
sin publicar contraseñas ni el contenido de `.env`.

El runtime importa `pg` en `server/db.js` y selecciona exclusivamente
`server/migrations/postgresql/`. El archivo histórico
`server/migrations/003_notifications.sql` conserva sintaxis SQLite y queda
fuera del directorio seleccionado. README, AGENTS.md, scripts locales y el
ejemplo de entorno conservan referencias históricas a otros motores.

| Comprobación ejecutada | Resultado observado |
|---|---|
| `npm.cmd run build` | Salida 0. TypeScript y Vite compilaron. Vite advirtió sobre un bundle superior a 500 kB. |
| Primer `npm.cmd test` | Salida 1. Faltaba el paquete `pg` en las dependencias instaladas. |
| `npm.cmd install --ignore-scripts --no-save --package-lock=false --no-audit --no-fund` | Salida 0. Se instalaron las dependencias declaradas para continuar el diagnóstico. |
| `npm.cmd start` después de instalar dependencias | Salida 1. `ECONNREFUSED 127.0.0.1:5432` antes de iniciar HTTP. |
| Segundo `npm.cmd test` | Salida 1. 124 pruebas, 26 aprobadas, 98 fallidas, cero omitidas. Las pruebas de integración encontraron `ECONNREFUSED 127.0.0.1:55432`. |
| Lectura de configuración efectiva con los mismos archivos de entorno del arranque | Conexión local al puerto 5432, base y esquema `paz_sur`, contraseña sin configurar. El `.env` conserva `DATABASE_PATH` y carece de variables de conexión PostgreSQL. |

La migración está implementada en el código. El funcionamiento integral queda
pendiente de una conexión PostgreSQL accesible, la aplicación de sus migraciones
y la verificación de los flujos sobre ese destino. Esta ejecución no pudo
comprobar migraciones aplicadas, persistencia, inicio de sesión ni transferencia
de datos históricos porque el servidor de base de datos rechazó la conexión.

## Preparación Render del 18/12/2026

AD-76 prepara `render.yaml` para un servicio Node que sirve Express y `dist/`
desde el mismo origen. Se seleccionó `free` como supuesto para la demostración.
Se ajustaron scripts npm, `.env.example`, instrucciones vigentes y el procedimiento
de despliegue. Se retiraron las entradas npm del helper histórico MariaDB.

| Comando ejecutado | Resultado observado |
|---|---|
| `npm.cmd run build` | Salida 0, TypeScript y Vite correctos. Permanece el aviso del bundle superior a 500 kB. |
| `node --test tests/dev-config.test.js` | Salida 0, siete aprobadas, cero fallos y cero omitidas. Comprueba precedencia de entorno, proxy, puerto y listeners comodín. |
| Comprobación directa de `.env.example` mediante `parseEnv` y `databaseConfig` | Salida 0. Puerto PostgreSQL local 5432, esquema `paz_sur`, TLS remoto verificado y entradas npm activas sin referencia a MariaDB. |
| `npm.cmd start` con los scripts actualizados | Salida 1, `ECONNREFUSED 127.0.0.1:5432`. El backend llega al conector PostgreSQL y falla antes de abrir HTTP. |
| `git diff --check` | Salida 0 tras los cambios. |

El Blueprint se contrastó con la referencia oficial de campos de Render.
Su validación mediante el servicio remoto queda pendiente del acceso a Render.
Se encontró su integración disponible para conectar desde esta sesión, sin una
conexión confirmada. La configuración privada de Supabase también queda pendiente.
El resultado anterior de la suite PostgreSQL completa permanece registrado en
el diagnóstico del mismo día. Estas pruebas de configuración y build tienen
alcance local. La guía de publicación está en
[DESPLIEGUE_RENDER.md](DESPLIEGUE_RENDER.md).

## Auditoría integral para Render y Supabase del 18/12/2026

Continuación de la preparación anterior, con la conexión real de Supabase ya
configurada por el usuario. Se fijó Node 24.18.0 mediante .nvmrc y CI.
Las escrituras de prueba usaron PostgreSQL 18.4 local en paz_sur_tests, puerto
55432, con esquemas generados por tests/database.js. La configuración privada
se conserva en .env.postgresql.test.local, ignorada por Git.

| Comprobación | Resultado final |
|---|---|
| Conexión real Supabase con DB_SSL_ROOT_CERT | Exit 0, TLS verificado, consultas de solo lectura. Dos migraciones, 16 tablas de aplicación más schema_migrations y cuatro cuentas con hash scrypt. |
| Primera suite completa | Exit 1, 144/149 aprobadas. Cinco fallos por SQL MariaDB en fixtures e importador. Se corrigieron y se conservaron las aserciones de integridad y rollback. |
| npm run check final | Exit 0, 154/154 pruebas aprobadas, cero fallos y cero omitidas, seguido de TypeScript/Vite correctos. |
| npm run test:ui | Exit 0, 14/14 casos Chrome aprobados en el reintento fuera del aislamiento de Windows. |
| npm ci --include=dev en carpeta aislada | Exit 0, 146 paquetes instalados desde package-lock.json. |
| npm run build tras instalación limpia | Exit 0, frontend de producción con bundle JS de 270.65 kB. |
| npm start con NODE_ENV=production y PORT asignado | Exit 0 en el ensayo aislado. Health, SPA, assets, login, panel, flags Secure/HttpOnly/SameSite, CSRF, alta/edición, reinicio con persistencia de sesión y capacitación, logout y revocación verificados. |
| Simulación Linux con migraciones LF y registros CRLF previos | Exit 0, arranque y flujos de producción completos. La prueba de regresión conserva el rechazo de cambios SQL reales. |
| Blueprint | Exit 0 frente al esquema JSON oficial descargado de https://render.com/schema/render.yaml.json, con Ajv 2020 y parser YAML en herramientas temporales ignoradas. |
| Workflow CI | YAML válido con PostgreSQL aislado, build y Chromium. Su resultado remoto se comprueba después del push. |
| Desarrollo local existente | GET /api/health de los puertos 3001 y 5173 devolvió 200 y motor postgresql al finalizar la reparación. |
| Git | fetch origin correcto. Revisión inicial de ocho commits pendientes, 304 objetos y 200 blobs de texto, sin coincidencias con valores privados locales ni patrones de tokens secretos o claves privadas. Se repite la revisión antes del push. |

Se detectó el bloqueo de checksums entre Windows CRLF y Git/Linux LF. Se
normalizan los nuevos checksums sobre LF y se aceptan checksums CRLF previos
para el mismo contenido, conservando el registro existente. .gitattributes
fija LF para SQL. Se añadió regresión específica de esa compatibilidad y del
rechazo de cambios SQL. La importación explícita ahora escribe SQL PostgreSQL
y ajusta las secuencias IDENTITY transaccionalmente. Se probaron conservación,
rollback y nuevas altas después de importar, exclusivamente con fuentes ficticias.

El intento inicial de npm ci sobre la carpeta en uso encontró EPERM por el
binario nativo de Vite abierto y dejó dependencias incompletas. Se restauraron
con npm install sin cambiar package.json ni lockfile por dependencias nuevas.
La instalación limpia definitiva se comprobó en .verification/render-clean-install.
Los dos endpoints de desarrollo volvieron a responder correctamente.

El primer ensayo UI ejecutó sus 14 casos pero se bloqueó al cerrar procesos
por las restricciones del entorno Windows y se interrumpió con exit 1. El
reintento fuera del aislamiento terminó con 14 aprobados y exit 0. Las capturas
históricas sobrescritas por la prueba original se recuperaron byte a byte desde
HEAD, pues estaban limpias al comenzar. Las nuevas capturas se guardan mediante
testInfo.outputPath dentro de .verification/playwright.

Los archivos locales de ejecución y salidas están en .verification, ignorados.
El build desde la raíz conserva el aviso de bundle mayor a 500 kB por el
NODE_ENV=development del .env local. La instalación limpia de producción,
que reproduce Render, produjo 270.65 kB y terminó correctamente.

La contraseña expuesta de demostración queda pendiente de rotación por el
propietario en el formulario de Usuarios. Las pruebas confirman cambio de hash,
revocación de sesiones y acceso con clave nueva en una base aislada. Esta tarea
preparó la publicación y mantiene la creación del servicio Render a cargo del
usuario. Procedimiento definitivo en [DESPLIEGUE_RENDER.md](DESPLIEGUE_RENDER.md).

La revisión previa a publicar también comprobó 434 archivos de texto del árbol
actual, sin hallazgos de los valores privados locales, tokens secretos o claves
privadas examinados. .env, supabase.crt, configuración de pruebas y artefactos
están ignorados. Los tres ensayos de rollback adaptados se repitieron después
del ajuste de legibilidad SQL y aprobaron con exit 0.

Primer commit de correcciones de producción, beb2100. El archivo previo
franshesco/SPRINT_2_GUIA_Y_CONTRATO.md se conserva como cambio de otro alcance
pendiente de versionar. La configuración y guía de Render se agrupan en un
segundo commit de despliegue.

## AD-73 · Regresión conjunta en feature/brenda-mayhuire · 18/12/2026

PostgreSQL 18.4 local, limitado a 127.0.0.1:55487, base paz_sur_tests y esquemas aleatorios de [tests/database.js](../tests/database.js). Sin tráfico de pruebas a Supabase. SQLite y MariaDB son antecedentes. Se utilizó una instancia temporal en .verification, sin instalar un servicio permanente. Para repetir, iniciar un PostgreSQL de pruebas, configurar PG_TEST_HOST, PG_TEST_PORT, PG_TEST_DATABASE, PG_TEST_USER y PG_TEST_PASSWORD según [la guía](SUPABASE_POSTGRESQL.md) y ejecutar en orden los controles siguientes.

| Control | Resultado local |
| --- | --- |
| npm ci --include=dev --no-audit | Primer intento bloqueado por red. Reintento correcto, 146 paquetes. npm advirtió EBADENGINE al usar Node 24.12.0 para instalar. Para ejecutar los controles se usó Node 24.16.0. CI fija 24.18.0 en .nvmrc. |
| npm run check | 213/213 aprobadas, sin omisiones ni cancelaciones. Incluye unitarias de validaciones y contratos con dobles, e integración de API, permisos, migraciones y persistencia PostgreSQL. El total de Node agrupa ambos tipos. TypeScript y Vite compilaron correctamente. |
| npm run build y npm run test:ui con PLAYWRIGHT_CHROMIUM=1 | Compilación correcta y 21/21 en Chromium, código 0. El primer servidor E2E requirió cierre manual en Windows después del último caso. Los escenarios simulados se detallan en [trazabilidad](TRAZABILIDAD.md). |
| YAML de CI | Análisis local del YAML y comprobación de eventos push y pull_request, puerto, base y secuencia de pasos. Sin ejecución remota de GitHub Actions. |
| XeLaTeX desde docs/latex | Una pasada de xelatex --disable-installer -interaction=nonstopmode -halt-on-error con salida temporal y main.tex generó 88 páginas. Quedan advertencias de referencias que requieren nuevas pasadas. |

Verificación automatizada y revisión técnica por IA. No acredita revisión humana, despliegue ni cierre de las historias.

Repetición local del 18/12/2026 con CI=true y PLAYWRIGHT_CHROMIUM=1 fuera del entorno restringido de Windows. npm run test:ui finalizó automáticamente con 21/21 aprobadas y código 0.


## Validacion integrada de Daniela - 19/12/2026

La rama temporal `integracion/daniela-sprint2-local` combina los cuatro commits de Daniela con la referencia `e97a370` de `origin/integracion/pruebas-equipo`. Se resolvieron nueve conflictos conservando las funcionalidades compartidas.

### Entorno de verificacion

- Windows, Node 24.18.0 y npm 11.16.0.
- PostgreSQL 19.0 local, base dedicada paz_sur_tests y esquemas aislados.
- Datos ficticios, sin ejecutar pruebas contra Supabase.
- Playwright con Chrome y resultados temporales en .verification.

### Resultados

| Control | Resultado |
|---|---|
| npm run check | 224/224 pruebas aprobadas en dos ejecuciones |
| TypeScript y Vite | Compilacion correcta |
| Primera regresion Playwright | 30/31 aprobadas |
| Correccion individual AD-70 | 1/1 aprobada |
| Regresion final Playwright | 31/31 aprobadas, codigo de salida 0 |

AD-70 presentaba una respuesta simulada de detalle sin la propiedad sessions. Se ajustaron exclusivamente los datos simulados para respetar el contrato del backend, conservando las aserciones originales y la logica de participacion.

Se recuperaron selectivamente las pruebas de rechazo de instructor inactivo mediante PUT y de integridad referencial del instructor en PostgreSQL.

Los resultados corresponden a la validacion automatizada local. No acreditan revision humana, despliegue, cierre en Jira ni ejecucion remota de GitHub Actions.

La CI compartida utiliza PostgreSQL 18.4. Su ejecucion remota queda pendiente, junto con la coordinacion de las mejoras adicionales del importador y el control de concurrencia de estados.
## PostgreSQL / Supabase — verificación local del17/12/2026

El cambio de motor preserva las intenciones de las pruebas anteriores y adapta
SQL, migraciones y transacciones al motor real. Se añadieron comprobaciones de
TLS/precedencia de DATABASE_URL, esquema privado/RLS y alta inicial de administrador.

| Control | Resultado real | Evidencia en docs/evidencias/postgresql |
|---|---|---|
| npm.cmd run check |153 aprobadas,0 fallos,0 omitidas; TypeScript/Vite correctos;exit0 | final-check-first.txt y estado |
| npm.cmd run test:ui |14 aprobadas en Chrome;exit0 | final-ui.txt y estado |
| Grupo usuarios/auth/core |31 aprobadas;exit0 | identity-core-check.txt |
| Grupo catálogos/cupos |19 aprobadas;exit0 | domain-first.txt |
| Grupo administrador/migraciones |14 aprobadas;exit0 | admin-migrations-first.txt |

Entorno:PostgreSQL17.12 real en127.0.0.1:55432; esquemas ficticios de una base
paz_sur_tests separada. Ningún control usa el proyecto Supabase o datos de Paz Sur.
Las capturas nuevas están en imagenes/ y las históricas se conservaron intactas.
Los tiempos indicados son del runner, no latencia de aplicación.

Casos adicionales: rollback después deawait, dos transacciones con clientes
independientes, dos desactivaciones de administradores, doble reintento de outbox,
último cupo concurrente, FK/CHECK, preservación/reapertura, checksum, rollback de
DDL, parámetros SQL y secuencias al importar. db:admin se probó con datos ficticios:
login y acceso a usuarios/roles, errores de validación y dos altas paralelas con
una sola cuenta resultante. No se creó un administrador real sin sus datos.

El workflow configura PostgreSQL17.12, npmci, check e instalación/ejecución de
Chrome/Playwright, con artefactos. No hay una ejecución remota nueva acreditada;
registrar runURL/commit/revisor al publicarse con autorización. Guía:
[PRUEBAS_INTEGRACION_CONTINUA.md](PRUEBAS_INTEGRACION_CONTINUA.md).

## Sprint 2 integrado — 19/12/2026

Base real PostgreSQL 17.12, base dedicada `paz_sur_tests`, esquemas aleatorios y datos ficticios. Se conservó la línea base de 153 pruebas/build aprobados antes de las nuevas rutas.

| Comando | Resultado ejecutado | Evidencia |
| --- | --- | --- |
| `npm.cmd run check` | 167/167 backend, 0 fallos, 0 omitidas, TypeScript/Vite correcto; salida 0 | `evidencias/cierre-sprint2/check-final.txt` y estado |
| Focal backend participación + regresión | 38/38; salida 0 | `evidencias/cierre-sprint2/backend-participacion.txt` |
| `npm.cmd run test:ui` | 21/21 navegador real; salida 0 | `evidencias/cierre-sprint2/ui-final.txt` y estado |

Se añadieron 13 casos backend de participación y uno de diagnóstico de base; el navegador incorpora seis casos de personas/catálogos y un flujo completo de inscripción/sesión/asistencia con tres roles. Se conservaron las 14 regresiones de interfaz anteriores.

El primer ensayo focal falló al buscar/seleccionar por nombre completo. La búsqueda SQL se amplió con nombre y apellido parametrizados y los selectores recibieron etiquetas accesibles explícitas. El primer ensayo general detectó codificación dañada en etiquetas de personas; se corrigió el archivo UTF-8 y se repitió. Los intentos están en `participation-ui-first.txt` y `ui-intermedio.txt`; este último se interrumpió tras detectar los problemas y no representa un resultado completo de 21 casos. El cierre del servidor E2E requirió ejecución fuera del aislamiento de procesos de Windows. Los avisos NO_COLOR/FORCE_COLOR son del entorno; el código de salida final fue cero.

La revisión técnica por IA corrigió botones de paginación que podían enviar el formulario y la opción de limpiar una marca sin endpoint de borrado. La inspección visual posterior revisa las capturas reales; no sustituye revisión humana. Las imágenes históricas `v1-escritorio.png` y `v1-movil.png` se restauraron byte a byte y las nuevas se guardaron en `evidencias/cierre-sprint2/`.

Pendientes externos: conectar y verificar el proyecto Supabase creado por el equipo, crear el administrador real con datos privados, registrar un run remoto del SHA revisado y completar revisión humana/integración autorizada. [Entrega](CIERRE_SPRINT_2.md), [API](API_PARTICIPACION.md).

## 22/12/2026 · Reproducción local de la ejecución #37

Base local `dbe84ce` en `feature/brenda-mayhuire`. Windows, Node 24.12.0, PostgreSQL 18.4 y Chromium de Playwright. La referencia a Actions procede del reporte del equipo. No se consultó el log remoto.

Se inicializó un clúster nuevo en loopback, puerto 55537, con autenticación SCRAM y base exclusiva `paz_sur_tests`. [La fixture](../tests/database.js) crea esquemas aleatorios por prueba o servidor E2E. Se usaron datos ficticios, sin Supabase ni base compartida. Para repetir, configurar las variables PG_TEST de una instancia dedicada según [la guía](SUPABASE_POSTGRESQL.md), definir `PLAYWRIGHT_CHROMIUM=1` y ejecutar `npm.cmd run check` seguido de `npm.cmd run test:ui`. Playwright sirve el contenido compilado en dist.

**Antes.** `npm.cmd run build` correcto. `npm.cmd run test:ui` sobre la compilación inicial terminó con código 1, 32 aprobadas y 6 fallidas de 38. Las líneas corresponden al commit inicial.

| Caso | Causa reproducida | Corrección y verificación |
| --- | --- | --- |
| participation-ui.spec.ts L21 | El campo de sesión aún no existía y su etiqueta era distinta. | Abrir Nueva sesión y completar Título de la sesión. Se conserva la recarga, el cupo y la asistencia por rol. |
| sprint2-ui.spec.ts L53, HU-17 | El formulario estaba en línea y faltaba búsqueda. | Reutilizar Modal, incorporar búsqueda paginada y comprobar correo, edición, desactivación y rol por API. |
| L86, HU-17 | Mismo bloqueo inicial. El error aparecía fuera del editor y el correo duplicado carecía de descripción y foco. | Mostrar el 503 en el diálogo y asociar el 409 al campo, conservando borrador y reintento real. |
| L110, HU-06 | Dos montajes de ParticipantsPage producían dos botones de alta. | Un único montaje, sin elegir arbitrariamente una coincidencia. |
| L134, HU-20 | Se esperaba Registrar marca en lugar de Nueva marca. Faltaba asociar el error de duplicado al nombre. | Comprobar la descripción accesible, la asociación confirmada y el histórico tras desactivar. |
| L173, HU-21 | Se esperaba Registrar campaña en lugar de Nueva campaña. El período invertido solo generaba una alerta general. | Asociar el error a la fecha final y verificar campaña de un día, vínculo persistido y ancho móvil. |

Se modificaron `src/App.tsx`, `src/Instructors.tsx`, `src/Catalogs.tsx`, `src/CatalogTrainings.tsx`, `tests/participation-ui.spec.ts`, `tests/sprint2-ui.spec.ts` y `tests/ui.spec.ts`. Se ajustaron los nombres exactos a la vista activa y se añadió la comprobación de selección antes de confirmar el vínculo en las dos suites. No se cambiaron permisos, servicios, SQL, tiempos de espera ni configuración de CI.

**Verificaciones intermedias.** `npm.cmd run test` aprobó 242/242. La primera repetición de UI alcanzó 36/38. El selector de contraseña aún esperaba un asterisco en instructores. Se corrigió la etiqueta exacta y se completó la especialidad obligatoria, verificando su conservación. En una ejecución focal de sprint2-ui, 5/6 pasaron. El aviso de éxito coincidía con el estado de carga. Se exigieron el texto exacto y la visibilidad del aviso. La repetición focal con `npm.cmd run test:ui -- --config=.verification/focus37.ts sprint2-ui.spec.ts` pasó 6/6 en un segundo servidor temporal aislado. Este subconjunto incluye permisos y excluye el caso de asistencia.

**Controles posteriores.** `npm.cmd run check` terminó con código 0, 242 aprobadas, cero omitidas, TypeScript y Vite correctos. Se verificó la compilación de las fuentes desde `docs/latex` con `pdflatex --disable-installer -interaction=nonstopmode -halt-on-error --output-directory=../../.verification/tex37 main.tex` (una pasada, salida 0). Las capturas generadas se guardaron localmente en `.verification/screens37` y se conservaron las históricas versionadas.

**Resultado final.** `npm.cmd run test:ui` con la configuración del repositorio terminó con código 0, **38/38 aprobadas** frente a 32/38 inicialmente. `git diff --check` sin errores. Instancia PostgreSQL temporal detenida. Registro local en `.verification/before37.log`, `.verification/check37.log` y `.verification/final37.log`. Documentación actualizada en PRUEBAS, TRAZABILIDAD, DECISIONES_TECNICAS, el capítulo 08 de LaTeX y la bitácora. Verificación automatizada y revisión técnica local por IA. Sin revisión humana ni nueva ejecución remota.

## 22/12/2026 · AD-74, menús de participación del Sprint 2

Rama `feature/brenda-mayhuire`, árbol inicialmente limpio. Tras `git fetch origin`, `git merge --ff-only origin/integracion/pruebas-equipo` avanzó c3e9b9e a 75b63bf, sin diferencias de archivos ni commit nuevo. Se conservaron los cinco stashes. El antecedente de 242 pruebas Node y 38 de navegador corresponde al registro anterior. El diagnóstico de esta intervención se reprodujo con pruebas nuevas.

### Entorno y reproducción

Windows, Chromium Playwright y PostgreSQL 18.4 temporal en 127.0.0.1:55574, base exclusiva paz_sur_tests con datos ficticios y esquemas independientes de [tests/database.js](../tests/database.js). Sin acceso a Supabase. Instancia detenida al finalizar. Para repetir usar PG_TEST_* de una instancia aislada según [la guía](SUPABASE_POSTGRESQL.md), Node 24.16 y PLAYWRIGHT_CHROMIUM=1. Nunca utilizar credenciales de trabajo para estas pruebas. Playwright sirve dist. Compilar antes de verificar cada cambio de React.

| Fase | Ejecución local | Resultado |
| --- | --- | --- |
| Instalación | `npm.cmd ci --prefer-offline --no-audit` | Código 0, 146 paquetes. npm.cmd informó EBADENGINE por el Node 24.12.0 de su instalación frente a >=24.16.0 <25. Se priorizó el binario local v24.16.0 en PATH para los comandos node. La segunda instalación también advirtió sobre el lanzador npm. |
| RED cliente | `node --test tests/participationApi.test.js` | 12 aprobadas y 3 fallidas. Se rechazaba la respuesta compacta sin comprobar el cambio y una baja bloqueaba el alta posterior. |
| RED real | `npm.cmd run build` y `npm.cmd run test:ui -- participation-ui.spec.ts -g "menú real"` | Compilación correcta. 0/3 antes de la corrección. Inscripciones y Asistencia solicitaban GET /trainings/:id/enrollments y Mis inscripciones GET /enrollments. Las tres rutas de lectura fallaban. |
| GREEN | Mismos comandos focales | 15/15 de cliente. Dos iteraciones 2/3 en navegador por ambigüedad entre el estado y la opción Sin marca. Se comprobó la columna de marca registrada de la persona. 3/3 reales al repetir. |
| REFACTOR | `node --test tests/participationApi.test.js tests/attendanceResponse.test.js` | 22/22 tras extraer la comprobación de respuesta completa, compartir acciones y mantener la validación del contrato con IDs. Se corrigieron dos errores de tipos de solo lectura y de estado antes de compilar. |
| Frontend focal | `node --test tests/organization.test.js tests/participation-forms.test.js tests/trainingViews.test.js tests/attendanceResponse.test.js tests/participationApi.test.js` | 61/61 puras y con fetch simulado. Incluidas en Node. |
| Regresión | `npm.cmd run check` | Código 0, 249/249 Node incluyendo HTTP y PostgreSQL, cero omitidas. TypeScript y Vite correctos. |
| Navegador | `npm.cmd run test:ui` | Código 0, 42/42. Repetición 42/42 tras añadir aserciones de duplicado 409 y actualización de horario. |
| Documentación | `pdflatex --disable-installer -interaction=nonstopmode -halt-on-error --output-directory=.verification/tex74 docs/latex/sprint2-brenda.tex` desde la raíz y `pdflatex --disable-installer -interaction=nonstopmode -halt-on-error --output-directory=../../.verification/tex74 main.tex` desde docs/latex | Una pasada por documento, ambas código 0, 14 y 94 páginas respectivamente. Se mantuvieron los PDF históricos. |

**Resultado agregado.** 291 casos frente a 280 históricos. Se agregaron siete casos de cliente, tres escenarios Playwright reales y uno simulado. Los subconjuntos y repeticiones no se vuelven a sumar. La suite general incluye pruebas simuladas y de integración.

### Evidencias y límites

- [Pruebas reales de menú](../tests/participation-ui.spec.ts) sin interceptar las API. [AD-66](evidencias/sprint2/menus-20261222/AD-66.png) comprueba cupo, duplicado 409, cancelación y reactivación con el mismo ID. [AD-72](evidencias/sprint2/menus-20261222/AD-72.png) comprueba sin marca, presente, ausente y tardanza con lectura desde otra cuenta. [AD-70](evidencias/sprint2/menus-20261222/AD-70.png) comprueba horario actualizado de 11:00 a 12:30 tras recarga, detalle propio y 404 ajeno. Las capturas anteriores del equipo se preservaron.
- [Escenarios controlados](../tests/participationScenarios.ts) ejercitan trabajadores, conflictos y lotes, estado cancelado, página vacía, paginación y reintento. El caso de instructor usa autenticación y detalle reales. [security.test.js](../tests/security.test.js) verifica que el instructor no recibe el detalle de un curso ajeno. Las respuestas sintéticas de cancelación no acreditan historial completo.
- Registros locales ignorados en `.verification/` con nombres unitred74.log, red74.log, unitgreen74.log, green374.log, refactor74.log, unit74.log, check74.log y uifinal74.log. [Contratos y bloqueos](AUDITORIA_INTERFACES_SPRINT2.md), [trazabilidad](TRAZABILIDAD.md) y [matriz](MATRIZ_UNITARIAS_SPRINT2.md). Pendientes AD-63 y AD-69, revisión humana y CI del cambio. No se cerraron tareas en Jira.


## 22/12/2026 · Sprint 3 · Brenda · AD-9, AD-10, AD-12, AD-18 y AD-46

Base local exclusiva paz_sur_tests en 127.0.0.1 puerto 55489, clúster temporal y esquemas de prueba. Solo datos ficticios. Instancia detenida al finalizar. Para reproducir usar PG_TEST_* de una instancia aislada según [PostgreSQL](SUPABASE_POSTGRESQL.md), compilar antes de Playwright y seleccionar Chromium con PLAYWRIGHT_CHROMIUM=1.

| Comando | Resultado observado |
|---|---|
| npm ci | 146 paquetes instalados. EBADENGINE con Node 24.12.0, inferior al mínimo 24.16.0. |
| node --test tests/results.test.js | RED por módulo ausente, GREEN 5, RED 5/6 por ID cero, GREEN y REFACTOR 6/6. |
| npm run check | Node 24.12.0, 255/255, sin omisiones, TypeScript y Vite correctos. |
| npm run test:ui | 46/46 con Chromium. En la primera ejecución se cerró manualmente serve-e2e tras los casos. Repetición con Node 24.16.0, 46/46 y salida automática 0, incluido 404 real a 360 px y rechazo de contenido PDF inválido. |
| npm run build | Node 24.16.0, correcto tras ajustar la presentación de Avisos. |
| npm run test:ui -- --grep "AD-46\|Fran: programar" | 2/2 tras el ajuste, incluida lectura real y móvil. Usar la barra vertical sin escape en el shell. |
| npm run test:ui -- tests/results-ui.spec.ts | 4/4 sobre la compilación final, con captura tras cargar la bandeja. |
| pdflatex -disable-installer -interaction=nonstopmode -halt-on-error '--output-directory=.verification/s3' docs/latex/sprint3-brenda.tex | Desde la raíz con carpeta de salida creada. MiKTeX generó 8 páginas tras corregir las comillas de la ruta. PDF copiado a [informe](latex/sprint3-brenda.pdf), texto comprobado con pdftotext. |

Se conservaron los 249 casos Node y 42 de navegador anteriores. Las repeticiones focales no se suman al total. Las ocho capturas históricas regeneradas por las pruebas se devolvieron a su estado inicial. Registros locales ignorados en .verification/s3 (check.log, ui.log, finalui.log, alerts.log y sprint3.log). [Capturas](evidencias/sprint3/brenda) · [Matriz TDD](MATRIZ_UNITARIAS_SPRINT3_BRENDA.md).

La sesión, la inscripción y la agenda usan Express y PostgreSQL reales de prueba. Los éxitos de evaluación, emisión y descarga, el 403 nuevo y la cancelación de agenda se simulan en Playwright. La descarga verifica evento y nombre con bytes de prueba, sin acreditar legibilidad, autorización ni persistencia del documento. Pendientes contratos con Franshesco, CI remota y revisión humana.

## Sprint 3 de Franshesco — 22/12/2026

Rama real `dev/franshesco`. Node 24.18.0, npm 11.16.0, PostgreSQL 18.4
local de pruebas. Instancia desechable en `.verification/sprint3-postgresql`,
escuchando exclusivamente en `127.0.0.1:55433`, base `paz_sur_tests`.
Los comandos usaron `PG_TEST_PORT=55433` y su credencial ficticia local en el
entorno. Cada fixture crea y limpia un esquema aleatorio aislado. No se modificó
`.env`, la base de trabajo ni Supabase.

| Comando o comprobación ejecutada | Resultado observado |
|---|---|
| `npm.cmd run check` | **164 pruebas backend aprobadas**, 0 fallidas/omitidas; TypeScript y build aprobados; exit 0. Log `.verification/sprint3-check-final.txt`. |
| `node --test --test-concurrency=1 tests/sprint3-learning.test.js` | **10 casos Sprint 3 aprobados**: permisos, pendientes/ceros, validaciones, cupos, asistencia atómica, FK cruzadas, elegibilidad, concurrencia, rollback, PDF y alertas. |
| `PLAYWRIGHT_CHROMIUM=1 npm.cmd run test:ui` (variable establecida en PowerShell) | **15 casos de interfaz aprobados**, 27,0 s. Incluye inscripción, sesión, asistencia, evaluación, emisión y descarga PDF por la UI. Log `.verification/sprint3-ui-final.txt`. |
| `npx.cmd playwright test --grep Sprint3` | Repetición acotada aprobada del flujo y captura móvil, esperando la transición del menú; sin desbordamiento de documento ni recorte del título. |
| `node .verification/sprint3/render-pdf.mjs` | Una página; extracción correcta de María/Ángeles/Muñoz/Ñúñez, nota y asistencia. PNG revisado visualmente con nombres de hasta 80 caracteres por campo y título de hasta 160, sin solapamientos ni recortes. |
| `node .verification/sprint3/smoke-production.mjs` | Proceso real `server/index.js`, `NODE_ENV=production`, esquema ficticio y puerto 3103: migración, arranque, recordatorio al iniciar sin navegador, health, HTML y JS correctos. Exit 0; log `.verification/sprint3-production-smoke.txt`. |
| Coherencia manifiesto/lockfile y `git diff --check` | Dependencias coherentes; sin errores de espacios del diff final. |
| `npm.cmd run verify:deployment` contra el Render facilitado | Health responde, pero se rechaza la versión anterior: «Render todavía no está ejecutando el incremento del Sprint 3». Resultado esperado antes de publicar cambios; **no acredita un despliegue nuevo**. |
| Disponibilidad de `latexmk` / `pdflatex` | No encontrados en PATH. Fuentes actualizadas; no se afirma PDF del informe compilado. |

Los logs, datos y herramientas auxiliares permanecen ignorados en `.verification`.
PDF.js y canvas se instalaron temporalmente allí para inspeccionar el PDF; no
son dependencias de producción. PDFKit 0.21.0 sí figura en el manifiesto y lockfile.

### Fallos iniciales y correcciones

La primera suite detectó dos incompatibilidades en fixtures históricos: semilla
vigente contra esquema 001 y comparación de una importación sin columnas
aditivas. Se construyó el fixture con el esquema de su época, comprobando
001→002 antes de añadir 003. Se conservó la comparación exacta de datos
importados incluyendo los valores predeterminados nuevos. Los 13 casos de
eventos/importación repitieron aprobados y la suite final de 164 pasó completa.

Chrome no respondió inicialmente. Chromium disponible era revisión 1248 y
Playwright requería 1254. Se instaló la requerida y ejecutó fuera del sandbox
con datos ficticios. La primera ejecución efectiva aprobó los 14 casos previos
y detectó un localizador del nuevo test: el texto de etiqueta exacto del select
incluía sus opciones. Se usó rol combobox y nombre accesible; los 15 casos
pasaron. La captura móvil se repitió esperando la transición de la barra lateral
y verificando que el título cabía completo. No se añadieron retries automáticos.

El build conserva un aviso de tamaño del chunk principal (aproximadamente
529 kB minificado), sin impedir la compilación. PowerShell registra como
NativeCommandError algunos avisos enviados a stderr pese al exit 0; aquí se
distinguen avisos de fallos reales.

La comprobación remota inicial de versión terminó con una excepción y un error
de cierre de handles de Node en Windows. El verificador ahora captura errores,
informa el mensaje y devuelve código distinto de cero; su ruta satisfactoria
se comprobó en el ensayo aislado de producción.

### Límites y continuidad

No se hicieron commit, push, cambios en Render ni ensayos con datos productivos.
Se consultó health de la publicación anterior, informada por el usuario; no se
acreditan Actions ni publicación remota de este incremento. Revisión humana,
validación de reglas, respaldo antes de migrar Supabase y comprobación del nuevo
commit desplegado siguen `docs/franshesco/SPRINT_3_ENTREGA.md`. Las alertas son
internas, con ventana propuesta de 24 h; no se procesan durante suspensión de
Render Free. Se conserva intacta la guía no rastreada del Sprint 2.

Para compilar el informe con LaTeX: desde `docs/latex`, ejecutar
`latexmk -pdf -interaction=nonstopmode main.tex` o `franshesco.tex`. Revisar las
advertencias y el PDF antes de entregar; esta sesión dejó las fuentes y la
inclusión del capítulo nuevo, sin afirmar una compilación.

## 22/12/2026 · Revisión de ramas y visibilidad del 01/01/2027

Se usaron copias del código extraídas con `git archive` en directorios separados
de `.verification/ramas-equipo/`, con las dependencias instaladas en el proyecto.
El [informe por rama](franshesco/REVISION_RAMAS_2026-12-22.md) documenta el
alcance de HU-11 y los riesgos de integración antes del despliegue.

| Control ejecutado | Evidencia |
|---|---|
| `git fetch --no-tags origin`, `git ls-remote --symref origin HEAD 'refs/heads/*'`, `git for-each-ref`, `git rev-list` y `git diff` | Se verificaron nueve ramas locales y nueve referencias de seguimiento. Una referencia antigua ya no se publica. |
| `npm.cmd run build` en las cinco referencias remotas con PostgreSQL | Compilaron Franshesco, Adel, Daniela, Brenda e integración. |
| `npm.cmd run check` en `f22b18e` | Pasaron las 255 pruebas, sin omisiones. TypeScript y Vite compilaron. |
| `npm.cmd run test:ui -- tests/ui.spec.ts tests/sprint2-ui.spec.ts tests/participation-ui.spec.ts tests/results-ui.spec.ts` en `f22b18e` | Las 46 pruebas de Chromium pasaron. Los casos de resultados y certificados incluyen respuestas simuladas. |
| `npm.cmd run test:ui -- tests/enero-local.spec.ts tests/participation-ui.spec.ts` en la copia de integración | Pasaron el caso adicional de enero y cuatro casos ya contados en la suite. Se guardaron cinco capturas con datos ficticios. |
| Scripts locales `visibilidad.mjs` e `historicas.mjs` | Se contrastaron listado, agenda y autorización con las versiones de PostgreSQL y las cinco referencias SQLite. El 01/01/2027 aparece al inscribir y desaparece al cancelar en Adel, Brenda, integración y Sprint 3 local. |
| Script local `compatibilidad.mjs` | Se reprodujo la colisión SQL `42P07` incluso renombrando el segundo archivo. El cliente de resultados rechazó una respuesta 200 del backend local y su nota en texto produjo 422. |

Las pruebas de PostgreSQL usaron esquemas temporales en `paz_sur_tests` de
localhost, puerto 55433. Las versiones históricas usaron SQLite en memoria.
La instancia de prueba se detuvo al finalizar. Los scripts auxiliares, la prueba
de enero y los registros solo están en la carpeta local de verificación. En Render
se consultaron únicamente health, HTML y JavaScript públicos. Los resultados de
`f22b18e` corresponden al equipo antes de integrar el trabajo local del Sprint 3.

## Verificación del Sprint 3 integrado · 22/12/2026

Se probó `8601775` en `dev/franshesco`, con `f22b18e` como segundo padre.
Las pruebas usaron PostgreSQL 18.4 local en el puerto 55433, con esquemas
temporales y cuentas ficticias.

| Ejecución | Resultado final |
|---|---|
| `npm.cmd run check` | Pasaron 267 pruebas de Node, sin omisiones, y la compilación TypeScript/Vite. |
| `npm.cmd run test:ui` con Chromium | Pasaron los 47 casos, incluido el recorrido de tres roles sin interceptar la API. |
| Copia de los archivos de aplicación de `8601775` con `npm.cmd ci --include=dev --no-audit --no-fund`, `npm.cmd run build` y `npm.cmd run test:ui` | Instalación limpia, compilación y segunda pasada de los mismos 47 casos completadas. |
| Arranque aislado de `server/index.js` en modo producción | Se generó un aviso de recordatorio sin navegador y se comprobó la versión, identificador de prueba, HTML y JS mediante `scripts/verify-deployment.mjs`. |

En el primer intento de migración HU-08, la semilla vigente intentó usar una
columna de 004 en la base histórica 002. Se prepararon los datos con el esquema
histórico, se instaló 003, se registró asistencia y se validó que la marca y la
inscripción sobrevivieran a 004 y a la reapertura. En la prueba simulada AD-70
la primera petición podía cancelarse y consumir la respuesta 503. Ahora el
servicio simulado conserva el error hasta que el usuario reintenta. Se repitieron
las dos suites completas después de los ajustes.

La caché offline de npm estaba incompleta. La instalación limpia se repitió
con acceso al registro. El entorno de desarrollo mostró un aviso por el tamaño
del paquete de JavaScript. En la copia limpia se generaron 337,12 kB sin ese aviso.
El recorrido de enero comprobó que el curso del 01/01/2027 aparece tras inscribir,
que el instructor asignado guarda la nota y que coordinación y participante
descargan copias idénticas del PDF. Se verificó la consulta de resultados en
la interfaz de participación. Los otros casos simulados se conservan para
errores de red, validación y reintentos.

La consulta previa de metadatos en modo de solo lectura encontró 001 y 002
con las sumas esperadas. Las migraciones 003 y 004 estaban pendientes.
La publicación y las ejecuciones remotas se verifican por SHA en GitHub y Render.
No se compiló el informe porque no se dispone de `latexmk`.

## Verificación final del Sprint 3 (HU-13, HU-14, HU-23, HU-25 y HU-27) · 23/12/2026

Ejecución contra PostgreSQL 17.12 local (`127.0.0.1:55432`, base `paz_sur_tests`,
esquemas temporales por prueba y datos ficticios).

| Comando ejecutado | Resultado observado | Cobertura y limitaciones |
| --- | --- | --- |
| `npm.cmd run check` | **285 pruebas aprobadas**, 0 fallos, 0 omitidas (duración 270,4 s) + `tsc --noEmit` y `vite build` correctos (337,12 kB). | Cubre Sprint 1, Sprint 2, HU-09/10/12/18/26, HU-13 (`sprint3-history.test.js`), HU-14 (`sprint3-reports.test.js`), HU-23 (`sprint3-pending.test.js`), HU-25 (`sprint3-sites.test.js`), HU-27 (`sprint3-rescheduling.test.js`) y migraciones `005`–`007` (`sprint3-migrations.test.js`). |
| `npm.cmd run test:ui` | **47 pruebas de interfaz aprobadas** en Chromium/Chrome sin fallos (duración 2,0 min). | Comprueba no regresión de flujos reales y escenarios simulados del Sprint 1, Sprint 2 y Sprint 3 tras los cambios del backend y de `/api/trainings`. |

Observaciones técnicas resueltas durante la verificación:
- `createReportsRouter` aplicaba `requirePermission('reports.view')` con `router.use(...)` sin prefijo, bloqueando con 403 rutas posteriores bajo `/api` (como `/api/notifications`). Se movió el permiso a cada ruta de `/reports` y se comprobó con toda la suite de notificaciones y reportes.
- Se actualizó `tests/persistence.test.js` para usar `Object.keys(PERMISSIONS).length` y `tests/franshesco-events.test.js` para aplicar `005`–`007` al abrir `createApp` con el esquema vigente.
- No acredita revisión humana, aceptación de supuestos de HU-23/HU-27 por Paz Sur ni despliegue remoto.
