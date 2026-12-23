# Diagnóstico Sprint 2 de Adel — 13/12/2026, America/Lima

Base observada: `main` limpio en `99736e7`, PR #3 registrado en el historial real. `git fetch origin` terminó con código 0; la rama existente `feature/adel-refactor-backend` estaba en `f74a071`, 0 commits propios y 13 detrás de `origin/main`. Se reutilizó y actualizó con `git merge --ff-only origin/main`, sin conflictos ni descarte. No se crearon commits, ramas adicionales, push ni PR.

La evaluación siguiente corresponde al código de `99736e7`, antes de implementar. Los identificadores Jira son los aportados por el encargo; no se consultó ni actualizó Jira.

| Historia | Estado inicial | Código existente | Trabajo pendiente | Archivos afectados previstos | Dependencias | Pruebas existentes |
|---|---|---|---|---|---|---|
| HU05 / AD5 / AD49 | Implementada parcialmente | `training-service`, `training-repository`, POST/PUT trainings con instructor_id y GET instructors | CP03 explícito de asignación/confirmación/permisos; conservar lógica | tests/sprint2-instructors | users + user_roles | api, security, trainings y UI reemplazo/desasignación de inactivo |
| HU17 / AD17 / AD51 | Implementada parcialmente | users y user_roles; consulta instructors, gestión genérica restringida users.manage | Alta/edición para people.manage sin escalamiento, conservar historia | Nuevos service/router instructors, reutilizar repositorios | Cuenta instructor existente; externo sin cuenta no resuelto | Usuarios, roles y autorización genéricos; falta flujo coordinador |
| HU19 / AD19 / AD53 | Implementada parcialmente | capacity positiva 1..10000, BEGIN IMMEDIATE; conteos constantes 0/capacity | Conteo real, reducción protegida, cupo lleno, CP04 e invariante concurrente | 004, capacity service/repository, training service/repository, tests | Inscripción HTTP HU06 de Franshesco ausente: bloquea aceptación integral | Validación capacity y rollback, sin inscritos reales |
| HU20 / AD40 / AD55 | Pendiente de implementación | Solo requisitos y criterios candidatos | Catálogo, unicidad provisional, asociación opcional, historial activo | 005 y módulos commercial, tests | Identificador/nombre legal y cardinalidad no confirmados | Sin pruebas de proveedor |
| HU21 / AD41 / AD57 | Pendiente de implementación | Solo requisitos y criterios candidatos | Nombre/período, consulta y asociación opcional | 005 y módulos commercial, tests | Cardinalidad y superposición no confirmadas | Sin pruebas de campañas |
| HU28 / AD48 / AD59 | Pendiente de implementación | Fechas/horario diario trainings; detalle sessions=[]; contrato candidato training_sessions | Persistir sesiones con horario, límites, consulta e ID para asistencia | 006, session validation/service/repository/router, training service | Asistencia de Franshesco ausente; no implementar su API | Validación temporal de capacitación y migración002 |
| HU15 / AD15 / AD61 | Implementada y verificada en línea base para reglas existentes | TRANSITIONS, filtro status, estado persistido y bloqueo terminal | Prueba explícita filtro/desconocido/persistencia; conservar máquina | tests/sprint2-states | Transiciones son supuesto S04 | Matriz 25 pares, terminales y API; 96 pruebas iniciales aprobadas |

No se encontró código de marcas/campañas/sesiones ni tabla enrollments en las migraciones001–003. La arquitectura real ya separa rutas, servicios, validación y repositorios; la composición de usuarios y Observer pertenecen a aportes anteriores. No se requiere biblioteca nueva.

La línea base backend contiene 96 pruebas aprobadas, 0 fallos, y build con salida0. La primera ejecución UI completó las comprobaciones de los14 casos pero su runner no terminó: se interrumpió con salida1 y se conserva el registro. El reintento fuera del aislamiento se documenta por separado. Nunca se interpreta una comprobación parcial como suite aprobada.

`ci.yml` usa Node24, npm ci y npm run check, que incluye Node Test Runner y build. No ejecuta Playwright. Se conserva el workflow de Franshesco; queda preparada una nota de coordinación, sin mensajes enviados ni aprobación remota atribuida.

Responsabilidades actuales y docente Alfredo Rozas Dávila provienen del encargo vigente, que prevalece sobre la distribución y docente de documentos históricos. El frontend queda a Daniela/Brenda, inscripción/asistencia y CI a Franshesco. La implementación asistida por IA queda pendiente de revisión humana e integración según DoD.
