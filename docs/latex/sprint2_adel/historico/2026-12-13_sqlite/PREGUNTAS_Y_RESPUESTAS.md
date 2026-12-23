# Preguntas posibles del docente

Preparación: 13/12/2026. Respuestas basadas en el árbol de trabajo y evidencias; no acreditan revisión humana. Las rutas de esta lista son relativas a la raíz del repositorio.

1. **¿Qué arquitectura tiene el sistema?**

   Es un monolito modular por capas: React consume `/api`, Express coordina HTTP y autorización, los servicios aplican negocio, los repositorios ejecutan SQL y SQLite persiste. No se desplegaron microservicios. **Demostrar:** `server/app.js`, `docs/latex/sprint2_adel/diagramas/arquitectura.mmd`.

2. **¿Qué diferencia hay entre ruta, servicio y repositorio?**

   La ruta recibe parámetros y devuelve HTTP; el servicio decide si el caso de uso es válido y controla sus efectos; el repositorio realiza consultas parametrizadas. Por ejemplo, `createSession` verifica capacitación editable y coordina registro más auditoría. **Demostrar:** `server/routes/sessions.js`, `server/services/session-service.js`, `server/repositories/session-repository.js`.

3. **¿Dónde se aplica responsabilidad única?**

   En la separación concreta de validaciones, reglas y SQL. `parseSessionInput` valida fecha y horario; `createSession` decide si puede registrarse; `insertTrainingSession` persiste. **Demostrar:** los tres archivos anteriores y `server/validation/session-validation.js`.

4. **¿Dónde se aplica DIP?**

   El servicio de instructores recibe colaboradores como usuarios, roles, hash, reloj y función transaccional. La composición conecta implementaciones reales. Eso permite probar decisiones con sustitutos. No significa que todos los servicios sean independientes de SQLite. **Demostrar:** `server/services/instructor-service.js`, `server/composition.js`, `tests/sprint2-instructors.test.js`.

5. **¿Por qué usar Repository?**

   Para mantener las consultas y su parametrización separadas de las reglas, sin construir un CRUD genérico innecesario. **Demostrar:** `server/repositories/capacity-repository.js` y `server/services/capacity-service.js`.

6. **¿Qué patrones ya existían?**

   Repository y Observer estaban presentes en la base integrada. El Observer y el registro durable de eventos son trabajo previo de Franshesco. Esta ampliación conserva su integración y sus pruebas. **Demostrar:** `server/events/observer.js`, `server/services/training-events.js`, `tests/franshesco-events.test.js` y Git en `99736e7`.

7. **¿Por qué no aplicó State con clases?**

   El mapa pequeño `TRANSITIONS` y sus guardas resuelven los cinco estados actuales. Introducir una jerarquía no reduce una complejidad demostrada. Se conservaron los 25 pares de prueba. **Demostrar:** `server/constants.js`, `tests/trainings.test.js`.

8. **¿Un instructor es otra entidad independiente?**

   No. Es un usuario con rol instructor. El ID ya estaba referenciado por capacitación; reutilizarlo evita duplicar personas y credenciales. **Demostrar:** `server/migrations/001_initial.sql`, `server/services/instructor-service.js`.

9. **¿Cómo impide que un coordinador cree administradores mediante instructores?**

   El alta fija el rol instructor, rechaza campos ajenos y revisa que el rol no haya recibido permisos adicionales inesperados. La edición rechaza cuentas con privilegios ajenos al ámbito permitido. Revalida dentro de la transacción después del hashing. **Demostrar:** `assertRoleSafe`, `instructor` y `actor` en `server/services/instructor-service.js`.

10. **¿Qué pasa si se edita o desactiva un instructor asignado?**

    Conserva su ID y las referencias de las capacitaciones. Se impide una nueva asignación si está inactivo. La desactivación o cambio de contraseña revoca sus sesiones. El reemplazo o la desasignación siguen el PUT de capacitación ya existente. **Demostrar:** `tests/sprint2-instructors.test.js`, `tests/ui.spec.ts` y `server/services/instructor-service.js`.

11. **¿Cómo se calcula el cupo disponible?**

    Capacidad máxima menos cantidad de inscripciones con estado `inscrito`. Las canceladas no ocupan cupo. Si el conteo excede el máximo, se rechaza el estado incoherente en vez de esconderlo con cero. **Demostrar:** `calculateAvailableSeats` y `findCapacity` en los módulos de capacidad.

12. **¿Qué ocurre cuando se reduce la capacidad?**

    Debe seguir siendo un entero de 1 a 10000 y no puede quedar debajo del conteo activo. El servicio lo comprueba en transacción y un trigger lo protege también en SQL directo. **Demostrar:** `server/services/training-service.js`, trigger `trainings_capacity_update` en `004_capacity.sql`.

13. **¿Cómo evita sobreinscripciones concurrentes?**

    El consumidor debe validar y escribir dentro de `BEGIN IMMEDIATE`. SQLite serializa los escritores y los triggers vuelven a comprobar la invariante en inserciones y reactivaciones/movimientos. Dos conexiones aisladas compiten por el último lugar y solo una lo obtiene. **Demostrar:** `tests/sprint2-capacity.test.js` y `004_capacity.sql`.

14. **¿CP-04 ya prueba un endpoint de inscripción?**

    No. Prueba el puerto de capacidad y la escritura SQL aislada. La API de inscripción le corresponde a Franshesco y sigue pendiente de integrar. Las etiquetas 201/409 del ensayo con workers representan resultados del arnés, no respuestas HTTP recibidas. **Demostrar:** cuerpo de la prueba CP-04 y `docs/evidencias/sprint2/adel/NOTAS_INSTRUCTORES_CUPOS.md`.

15. **¿Qué es una transacción?**

    Es un límite atómico: o se confirman todas las escrituras o se revierten. Aquí `transaction` abre `BEGIN IMMEDIATE`, ejecuta un callback síncrono y hace COMMIT o ROLLBACK. **Demostrar:** `server/db.js`.

16. **¿Cómo demuestra rollback?**

    Una prueba induce un fallo de auditoría en una base ficticia y verifica que la entidad nueva tampoco existe. El rechazo y la ausencia de filas parciales son efectos observables. **Demostrar:** pruebas de rollback en `tests/commercial.test.js` y `tests/sprint2-sessions.test.js`.

17. **¿Por qué no usar un callback asíncrono en esa transacción?**

    La conexión es `DatabaseSync` y el helper exige completar las escrituras antes del COMMIT. Una promesa dejaría el trabajo fuera del límite esperado; el helper la rechaza. El hashing se realiza antes y se revalida autorización dentro. **Demostrar:** `transaction` e `instructor-service.js`.

18. **¿Qué garantiza la integridad referencial?**

    Las claves foráneas de SQLite con `PRAGMA foreign_keys=ON` impiden IDs inexistentes. Las restricciones únicas impiden pares duplicados. El módulo de asistencia futuro debe añadir además la regla de misma capacitación entre inscripción y sesión. **Demostrar:** `server/db.js`, migraciones 004–006.

19. **¿Por qué migraciones incrementales?**

    Permiten evolucionar el esquema conservando datos e IDs. Cada archivo se aplica una vez y queda registrado en `schema_migrations` dentro de su transacción. No se borra la base para arreglar una migración. **Demostrar:** `createDatabase` y `tests/sprint2-migrations.test.js`.

20. **¿Cómo se evita perder datos de la base de trabajo?**

    Las pruebas usan memoria o archivos temporales propios. No abren `DATABASE_PATH` de trabajo. Para una aplicación operativa de migraciones se requiere respaldo consistente y control de escritores. Esta sesión no presenta una migración sobre datos reales como evidencia. **Demostrar:** `tests/helpers.js`, `tests/sprint2-migrations.test.js`, README técnico.

21. **¿Cómo se identifican marcas duplicadas?**

    Una clave interna normaliza Unicode, espacios y mayúsculas. Su unicidad se comprueba en servicio y SQLite. Es una propuesta provisional porque no había un identificador empresarial aprobado; no se inventó un RUC obligatorio. **Demostrar:** `brandNameKey` en `commercial-validation.js`, `005_commercial_catalogs.sql`, `NOTAS_CATALOGOS.md`.

22. **¿Qué sucede al desactivar una marca?**

    Cambia su estado y se conservan asociaciones históricas. No se permiten nuevas asociaciones con una marca inactiva. La capacitación sigue siendo válida sin marca. **Demostrar:** `createCommercialService().updateBrand/associate` y `tests/commercial.test.js`.

23. **¿Una capacitación tiene que pertenecer a una campaña?**

    No. La relación está en `training_campaigns`, sin campo obligatorio en `trainings`. La cardinalidad muchos a muchos es provisional y evita fijar un único vínculo en la tabla histórica; requiere validación de negocio. **Demostrar:** `005_commercial_catalogs.sql`, `NOTAS_CATALOGOS.md`.

24. **¿Qué valida de una campaña?**

    Nombre, fechas reales y orden del período; se acepta un día. No se bloquean superposiciones sin una política aprobada. Una asociación exige ambas entidades existentes y capacitación editable. **Demostrar:** `parseCampaignInput`, servicio comercial y `tests/commercial.test.js`.

25. **¿Qué aporta la tabla de sesiones?**

    Identifica cada encuentro con un ID persistido, capacitación, fecha, título y horas. Permite que asistencia use una referencia real. No fabrica sesiones para capacitaciones históricas. **Demostrar:** `006_training_sessions.sql`, `session-service.js`.

26. **¿Se permiten dos sesiones el mismo día?**

    El contrato actual mantiene `UNIQUE(training_id,date)`, es decir, una sesión por día por capacitación. Cambiar la granularidad requiere acuerdo y migración explícitos; no se lo presenta como una decisión confirmada del cliente. **Demostrar:** migración 006 y contratos.

27. **¿Cómo mantiene compatibilidad con solicitudes anteriores de sesiones?**

    La solicitud `{date,title}` sigue siendo válida. Las horas opcionales heredan el horario de la capacitación cuando se omiten. Las respuestas añaden los campos horarios persistidos. **Demostrar:** `session-validation.js`, `tests/sprint2-sessions.test.js`.

28. **¿Qué pasa si se cambia el período de una capacitación con sesiones?**

    Se rechaza si deja alguna sesión fuera de fecha u horario. Se conserva la información en lugar de mover sesiones silenciosamente. Un servicio y trigger resguardan esa invariante. **Demostrar:** guardia de `training-service.js` y `trainings_preserve_sessions` en 006.

29. **¿Qué significa REST en este proyecto?**

    Los recursos se identifican por URL y los métodos expresan consulta, creación o actualización. GET de campañas consulta; POST crea; PUT de una relación establece el vínculo de forma idempotente. Se conserva el contrato existente, sin rutas duplicadas para asignar instructor. **Demostrar:** `server/routes/commercial.js`, `server/routes/trainings.js`.

30. **¿Cómo se protege una mutación?**

    La sesión usa cookie HttpOnly y el servidor exige token CSRF en mutaciones autenticadas. También aplica permisos y alcance de registro. La interfaz no decide la autorización definitiva. **Demostrar:** `server/auth/session-middleware.js`, `server/security.js`, `tests/security.test.js`.

31. **¿Qué diferencia una prueba unitaria de una de integración?**

    La unitaria aísla una regla o servicio con colaboradores controlados. La integración atraviesa componentes reales, por ejemplo API, servicio, repositorio y SQLite. Usar el mismo runner no las convierte en la misma categoría. **Demostrar:** `tests/sprint2-session-rules.test.js` frente a `tests/sprint2-sessions.test.js`.

32. **¿Qué hace assert?**

    Convierte una expectativa en una comprobación que falla si no se cumple. Comparar cupos, estructura devuelta o conteo de filas permite detectar defectos. Un `console.log` sin aserción no hace fallar la suite por un resultado incorrecto. **Demostrar:** `assert.equal`, `assert.deepEqual` y `assert.throws` en las pruebas nuevas.

33. **¿Aplicó TDD de verdad?**

    Hay RED registrado para las rutas nuevas de instructores, marcas y sesiones: la prueba esperaba 201 y obtuvo 404 antes de implementar. Se conservó esa salida y luego GREEN. No se afirma un REFACTOR adicional sin evidencia ni TDD para todo el desarrollo. **Demostrar:** archivos RED/GREEN de `docs/evidencias/sprint2/adel/`.

34. **¿Cómo comprobó que no afectó el trabajo de sus compañeros?**

    Conservó las pruebas recibidas y ejecutó la suite completa, build y Playwright. La comparación inicial/final y los registros muestran el resultado real. Eso aporta regresión técnica, sin sustituir revisión humana o integración con pantallas futuras. **Demostrar:** `docs/PRUEBAS.md`, evidencias iniciales/finales y `resultados.tex` del informe.

35. **¿Cómo se ejecutan las pruebas en GitHub Actions?**

    El workflow prepara Node 24, instala con `npm ci` y ejecuta `npm run check`, que incluye backend y build. Las pruebas nuevas cumplen el patrón `.test.js`. Playwright todavía no forma parte del workflow inspeccionado; se deja para coordinar con Franshesco. **Demostrar:** `.github/workflows/ci.yml`, `package.json`.

36. **¿GitHub Actions ya aprobó sus cambios?**

    No se acredita una ejecución remota de estos cambios. Los resultados son locales y no se hizo push. Un archivo workflow correcto no equivale a una ejecución remota verde. **Demostrar:** propuesta de PR y registros locales.

37. **¿Por qué un PR y no publicar directamente en main?**

    El PR permite revisar diferencias, pruebas, contratos y decisiones con el equipo antes de integrar. Los cambios se prepararon en la rama individual; commits, push y merge requieren autorización. **Demostrar:** `git branch --show-current`, propuesta de commits/PR y DoD en `docs/PROCESO_DESARROLLO.md`.

38. **¿Puede llamar «Hechas» a las historias verificadas?**

    Solo cuando cumplan también revisión humana e integración real. Las pruebas locales acreditan comportamiento técnico concreto; las reglas provisionales y las dependencias se mantienen visibles. **Demostrar:** DoD y límites del informe.

39. **¿Qué falta coordinar con Daniela y Franshesco?**

    Daniela debe consumir los contratos desde su frontend. Franshesco debe integrar inscripción con la transacción/guarda de capacidad y asistencia con IDs de sesión y validación de misma capacitación. El documento ofrece campos, errores, permisos y ejemplos; no afirma que ya exista esa integración. **Demostrar:** `docs/CONTRATOS_API_ADEL_SPRINT2.md`.

40. **¿Dónde está el PDF y por qué puede faltar?**

    No se generó un PDF nuevo porque no se encontró compilador LaTeX. Se entrega el proyecto autónomo para Overleaf, con escudo, código literal, diagramas y referencias, más instrucciones de compilación. No se reutiliza un PDF antiguo como si fuera actual. **Demostrar:** `docs/latex/sprint2_adel/README.md` y `evidencias/herramientas-informe.txt`.
