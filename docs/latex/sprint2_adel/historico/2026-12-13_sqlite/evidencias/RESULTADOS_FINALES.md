# Entrega local Sprint 2 — Adel Alejandro Merma Ccarhuarupay

**Fecha:** 13/12/2026, America/Lima. **Código universitario:**231446, confirmado
por el usuario. Implementación/documentación asistidas por Codex.

## Estado inicial y rama

El repositorio estaba limpio en `main`99736e7 (integración PR3 real del historial).
`feature/adel-refactor-backend` existía local/remota en f74a071, sin divergencia,
13 commits detrás de origin/main. Fetch exitoso y fast-forward autorizado hasta
99736e7. Todo cambio nuevo permanece en esa rama, sin commits/push/PR/merge nuevos.
No se eliminó integracion/pruebas-equipo ni se cambió identidad Git.

Diagnóstico detallado: [DIAGNOSTICO_INICIAL.md](DIAGNOSTICO_INICIAL.md).
Ya existían usuarios/roles/auth/CSRF, asignación instructor, elegibilidad,
capacidad básica, estados/transiciones, migraciones001–003, auditoría,
Repository y Observer con notificaciones. Se conservaron esos aportes.

## Funcionalidades ampliadas y contratos

| Historia / tarea | Resultado local | Pendiente |
|---|---|---|
| HU05/AD49 | Asignación existente conservada y CP03 API explícito | Revisión humana/validación de negocio |
| HU17/AD51 | GET detalle y POST/PUT instructores; cuenta común, permisos, historia y rollback | Externos sin cuenta y relación con marca |
| HU19/AD53 | Cupos persistidos/conteos reales, reducción protegida, puerto y triggers anti sobrecupo | Integración HTTP HU06 de Franshesco; CP04 actual SQL/servicio |
| HU20/AD55 | Marcas, duplicidad normalizada, consulta, vínculo opcional y desactivación con historia | Identificador definitivo y cardinalidad de negocio |
| HU21/AD57 | Campañas con fechas, consulta y asociaciones opcionales | Validación de N:M y superposición provisional |
| HU28/AD59 | Sesiones con fecha/título/horario, consulta e ID; conserva históricos y reprogramación segura | HU08 de Franshesco, granularidad/múltiples sesiones/instructor por sesión |
| HU15/AD61 | Estados/máquina conservados; filtros desconocidos y persistencia comprobados | Aprobación de reglas y revisión humana |
| AD76 | Migraciones aditivas004/005/006, repositorios/servicios, contratos y6diagramas | Coordinación para aplicar migraciones compartidas |

API existentes ampliadas: POST/PUT/GET trainings y dashboard (conteos/sesiones),
GET instructors (catálogo conservado), GET trainings?status= (conservado).
API nuevas: GET instructors/:id, POST instructors, PUT instructors/:id;
GET/POST brands, PUT brands/:id; GET/POST campaigns; GET catálogos/:id/trainings
y PUT catálogos/:id/trainings/:trainingId; GET/POST trainings/:id/sessions.
Prefijo/api, cookies/CSRF y errores comunes conservados.
Contrato completo: [CONTRATOS_API_ADEL_SPRINT2](../../../CONTRATOS_API_ADEL_SPRINT2.md).

Monolito por capas sin dependencias nuevas; instructor-service recibe puertos
existentes (DIP), validadores/reglas/SQL separados (SRP/Repository). Observer
de Franshesco se conserva. 004 crea contrato enrollments sin su endpoint;
005 brands/campaigns y tablas puente;006 training_sessions. No se reconstruyeron
tablas ni se fabricaron inscripciones/sesiones históricas. Diccionario y operación:
[ARQUITECTURA_Y_DATOS.md](ARQUITECTURA_Y_DATOS.md).

## Comparación de verificaciones realmente ejecutadas

| Control y fecha Lima13/12/2026 | Inicial | Final | Salida real |
|---|---|---|---|
| npm.cmd test / test dentro de check |96 aprobadas,0 fallos,exit0 |133 aprobadas,0 fallos,0 omitidas,exit0 | inicial-test.txt; final-check.txt |
| npm.cmd run build / build dentro de check | TypeScript/Vite aprobados,exit0 | TypeScript/Vite aprobados,exit0 | inicial-build.txt; final-check.txt |
| npm.cmd run test:ui |14 aprobadas,exit0 en reintento |14 aprobadas,exit0 | inicial-ui-reintento.txt; final-ui.txt |
| npm.cmd run check | Línea base test y build por separado | test+build aprobados,exit0 | final-check.txt/estado |
| Revisión técnica IA independiente | Diagnóstico estático | Dos hallazgos funcionales corregidos y revalidados | REVISION_TECNICA_IA.md |
| Fuentes informe/fragmentos | Informe individual no existía | Verificador local de fuentes/fragmentos ejecutado | verificacion-informe-fuentes.txt; informe/evidencias |
| LaTeX/PDF | Sin compilador disponible consultado | Fuentes Overleaf; PDF nuevo no generado | herramientas-informe.txt |

**37 pruebas nuevas** sobre las96 anteriores. Cubren reglas unitarias,
integración API/SQLite, permisos/CSRF, CP03, CP04 con dos conexiones,
calendario/horarios, relaciones, preservación incremental y rollback.
Las pruebas existentes no se eliminaron ni se cambiaron para aprobar.
Todas las bases usadas son ficticias aisladas; no se abrió ni migró la de trabajo.

El primer intento UI completó sus14 comprobaciones pero no terminó el runner;
se interrumpió con salida1. El reintento fuera del aislamiento terminó con14
aprobadas. Ambos registros se conservan, sin ocultar el fallo de entorno.
Las capturas reales iniciales/finales están en imagenes/; las históricas v1
se restauraron exactamente desde99736e7 (manifiestos capturas-*.json).

La primera regresión global falló:130/131 aprobadas, por lectura de tabla nueva
ausente en el ensayo histórico de migración003. Se corrigieron repositorios
para tolerar exclusivamente ausencia de enrollments/training_sessions en esos
esquemas anteriores; las pruebasFran no se tocaron. Registro completo fallido:
regresion-primer-intento.txt/estado. Además, revisiónIA detectó perfil completo
instructor no consultable y total panel constante; corregidos con2tests.
El check final133/133 incluye las correcciones; no quedan regresiones detectadas
en los controles ejecutados, sin afirmar ausencia universal de defectos.

TDD real documentado: tres RED por404 esperado201 antes de implementar y GREEN
posteriores en tdd-instructor, catalogos y tdd-sesiones. No se provocó fallo en
código previo ni se inventó un ciclo REFACTOR separado. La separación por
responsabilidades se realizó durante implementación; no se atribuye TDD a todo.

## Entregables y límites

- [Trazabilidad CA→código→API→pruebas→evidencia](TRAZABILIDAD_SPRINT2.md).
- [Informe y preparación Overleaf](../../../latex/sprint2_adel/README.md),
  `main.tex`, `referencias.bib`, escudo real,6diagramas editables, diccionario,
  fuentes literales/hash y evidencias. No hay Sprint_2_Adel_Merma.pdf nuevo:
  faltan compilador LaTeX y revisión visual del PDF, documentado sin inventarlos.
- [Guion10–12min y versión5min](../../../latex/sprint2_adel/GUION_EXPOSICION_ADEL.md).
- [40 preguntas con evidencia](../../../latex/sprint2_adel/PREGUNTAS_Y_RESPUESTAS.md).
- [Commits propuestos y descripción de PR](PROPUESTA_COMMITS_Y_PR.md).
- `CAMBIOS_FINALES.txt` identifica archivos modificados/nuevos; fuentes del
  informe verificadas por su script. Las copias de código no son una segunda
  aplicación: permiten compilar el informe fuera del repositorio.

El workflow actual ejecuta npm ci + npm run check, sin Playwright. Las pruebas
nuevas entran por tests/*.test.js; no hay rutas locales ni credenciales privadas
requeridas. Los fallos RED y la regresión produjeron exit1 real. El lockfile,
package.json, frontend y workflow no se modificaron. No se ejecutó Actions remoto
ni se acreditan revisión humana, aprobación comercial o cierreDoD.

Para integrar: revisar contratos/supuestos con responsables y revisor; autorizar
commits/push/PR a main; comprobar CI remota y revisión humana; acordar migraciones
y respaldos; autorizar integración y verificar sobre main. El documento de PR
contiene pasos concretos. No se enviaron mensajes externos al equipo ni se cambió Jira.
