# Propuesta de commits y Pull Request — sin ejecutar

Rama `feature/adel-refactor-backend` → base `main`. Fecha13/12/2026.
No se hicieron commits, push ni merge de esta entrega. El fast-forward inicial
a origin/main99736e7 sí se ejecutó según autorización. No cambiar identidades Git.

| Subtarea | Mensaje propuesto | Archivos principales |
|---|---|---|
| AD49 | test(AD-49): verificar asignación y reemplazo de instructor | Casos CP03 de sprint2-instructors.test.js; conserva implementación previa |
| AD51 | feat(AD-51): gestionar perfiles de instructor con permisos restringidos | routes/instructors, services/instructor-service, validation/instructor-validation y resto de tests instructor |
| AD53 | feat(AD-53): proteger cupos y publicar contrato SQL de inscripción | 004, capacity service/repository, training-repository, guardia cupo training-service, sprint2-capacity |
| AD55 | feat(AD-55): registrar marcas con duplicidad e historial | Parte marcas de005 y módulos commercial |
| AD57 | feat(AD-57): asociar campañas opcionales a capacitaciones | Resto005 y módulos commercial; commercial.test |
| AD59 | feat(AD-59): registrar sesiones sin perder compatibilidad | 006, session service/repository/validation/router, exports temporal training-validation, detalle/guardia training-service, tests sesiones |
| AD61 | test(AD-61): comprobar filtros y estados persistidos | sprint2-states.test.js, conserva matriz25 estados anterior |
| AD76 | docs(AD-76): documentar arquitectura migraciones contratos y pruebas | app.js montaje común, sprint2-migrations, contratos, evidencia, docs globales y LaTeX |

005 y los módulos commercial comparten HU20/21; pueden agruparse en un solo
commit `feat(AD-55,AD-57)` en lugar de forzar división artificial. El montaje
de routers debe acompañar al código correspondiente para que cada commit sea
ejecutable; usar selección de hunks si se decide dividir. Nunca ejecutar
`git add .` indiscriminadamente: seleccionar archivos explícitos tras revisar.
El manifiesto final lista también archivos nuevos, que git diff --stat solo
no muestra. No incluir SQLite/WAL/SHM, .env, node_modules ni .verification.

## Título propuesto

`[AD-49/51/53/55/57/59/61/76] Ampliar backend del Sprint 2 con cupos, instructores, catálogos y sesiones`

## Descripción lista para revisión

El coordinador necesitaba gestionar instructores sin privilegios de usuarios,
consultar cupos basados en inscritos y organizar marcas, campañas y sesiones.
Esta entrega conserva la asignación y máquina de estados existentes y añade
los endpoints faltantes sobre el monolito por capas.

- Gestión acotada de perfiles instructor sobre users/user_roles, sin duplicar
  identidades ni permitir escalamiento; revalidación tras hash y revocación de sesiones.
- Conteos reales y guardia de reducción; puerto de capacidad para HU06 y triggers
  contra sobrecupo. No implementa la API de inscripción de Franshesco.
- Catálogos comerciales y vínculos opcionales; desactivación de marca conserva historia.
- Sesiones con fecha/horario, consulta e ID para asistencia; compatibilidad con
  date/title y protección ante reprogramación que excluya sesiones.
- Migraciones aditivas004/005/006, SQL parametrizado, FK, auditoría y rollback.
- Mantiene frontend, módulos de usuarios/autenticación/eventos de Franshesco y workflow.

Validación inicial:96 pruebas backend,14 UI y build aprobados (reintento UI
con salida0; primer runner bloqueado se registra). Consultar `RESULTADOS_FINALES.md`
y salidas `final-check.txt`, `final-ui.txt` para cifras finales ejecutadas.
Las pruebas nuevas incluyen reglas unitarias, CP03 API, CP04 SQL y concurrencia,
permisos/CSRF, migraciones, persistencia y rollback. Una regresión de compatibilidad
con esquema anterior se detectó en la primera ejecución global y se corrigió
sin cambiar las pruebas del equipo; su salida fallida se conserva.

Contratos: `docs/CONTRATOS_API_ADEL_SPRINT2.md`. Evidencias y diagnóstico:
`docs/evidencias/sprint2/adel/`. Informe/guion/preguntas:
`docs/latex/sprint2_adel/`. Supuestos comerciales, sesiones y externos requieren
validación; faltan integración HU06/HU08 y frontend de responsables. No hay
evidencia de Actions remoto ni revisión humana. El workflow existente ejecuta
check, no Playwright; se deja nota para Franshesco, sin sobrescribir su CI.

## Pasos para integrar (requieren autorización Git correspondiente)

1. Revisar cambios y reglas provisionales con Daniela/Franshesco y el revisor humano.
2. Revisar manifestación de archivos, resultados finales y ausencia de secretos/base.
3. Autorizar y crear commits seleccionando archivos/hunks; conservar la identidad actual.
4. Volver a consultar origin/main; si diverge, acordar resolución antes de fusionar.
5. Autorizar push de la rama y apertura de PR a main; no push directo ni force.
6. Verificar Actions remoto real; solicitar revisión humana, resolver observaciones.
7. Autorizar integración; comprobar el incremento integrado y coordinar migraciones
   respaldadas. Solo entonces evaluar DoD, sin inventar aceptación de negocio.
