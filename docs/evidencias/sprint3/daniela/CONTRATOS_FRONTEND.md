# Contratos frontend propuestos — Daniela / Adel
No son endpoints existentes. Deben confirmarse o adaptarse con el responsable del backend. Todas las respuestas de listas usan {data,meta}, con page/pageSize y total/totalPages conforme a la API existente.

## HU-23 trabajadores pendientes
GET /api/reports/pending-workers?training_id=ID&from=YYYY-MM-DD&to=YYYY-MM-DD&page=1&pageSize=100
Permiso propuesto: history.view, más autorización sobre población consultada.
Cada fila: {id,training_id,first_name,last_name,site_name,area_name,reason}.
El backend valida que la capacitación sea obligatoria para la población y el período, y que el trabajador todavía no haya aprobado. La UI no infiere obligatoriedad, aprobación, vencimiento ni exención. Rechazar filtros/ámbitos inválidos y no devolver información de trabajadores fuera del alcance.
Pendiente PO: población elegible (área, sede, cargo, trabajadores activos y excepciones), período/vigencia y equivalencias.

## HU-25 capacitaciones por sede
GET /api/sites?page=1&pageSize=100 -> {id,name,active}
GET /api/reports/trainings-by-site?site_id=ID&page=1&pageSize=100
Permiso propuesto: trainings.view_all, con alcance de sede validado en servidor.
Filas: Training + {site_id,site_name}. La sede se asigna explícitamente a la capacitación en el backend. Rechazar una sede inexistente o ajena; aclarar tratamiento de virtuales y multisede antes de aceptación. No reutilizar /trainings con un parámetro desconocido porque el servidor podría ignorarlo y devolver todo.
