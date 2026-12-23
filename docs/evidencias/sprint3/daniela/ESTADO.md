# Estado técnico de Daniela — Sprint 3 (actualizado 23/12/2026 · Fase 4 completa)

Base integrada comprobada: `ab49eb8` (rama `feature/daniela-refactor-capacitaciones`).
Las pruebas se ejecutaron exclusivamente contra la base aislada `paz_sur_tests` (`127.0.0.1:55432`); **no** se aplicaron `006`/`007` en desarrollo (`paz_sur_daniela_dev`) ni en Supabase, ni se desplegó en Render.

## Clasificación real de las 5 historias

| HU | Estado | Backend | Pruebas |
|---|---|---|---|
| **HU-13** Historial de capacitación | **Real** | `GET /api/history` (`from`/`to` inclusivos, propio/`history.view`) | Reales en Node.js y Playwright |
| **HU-14** Reportes consolidados y CSV | **Real** | `GET /api/reports` por capas + paginación SQL + CSV UTF-8 `;` | Unitarias, CSV, integración PostgreSQL y Playwright reales |
| **HU-23** Trabajadores pendientes | **Real en local (`paz_sur_tests`, reglas provisionales)** | `007_areas_workers_and_mandatory.sql` + `GET /api/reports/pending-workers` (`history.view`, paginación SQL) | Unitaria + integración PostgreSQL (`daniela-hu23-pending.test.js`) + Playwright real sin mocks (`daniela-sprint3-ui.spec.ts`) |
| **HU-25** Capacitaciones por sede | **Real en local (`paz_sur_tests`)** | `006_sites_and_training_sites.sql` (N:M) + `GET /api/sites` + `GET /api/reports/trainings-by-site` + extensión `/api/trainings` | Unitaria + integración PostgreSQL (`daniela-hu25-sites.test.js`) + Playwright real (`daniela-sprint3-ui.spec.ts`, `daniela-fase3-hu25-ui.spec.ts`) |
| **HU-27** Reprogramación e historial | **Real en local** | `005_training_reschedules.sql` + `POST /api/trainings/:id/reschedule` + `GET /api/trainings/:id/reschedules` | Unitaria + integración PostgreSQL (`daniela-hu27-reschedules.test.js`) + Playwright real (`daniela-fase2-hu27-ui.spec.ts`) |

## Resultados finales verificados (23/12/2026)

- **`npm.cmd run typecheck` y `npm.cmd run build`:** aprobados (exit 0; Vite 8.3.8, `205ms`).
- **`npm.cmd test` (regresión completa Node.js):** **287/287 aprobadas**, 0 fallos, 0 omitidas. Log: `docs/evidencias/sprint3/daniela/fase4-hu23/resultado-node.txt`.
- **`npm.cmd run test:ui` (regresión completa Playwright):** **55/55 aprobadas** (cero simulaciones en las 5 HU de Daniela). Log: `docs/evidencias/sprint3/daniela/fase4-hu23/resultado-playwright.txt`.

## Evidencias de Fase 4 (`docs/evidencias/sprint3/daniela/fase4-hu23/`)

- `hu23-pendientes-escritorio.png` (`1440×900`)
- `hu23-pendientes-movil.png` (`390×844`)
- `resultado-node.txt` y `resultado-playwright.txt`

## Pendientes de aprobación del equipo y PO

1. Confirmación del equipo para migraciones compartidas `006_sites_and_training_sites.sql` y `007_areas_workers_and_mandatory.sql`, y coordinación con HU-22 (`/api/areas`, `/api/workers`, `workers.manage`).
2. Validación del PO sobre reglas provisionales de HU-23 (población elegible, obligatoriedad por sede/área, período por `end_date`, sin equivalencias/exenciones/vencimientos), obligatoriedad de `site_ids` en HU-25 y límite de 500 caracteres en HU-27.

No se modificó Jira, no se publicaron cambios en GitHub y no se afirma Definition of Done.
