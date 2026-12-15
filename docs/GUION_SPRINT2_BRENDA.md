# Exposición de Brenda Lucía Mayhuire Chacón · Sprint 2

## Preparación

Abro la raíz del proyecto en PowerShell, la [matriz unitaria](MATRIZ_UNITARIAS_SPRINT2.md), la [auditoría](AUDITORIA_INTERFACES_SPRINT2.md) y el [PDF](latex/sprint2-brenda.pdf). Dejo listas dos terminales. Verifico Node con node -v. En esta computadora puedo activar temporalmente la copia local verificada en cada terminal con el siguiente comando.

    $env:Path=(Resolve-Path .verification/node2416).Path+';'+$env:Path

Uso las dependencias instaladas. Si parto de un clon limpio, instalo primero con npm ci y dispongo de Chrome. Ejecuto npm run build antes de Playwright y dejo libre el puerto 3101. Uso cuentas sintéticas y evito proyectar credenciales. No inicio el servidor manualmente. Los tiempos de exposición son orientativos.

## Versión extendida · 11 minutos

### 0:00–0:55 · Qué me correspondió

Muestro la carátula y la matriz de la auditoría.

«Soy Brenda Lucía Mayhuire Chacón. En este sprint trabajé en cinco tareas de frontend. Como Product Owner también me encargué de relacionar requisitos y pruebas en AD-74. Quise resolver una dificultad concreta. Si todavía no existe el servicio de inscripciones, ¿cómo puedo demostrar qué parte de mi formulario funciona?

En esta tabla separé la consulta del instructor, que pude probar con una sesión real en el servidor local, de las cuatro interfaces que probé con contratos simulados. Antes de explicar las pantallas voy a mostrar cómo comprobé las reglas que utilizan».

### 0:55–2:10 · Requisitos y trazabilidad

Abro docs/CONTRATOS_API_FRANSHESCO_SPRINT2.md, secciones 5, 7 y 8, y después docs/MATRIZ_UNITARIAS_SPRINT2.md.

«En AD-64 escribí como criterio que, al cambiar de sede, el área anterior se limpie. En AD-66 necesito que el servidor confirme la inscripción de la persona que elegí. En AD-72 debo distinguir una marca duplicada en una misma solicitud de una corrección posterior.

Si revisamos la fila 31, el servidor devuelve un identificador diferente al que tenía la marca. Espero que la función rechace la respuesta. La matriz me permite pasar del requisito al archivo y a la aserción. Las propuestas que aún dependen de Adel o Franshesco permanecen identificadas. Por ejemplo, debo confirmar con Adel la estructura definitiva de las sesiones».

### 2:10–3:40 · TDD en AD-64

Abro tests/organization.test.js, sus primeros dos casos y docs/evidencias/sprint2/interfaces/red.txt. Luego muestro changeSite en src/organization.ts.

«Comencé con una sede 1 y un área 5. Al pasar a la sede 2 la regla inicial conservó el área 5. En la evidencia roja puedo mostrar el objeto obtenido y el que esperaba. El área debía quedar en cero, que representa la opción sin seleccionar.

La segunda prueba me protege de una solución incompleta. Si vuelvo a seleccionar la misma sede quiero conservar el área. En verde resolví esa diferencia con una condición. En la refactorización dejé una única construcción del objeto. Mi componente utiliza esa función en el formulario y en los filtros».

Ejecuto en la primera terminal.

    node --test tests/organization.test.js

«Aquí se ejecutan también las reglas que añadí después. Para identificar los dos casos del ciclo inicial tengo los archivos green.txt y refactor.txt. Evito modificar el código durante la exposición para provocar un fallo».

### 3:40–5:20 · Aserciones y pruebas aisladas

Abro tests/participation.test.js y tests/participationApi.test.js. Muestro enrollmentBody, attendanceBody y checkMarks.

    node --test tests/organization.test.js tests/participation.test.js tests/participationApi.test.js tests/trainingViews.test.js tests/title.test.js

«Con deepEqual comparo el objeto completo. Si envío también el autor de la marca, la prueba debe fallar porque ese dato lo obtiene el servidor. Con throws verifico que la función detenga una selección inválida. Con rejects compruebo que una promesa falle cuando la API rechaza la solicitud. Para simularla uso una sustitución temporal de fetch dentro de esa prueba.

La diferencia entre prueba y aserción se ve en el caso de identificadores inválidos. Compruebo un negativo, un valor que no es un número, un decimal y texto. Es un caso con cuatro aserciones. En las cinco tareas ejecuté 51 pruebas con 54 aserciones. Al incorporar los cinco casos de títulos del sprint anterior obtuve 56 con 59 aserciones. Este comando no necesita abrir Chrome ni una base de datos».

Abro la segunda terminal y dejo corriendo el control completo.

    npm run check

### 5:20–6:45 · Organización e inscripción

Muestro ad64.png y ad66.png de docs/evidencias/sprint2/interfaces. Abro WorkersPage.tsx y participationApi.ts.

«Para los trabajadores separé la identidad de su ubicación. En el alta selecciono una cuenta. Al modificar envío únicamente sede y área. Así no incluyo roles ni contraseñas. La consulta de todas las identidades necesita un permiso que todavía debemos coordinar.

En Inscripciones selecciono la capacitación y una persona activa. El identificador del curso va en la ruta. En el cuerpo envío participant_id. En esta captura Playwright devuelve un conflicto 409. La selección se conserva y puedo corregir o reintentar. Si el servidor responde con el identificador de otra persona, la función enroll tampoco confirma. Tras una respuesta válida vuelvo a consultar la nómina. Falta comprobar la competencia por la última vacante con el backend de cupos».

### 6:45–7:55 · Instructor y participante

Abro src/trainingViews.ts, trainingRow y enrollmentRows. Muestro ad68.png y ad70.png.

«En la consulta del instructor aproveché el listado existente. Inicio sesión con un instructor ficticio del servidor aislado. El servidor determina qué puede consultar. En otro escenario simulo un error 500 para demostrar el reintento y el listado vacío.

Para el participante hay dos estados. Puedo cancelar mi inscripción y el curso puede seguir programado. Por eso presento dos columnas. La consulta no envía un identificador elegido por el navegador. El servidor debe tomar la identidad de la sesión. Mi prueba comprueba también que solo se ofrece el detalle de la inscripción vigente».

### 7:55–9:10 · Asistencia y pruebas de navegador

Con la compilación terminada, ejecuto en la segunda terminal.

    npm run test:ui -- --grep AD-72 --headed

Muestro tests/participationScenarios.ts, el caso AD-72 y la captura ad72.png.

«Para registrar asistencia uso enrollment_id. Si utilizara el ID de usuario, podría confundir dos inscripciones de la misma persona. Leo las marcas existentes y envío solo las editadas. Simulo un primer rechazo para comprobar que el formulario conserva el borrador. Luego verifico que la corrección devuelve el mismo ID de marca y que al consultar otra vez veo los cambios.

La captura procede del navegador. La respuesta HTTP en este caso está controlada por Playwright. Todavía queda probar la transacción de asistencia con datos persistidos».

### 9:10–10:20 · Regresión y GitHub Actions

Muestro check.txt y ui.txt, package.json y .github/workflows/ci.yml.

«La línea base tenía 96 pruebas Node y 14 de navegador. La auditoría anterior llegó a 122 en conjunto. Hoy pasaron 152 de Node y 21 de navegador. Las 56 unitarias que mostré ya están dentro de las 152. Conservo todos los escenarios originales. Parte del incremento proviene de separar reglas que se verificaban juntas.

En package.json el patrón tests/*.test.js descubre los archivos nuevos. GitHub Actions ejecuta npm ci y npm run check. La ampliación pendiente añade Chromium y Playwright. Compartiré esos dos archivos de configuración con Franshesco, responsable de AD-73. Las salidas que estoy mostrando son locales. Para afirmar que pasó en GitHub necesitaré el resultado del workflow remoto».

### 10:20–11:00 · Conclusión

«Mi decisión de separar reglas, servicios y componentes permite cambiar la persistencia sin alterar las pruebas de funciones puras. Cuando el equipo valide PostgreSQL pediré repetir las pruebas de permisos, el último cupo y el rechazo completo de un lote inválido. Conservo abiertas las historias hasta que tengamos integración, revisión del equipo y evidencia de aceptación».

## Versión breve · 4 minutos

**0:00–0:40.** Abro docs/AUDITORIA_INTERFACES_SPRINT2.md. «Trabajé en las cinco vistas y en AD-74. La del instructor se verificó con la API local. Para las cuatro restantes utilicé contratos simulados en Playwright. Puedo mostrar qué criterios están comprobados y cuáles necesitan al equipo».

**0:40–1:35.** Muestro red.txt y changeSite. «Al cambiar de sede conservaba el área anterior. Escribí dos casos, uno para limpiar la selección y otro para mantenerla cuando la sede no cambia. Con deepEqual comparé el objeto exacto. Después de corregirlo simplifiqué la función y volví a ejecutar las pruebas».

    node --test tests/organization.test.js

**1:35–2:30.** Abro tests/participationApi.test.js. «Con throws rechazo una inscripción repetida. Con rejects compruebo un conflicto HTTP. En asistencia exijo que se mantenga el ID de una corrección. Tengo 51 casos de mis cinco tareas con 54 aserciones. Con la regresión de títulos son 56 casos y 59 aserciones».

**2:30–3:15.** Muestro ad66.png y ad72.png. «Esta inscripción falló en el primer intento. El navegador conserva la selección sin confirmar un alta. En asistencia probé dos marcas, una corrección y una ausencia. La respuesta simulada me permitió comprobar qué hace la interfaz cuando el servicio acepta o rechaza el lote».

**3:15–4:00.** Abro package.json, ci.yml y las salidas check.txt y ui.txt. «La regresión pasó de 110 a 122 y ahora a 173 casos. Ejecuté npm run check y npm run test:ui localmente. GitHub Actions descubre mis pruebas por el nombre de los archivos. Coordinaré la configuración con Franshesco y la verificación de sesiones y cupos con Adel. Mantengo pendientes la CI remota y la aceptación integrada».

## Preguntas que podría hacer el docente

**¿Por qué utilizaste datos simulados?** Los contratos permiten verificar mis solicitudes y el comportamiento ante errores antes de disponer del servicio. La prueba de persistencia queda pendiente.

**¿Cómo distingues una prueba unitaria de una de integración?** Puedo ejecutar changeSite y comprobar la salida sin crear un servidor. En security.test.js se combinan sesión, API, autorización y base aislada.

**¿Qué parte del trabajo demuestra TDD?** En AD-64 conservo la salida roja donde el área real era 5 y esperaba 0. La verde y la de refactorización muestran los dos casos aprobados. No atribuyo ese ciclo a todas las historias.

**¿Por qué no basta un HTTP 200?** Reviso también que la respuesta coincida con la operación. Si recibo otro ID de marca en una corrección, rechazo la confirmación.

**¿Cómo compruebas que la demostración no se publica?** El árbol productivo ya no importa ParticipationDemo. Reviso el JavaScript de dist y pruebo el parámetro antiguo antes de montar el componente en la entrada exclusiva de prueba.

**¿Qué pasaría con dos usuarios que piden la última plaza?** La validación local puede quedar desactualizada. Necesito una transacción del backend y una prueba concurrente con una sola inscripción aprobada.

**¿Los 173 casos equivalen a cobertura completa?** No. Es el recuento de pruebas aprobadas. No medí cobertura de líneas ni ramas.

**¿Por qué no ejecutaste los mocks como fallback?** Si un servicio falla debo mostrar el problema. Sustituirlo por un dato ficticio ocultaría el fallo y podría inducir al usuario a creer que guardó información.

**¿Por qué Node 24.16.0?** El proyecto exige al menos esa versión y una anterior a 25. Usé una copia portátil verificada para repetir la regresión sin modificar la instalación del equipo.

**¿Cuál sería tu evidencia de integración continua?** El registro remoto de Actions asociado al commit revisado. Hoy presento el flujo y su verificación local.
