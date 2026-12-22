# Matriz de comprobación · 22/12/2026

[Seis pruebas Node](../tests/results.test.js) y [cuatro recorridos Playwright](../tests/results-ui.spec.ts). Los criterios completos están en [CRITERIOS_ACEPTACION](CRITERIOS_ACEPTACION.md). La correspondencia 1–3 indica alcance de análisis, no aceptación integral.

| HU / Jira | Criterios | Unidad y aserción | Navegador | Falta verificar en servidor |
|---|---|---|---|---|
| HU-09 / AD-9 | CA-09-1..3 | evaluation rechaza blanco y conserva «0». access exige asignación | Instructor, 422, corrección y reconsulta simuladas | Escala, extremos e integridad ante rechazo |
| HU-10 / AD-10 | CA-10-1..3 | documentBody rechaza vacío o tipo ajeno. access exige permiso | Coordinación, constancia sin archivo y sin segunda acción | Oferta, umbral, concurrencia e historial |
| HU-12 / AD-12 | CA-12-1..3 | confirmed rechaza ID ajeno, cero y resultado mal formado. Asistencia cero válida | Sesión participante real, pendiente, cero, 403 y reintento simulados | Aislamiento por objeto y cálculo |
| HU-18 / AD-18 | CA-18-1..3 | confirmed rechaza documento inválido | 403 y evento download con nombre previsto bajo interceptación | Titularidad, vigencia y PDF legible real |
| HU-26 / AD-46 | CA-26-1..3 | scheduled conserva programada y excluye planificada y cancelada. Lista vacía | Agenda real y actualización simulada con cancelada | Ventana, canal, entrega e idempotencia |

## Ciclos TDD

1. RED inicial al importar src/results.ts aún inexistente, ERR_MODULE_NOT_FOUND. GREEN con cinco casos aprobados.
2. RED de comportamiento al aceptar enrollment_id cero, cinco pasan y uno falla con Missing expected exception. GREEN al exigir entero seguro positivo, seis pasan. REFACTOR al extraer validDocument y validEvaluation, seis pasan. En Playwright se compartieron los preparativos de sesión y capacitación en [menuFixtures](../tests/menuFixtures.ts).
3. Para repetir el estado final ejecutar node --test tests/results.test.js y, tras compilar, npm run test:ui -- tests/results-ui.spec.ts. Los registros locales ignorados son .verification/s3/{red,green,red2,green2,refactor}.log. No se afirma RED individual de cada pantalla.

RNF-01/02/04 se vinculan al alcance de sesión y CSRF. RNF-03 depende de transacciones y restricciones pendientes. RNF-05 cubre etiquetas, avisos y carga. RNF-06/07/08 vinculan separación de responsabilidades, entorno de prueba y evidencia. Ver [pruebas](PRUEBAS.md).
