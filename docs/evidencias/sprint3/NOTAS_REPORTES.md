# HU-14 — reportes agregados del Sprint 3

Fecha: 22/12/2026. Implementación autorizada por la solicitud de continuar el
Sprint 3. La base integrada es `ab49eb8`; las evaluaciones y los certificados
proceden de la migración PostgreSQL `004_sprint3.sql`. La sede se obtiene de la
relación explícita `training_sites` de la migración de organización, nunca de la
ubicación de una persona.

## Contrato y decisiones previas a la implementación

- `GET /api/reports` exige una cuenta activa con `reports.view`, tanto en ruta
  como en servicio. Responde `{data:{summary,by_status,trainings},meta}`.
  `by_status` es un arreglo `{status,count}` con los cinco estados, también
  cuando un conteo es cero. `trainings` contiene filas agregadas paginadas;
  `summary` y `by_status` abarcan todo el filtro, no solo la página.
- Filtros: `from`, `to`, `status`, `training_id`, `instructor_id`, `site_id`,
  `page` y `pageSize`. Las fechas seleccionan cursos cuyo intervalo se solapa
  inclusivamente: `end_date >= from` y `start_date <= to`. No recortan sesiones
  individuales. Fechas o IDs inválidos producen 422; una referencia inexistente
  produce 404. Una referencia válida sin cursos coincidentes devuelve ceros.
  Se admiten instructores y sedes históricos aunque estén inactivos.
- `trainings` cuenta cursos filtrados. `enrollments` cuenta filas con estado
  `inscrito`, incluso si el curso fue cancelado. `capacity` suma su cupo y
  `available_seats` es la diferencia literal con esas inscripciones. Coincide
  con el dashboard integrado; **no expresa permiso para inscribir en un curso
  cancelado**.
- `participants` cuenta personas distintas con inscripción `inscrito` en cursos
  no cancelados. No se filtra por el estado actual de su cuenta, para conservar
  la historia. La asistencia académica usa las mismas inscripciones: numerador
  de marcas `presente` o `tardanza`; denominador de todas las sesiones de cada
  curso multiplicadas por sus inscripciones académicas. Una marca pendiente
  aporta cero al numerador. Sin denominador, el porcentaje es `null`; con
  denominador y sin marcas, es 0. Esta métrica agregada tiene una definición
  distinta de la marca pendiente individual del historial.
- `average_grade` promedia únicamente notas registradas para esas inscripciones
  académicas. Cero es una nota válida; ausencia de notas es `null`. No se asigna
  nota cero a quien no tiene evaluación. Porcentaje y promedio se redondean a
  dos decimales después de agregar; no se promedian porcentajes por curso.
- `certificates` cuenta documentos con estado `vigente`, de tipo certificado o
  constancia, para todos los cursos filtrados. Mantiene el criterio del
  dashboard existente incluso si luego se cancela una inscripción o curso.
  No expone PDF, snapshot, identidad, correo, documento, observación ni datos
  de historial individual.
- Una consulta SQL con CTE preagrega cada relación antes de combinarlas, para
  evitar multiplicar inscripciones, sesiones, evaluaciones o documentos.
  Resumen, estados y página se leen en el snapshot de la misma sentencia. No
  requiere una biblioteca nueva ni modifica el aislamiento de las escrituras.
- `GET /api/reports/export.csv` usa el mismo filtro y autorización. Exporta
  todas las capacitaciones coincidentes aunque se indique una página y añade
  una fila `TOTAL` con las métricas globales. Un resultado de más de 5000
  cursos produce 422 antes de entregar un CSV, sin truncamiento silencioso.
  Las celdas se entrecomillan y las comillas internas se duplican. Los textos
  con prefijos de fórmula, incluso precedidos por espacios o sus variantes de
  ancho completo, reciben un prefijo de tabulación y apóstrofo. Este CSV se
  destina a lectura humana; no constituye un formato para reimportar datos sin
  transformación. Véase [OWASP: CSV Injection](https://community.owasp.org/attacks/CSV_Injection).
- `getReportsOverview(db, query, user)` permite al dashboard incluir
  opcionalmente `{summary,by_status}` con exactamente la misma definición,
  sin cambiar su respuesta histórica cuando no se solicita el agregado.

Alternativas descartadas: unir todas las tablas antes de contar (duplica
resultados), sumar participantes por curso (cuenta una persona varias veces),
promediar porcentajes por curso (ponderación incorrecta), exportar solo la página
(recorte implícito) y reutilizar el DTO del historial (expone información
individual innecesaria). La autorización de reportes no concede `history.view`.

## Verificación

Pendiente de ejecución del primer test RED y de las pruebas de integración con
PostgreSQL aislado. Los resultados se registrarán después de ejecutar los
comandos reales. Esta nota no acredita revisión humana, aceptación del cliente,
despliegue ni cierre de la Definition of Done.
