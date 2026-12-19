# Pantallas de personas y catálogos — cierre del Sprint 2

19/12/2026, America/Lima. La solicitud actual autoriza completar estas pantallas
sobre la interfaz existente. Implementación asistida por IA; no acredita revisión
humana ni trabajo manual exclusivo de un integrante.

- HU-17/AD-51: `src/Instructors.tsx` aporta `PeoplePage`, `InstructorsPage` y
  `ParticipantsPage`. Comparte formulario/directorio para perfiles con el mismo
  contrato, evita duplicar identidad o gestión de roles. El rol permanece fijo.
  La edición carga primero el perfil completo por GET `/:id`; no reconstruye
  datos personales a partir del catálogo mínimo del coordinador.
- HU-06, dependencia de participación: el mismo componente permite alta,
  consulta y edición de participantes por los endpoints que amplía el backend.
  No registra inscripciones desde el catálogo de personas.
- HU-20/AD-55 y HU-21/AD-57: `src/Commercial.tsx` aporta `CommercialPage` para
  marcas y campañas. Marca admite nombre/estado y conserva relaciones al
  desactivarse; campaña admite nombre y período sin inventar otros campos.
  El modal consulta vínculos persistidos y selecciona capacitaciones existentes
  mediante búsqueda/paginación. La relación sigue siendo opcional.
- `src/catalogTypes.ts` describe las respuestas de los catálogos. Se reutilizan
  `request`, CSRF/cookie, `usePaged`, Modal, Field, Notice, Loading, Icon,
  Pagination, StatusBadge y estilos de panel/tabla/formulario. Sin dependencias
  nuevas ni cambios al backend. Raíz monta la navegación de App.
- Los permisos efectivos controlan visibilidad; el servidor conserva la
  autorización real. Los formularios muestran validación por campo, enfocan el
  primer error después de guardar y conservan el borrador ante fallos. El éxito
  solo se informa después de la respuesta real del servidor.

## Verificación

`npm.cmd run typecheck` y `npm.cmd run build` ejecutados con salida 0. El primer
intento `npx.cmd playwright test tests/sprint2-ui.spec.ts` terminó con salida 1
antes de ejecutar casos: el puerto E2E3101 estaba ocupado por otro runner. Salida
conservada en `catalogos-ui-puerto-ocupado.txt`; no es un fallo funcional ni una
prueba aprobada. Se liberó el servidor antes de repetir. El intento completo
posterior se interrumpió al detectar defectos de
etiquetas/codificación; se conserva en `ui-intermedio.txt`/estado y no tiene un
resultado completo de la suite.

`tests/sprint2-ui.spec.ts` contiene seis casos nuevos: instructor alta/edición/
desactivación; borrador ante 503 y correo duplicado; participante alta/edición;
marca y relaciones conservadas al desactivar; campaña de un día y rechazo de
período invertido; visibilidad por permisos. Las comprobaciones finales consultan
la API real y los fixtures usan PostgreSQL aislado. El 503 es un fallo inyectado
de forma explícita; no se presenta como indisponibilidad del sistema real.

La repetición final de `npm.cmd run test:ui`, coordinada por raíz después de las
correcciones, ejecutó **21 casos: 21 aprobados, 0 fallidos**, salida 0. Incluye
los seis de este archivo, participación y los catorce anteriores del equipo.
La evidencia está en `ui-final.txt` y `ui-final-estado.txt`: inicio
19/12/2026 13:01:09, fin 13:01:40, America/Lima. Se leyeron también los resultados
centrales de `check-final.txt`/estado: 167 pruebas aprobadas, 0 fallos y build
TypeScript/Vite aprobado, salida 0. No se ejecutó una suite adicional para la
revisión visual.

## Correcciones identificadas durante la comprobación

La ejecución completa coordinada por raíz detectó etiquetas con tildes dañadas
en `Instructors.tsx`: un renombrado mediante lectura PowerShell sin especificar
UTF-8 alteró su codificación. Se restauraron 22 secuencias concretas y se revisó
que no quedaran en los cuatro archivos nuevos. No se modificaron los selectores
para ignorar el defecto. TypeScript volvió a aprobar; la nueva ejecución de
navegador comprobó el formulario corregido.

La revisión de lectura de `TrainingParticipation.tsx` y su caso UI encontró dos
problemas, comunicados y corregidos por raíz: los botones de paginación dentro
del formulario podían enviarlo implícitamente; y seleccionar «Sin registrar»
podía aparentar que se eliminaba una marca de asistencia sin una operación de
borrado admitida. Los botones compartidos ahora son `type="button"` y la opción
vacía es un indicador inicial deshabilitado. Se verificó el cambio por lectura;
su ejecución forma parte de las pruebas de participación coordinadas por raíz.
También se explicitaron nombres accesibles de los selectores de participante y
sesión. No se encontró una exposición adicional de datos en esa revisión.

## Revisión visual real de las cinco capturas

Se abrieron las cinco imágenes con `view_image`, sin retoques ni recreaciones.
Solo contienen datos ficticios de los casos Playwright.

| Imagen en `imagenes/` | Vista inspeccionada | Observación |
| --- | --- | --- |
| `instructores-escritorio.png` | Directorio y actualización, 1440×900 | Encabezado, búsqueda, especialidad, estado inactivo y acciones legibles, sin superposición. |
| `instructores-movil.png` | Directorio, 390×844 | Título, botón, confirmación y búsqueda caben; la tabla conserva desplazamiento horizontal. |
| `participantes-escritorio.png` | Directorio y área actualizada, 1440×900 | Textos y tildes correctos, estado/acciones visibles y separación consistente. |
| `marca-vinculo-real.png` | Modal de relación guardada, 1440×900 | Capacitación, código, período y confirmación visibles; controles de vínculo/cierre completos. |
| `campana-vinculo-movil.png` | Modal de relación guardada, 390×844 | Modal y botones caben, sin superposición; la tabla se desplaza horizontalmente y las fechas se distribuyen en varias líneas. |

No se detectaron defectos visuales bloqueantes en esas vistas. Límite observado:
en móvil, estado y acciones de tablas anchas requieren desplazamiento horizontal
dentro de `.table-scroll`; no todas las columnas aparecen en la vista inicial.
Las aserciones del navegador verifican que la página no desborde el ancho de
ventana. Las capturas estáticas no sustituyen la comprobación de interacción.
Se conservaron los estilos establecidos y no se modificó CSS después de la
ejecución final. Esta QA es revisión técnica por IA; no equivale a aceptación
humana, ejecución remota de CI ni integración a main.
