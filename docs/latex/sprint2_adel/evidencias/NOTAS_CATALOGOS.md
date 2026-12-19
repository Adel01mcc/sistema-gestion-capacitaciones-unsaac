# HU-20 / AD-55 y HU-21 / AD-57 — decisiones y contratos de catálogos

Fecha: 13/12/2026, America/Lima. Diagnóstico en `99736e7`: no existen tablas,
rutas ni pruebas de marcas o campañas. La implementación parte de los criterios
CA-20-1/2/3 y CA-21-1/2/3 del repositorio; no constituye aprobación de Paz Sur.

## Decisiones provisionales anteriores a la migración 005

- Marca: nombre obligatorio de 1 a 160 caracteres, identificador técnico entero,
  estado activo. No se añaden RUC, contactos ni razón social porque no están
  acordados. Duplicidad provisional por nombre NFC, espacios consecutivos
  colapsados y minúsculas; conserva acentos. Alternativa: identificador legal o
  comercial acordado, que requeriría un campo/migración posterior. La propuesta
  necesita validación humana; el nombre normalizado interno no se publica.
- Las capacitaciones existentes permanecen intactas. `training_brands` y
  `training_campaigns` son asociaciones opcionales N:M con claves foráneas y
  pares únicos. Alternativas: una FK en `trainings` impondría cardinalidad 0..1;
  exigir marca/campaña impediría actividades internas. Se elige tabla de vínculo
  para no imponer esas restricciones pendientes. La multiplicidad y las campañas
  superpuestas se permiten provisionalmente; no se afirma política aprobada.
- Campaña: nombre y período inclusivo obligatorio. Un día es válido; no se
  impone unicidad del nombre ni pertenencia temporal de las capacitaciones porque
  no hay evidencia de esas reglas. No se crean campañas automáticas.
- Reutilizar `trainings.manage` para escritura y `trainings.manage` o
  `trainings.view_all` para lectura global. Un instructor/participante sin esos
  permisos no obtiene catálogos comerciales globales. Toda mutación requiere
  cookie de sesión y `X-CSRF-Token`, siguiendo el middleware común.
- Las asociaciones nuevas se bloquean en capacitaciones finalizadas/canceladas
  y marcas inactivas. Desactivar la marca conserva vínculos anteriores.
- Registro, edición de marca y asociación incluyen auditoría en la misma
  transacción `BEGIN IMMEDIATE`. No se reemplaza Observer ni se envían avisos.

## Contrato implementado

Prefijo `/api`; respuestas individuales `{data: objeto}`, listas paginadas
`{data:[],meta:{page,pageSize,total,totalPages}}`. Errores comunes
`{error:{message,fields?}}`. Los campos desconocidos de escritura se rechazan.

| Método y ruta | Entrada | Respuesta / validación |
| --- | --- | --- |
| GET /brands | `search`, `active=true/false` opcional, `page`, `pageSize` | Marcas con id, name, active boolean, created_at, updated_at. |
| POST /brands | `{"name":"Marca ficticia"}`; active opcional (true) | 201 con marca; 409 nombre normalizado duplicado; 422 nombre vacío. |
| PUT /brands/:id | `{"name":"Marca ficticia","active":false}` | 200; actualiza misma identidad sin borrar relaciones; 404 inexistente. |
| GET /brands/:id/trainings | `page`, `pageSize` | Resúmenes de capacitaciones vinculadas; 404 marca inexistente. |
| PUT /brands/:id/trainings/:trainingId | `{}` | 200 `{"data":{"brand_id":1,"training_id":2}}`; idempotente. |
| GET /campaigns | `search`, `page`, `pageSize` | Campañas con id, name, start_date, end_date, created_at, updated_at. |
| POST /campaigns | `{"name":"Campaña ficticia","start_date":"2027-01-01","end_date":"2027-01-31"}` | 201; 422 calendario imposible, faltante o intervalo invertido. |
| GET /campaigns/:id/trainings | `page`, `pageSize` | Resúmenes vinculados; 404 campaña inexistente. |
| PUT /campaigns/:id/trainings/:trainingId | `{}` | 200 `{"data":{"campaign_id":1,"training_id":2}}`; idempotente. |

Las rutas de vínculo validan ambos identificadores positivos; 404 para relación
inexistente; 409 para capacitación cerrada; 422 para marca inactiva. La respuesta
de relación no inventa mensajes de éxito: el 200 confirma que se guardó el par.
Las listas de capacitaciones contienen id, code, title, start_date, end_date,
status; no información personal de participantes. `pageSize` máximo 100.
Sesión ausente 401, permiso insuficiente o CSRF inválido 403. Fallo SQL revierte
la operación completa. Dependencias: HU-02/03, sesión y migraciones comunes.

## Archivos y alcance

`005_commercial_catalogs.sql`; `commercial-validation.js`;
`commercial-repository.js`; `commercial-service.js`; `commercial.js` (router);
`tests/commercial.test.js`. No se modifica frontend, notificaciones, workflow ni
registro de participantes. El módulo requiere montar `createCommercialRouter`
en `createApp`, a cargo de la integración central. No se declara DoD cumplida:
revisión humana, reglas comerciales definitivas e integración a main pendientes.

## Comprobación real y revisión técnica por IA

- RED: `node --test tests/commercial.test.js`, 13/12/2026, código 1. La
  prueba CP-20-V esperaba 201 al registrar una marca y recibió 404 porque la
  funcionalidad no existía. Salida conservada en `catalogos-red.txt`.
- GREEN: mismo comando, 13/12/2026, código 0: 11 pruebas aprobadas, 0 fallidas,
  0 omitidas. Salida real en `catalogos-green.txt`. Incluye reglas unitarias de
  normalización y calendario, API, permisos/CSRF, duplicidad, desactivación con
  historial, vínculos opcionales/idempotentes, cierre de capacitación, rollback
  de altas/edición/vínculos y migración/reapertura de una base temporal anterior.
- No se introdujo una refactorización adicional sin necesidad tras GREEN. Las
  responsabilidades quedan separadas desde la implementación. Este ciclo
  documenta un RED/GREEN real; no se atribuye TDD a código anterior del equipo.
- Revisión técnica por IA: SQL parametrizado; nombres de tablas dinámicos sólo
  desde un mapa interno cerrado; claves foráneas sin borrado en cascada;
  unicidad de clave normalizada; permisos comprobados también por servicio;
  respuestas sin clave normalizada ni datos de participantes; no se añadieron
  dependencias. La normalización Unicode se realiza en el servicio: cualquier
  escritor SQL externo debe usar la misma clave, no es una función SQL Unicode.
- La migración sólo se probó en bases aisladas. Antes de aplicarla a una base de
  trabajo, conservar respaldo consistente con escritores detenidos. No se abrió
  ni migró la base de trabajo en esta tarea. Retirar una migración con datos
  requiere exportar sus catálogos/vínculos y una decisión explícita; no hay
  operación automática que destruya esos datos.
- La regresión global y la compilación de la entrega se registran centralmente;
  estos once casos no acreditan CI remota, revisión humana ni aceptación de las
  reglas comerciales provisionales.
