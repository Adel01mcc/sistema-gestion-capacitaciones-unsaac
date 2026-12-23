# Despliegue de Paz Sur en Render y Supabase

## Actualización Sprint 3 — 22/12/2026

El usuario informa que el servicio ya está desplegado. Para publicar el nuevo
incremento no hay que crear otro servicio: seguir los pasos manuales y la
demostración de [SPRINT_3_ENTREGA.md](franshesco/SPRINT_3_ENTREGA.md).
`npm start` aplica automáticamente las migraciones pendientes y procesa avisos.
La integración conserva `003_attendance.sql` del equipo y utiliza `004_sprint3.sql`.
Se retiró la definición duplicada de asistencia identificada en la
[revisión inicial](franshesco/REVISION_RAMAS_2026-12-22.md).
No hay variables obligatorias nuevas. Los PDFs viven en PostgreSQL.
`npm run verify:deployment` comprueba la versión del Sprint 3, PostgreSQL, HTML y JavaScript. Con `EXPECTED_COMMIT` exige además que `/api/health` informe ese mismo SHA en Render.
Para cada publicación se comprueba el SHA en Actions y en el servicio. El temporizador de recordatorios no funciona
mientras Render Free mantenga el servicio suspendido.

Los apartados siguientes documentan la preparación del despliegue previo.

Preparación AD-76 del 18/12/2026 para `dev/franshesco`. React/TypeScript/Vite,
Node 24.18.0, Express, Zod y pg. Un Web Service gratuito de Render sirve la
interfaz compilada y /api. La información y las sesiones permanecen en el
PostgreSQL existente de Supabase, mediante Session Pooler, puerto 5432 y esquema
privado `paz_sur`.

El usuario comprobó localmente el acceso al administrador y el guardado de una
capacitación. Esta auditoría confirmó la conexión TLS con validación de CA,
las dos migraciones, 16 tablas de aplicación y schema_migrations, y cuatro
cuentas con hashes scrypt mediante consultas de solo lectura.

## Certificado local permanente

El certificado `supabase.crt` de la raíz es una CA pública y carece de clave
privada. Se conserva como configuración del proyecto, ignorada por Git junto
con .env. Render recibe su copia mediante Secret Files.

El .env privado conserva DATABASE_URL y ya incluye esta configuración.

```dotenv
DB_SCHEMA=paz_sur
DB_SSL=verify-full
DB_SSL_ROOT_CERT=./supabase.crt
HOST=127.0.0.1
PORT=3001
NODE_ENV=development
```

server/db.js carga la CA para pg con `rejectUnauthorized: true`. La conexión
deja de depender de ejecutar `export NODE_EXTRA_CA_CERTS` en cada terminal.
Desde Git Bash, ejecutar `npm run dev` en la raíz del repositorio. La interfaz
se abre en http://127.0.0.1:5173 y /api/health de los puertos 3001 y 5173 debe
responder con estado ok y motor postgresql.

La base compartida ya está preparada. El despliegue utiliza sus registros
existentes. La semilla queda reservada a fixtures o demostraciones vacías
preparadas expresamente para ese fin.

## Rotar las credenciales de demostración antes de publicar

La contraseña expuesta debe retirarse de las cuatro cuentas que compartían
la clave original de la semilla. El propietario elige las claves nuevas.

1. Entrar como administrador desde la interfaz local.
2. En Usuarios, editar coordinación, instructor y participante. Asignar una
   contraseña nueva y distinta a cada cuenta en Nueva contraseña, de 12 a 128
   caracteres, y guardar.
3. Cambiar la contraseña del administrador al final. La sesión se revoca al
   guardar. Entrar de nuevo con la contraseña nueva y comprobar el panel.
4. Compartir las nuevas credenciales mediante un canal privado y retirar el
   valor antiguo de SEED_ADMIN_PASSWORD del .env después del cambio.

El formulario existente valida la clave, genera un hash scrypt y revoca las
sesiones en una transacción. Las pruebas aisladas comprueban que la sesión
anterior pierde acceso y que la clave nueva permite entrar. Cambiar una
variable de semilla por sí solo conserva el hash de una cuenta ya creada.
La auditoría comprobó que la contraseña local de la base y la de demostración
son distintas. Esta preparación deja la rotación de las cuentas compartidas
al propietario, antes de confirmar la publicación.

## Variables exactas en Render

| Variable | Valor o procedencia |
|---|---|
| NODE_ENV | `production` |
| HOST | `0.0.0.0` |
| TRUST_PROXY_HOPS | `1`, configuración inicial del proxy de entrada |
| DATABASE_URL | Conexión privada existente desde Supabase → Connect → Session pooler, completando sus credenciales reales |
| DB_SCHEMA | `paz_sur` |
| DB_SSL | `verify-full` |
| DB_SSL_ROOT_CERT | `/etc/secrets/supabase.crt` |

Render proporciona PORT. .nvmrc fija Node 24.18.0, también usado por CI.
La contraseña dentro de DATABASE_URL requiere codificación URL para caracteres
especiales. Conservar el usuario, host y puerto exactos del Session Pooler.
Las credenciales PostgreSQL pertenecen al servidor. PG_TEST_* configura las
pruebas aisladas. VITE_SUPABASE_* corresponde a integraciones mediante las APIs
de Supabase. El sistema actual autentica con Express y sus propias tablas.

## Preparar el certificado en el Dashboard

El Blueprint referencia un Environment Group externo llamado exactamente
`paz-sur-supabase`. Prepararlo primero en el mismo workspace de Render.

1. Crear el Environment Group desde el Dashboard.
2. En Secret Files → Add file, usar el nombre `supabase.crt`.
3. Pegar el contenido completo del certificado público local, incluyendo las
   líneas de inicio y fin PEM, y guardar.

Render monta el archivo en /etc/secrets/supabase.crt. La referencia fromGroup
permite disponer del certificado desde el primer arranque. DATABASE_URL se
introduce como secreto del servicio durante la creación, mediante sync: false.

## Desplegar con New Blueprint

La opción recomendada es **New → Blueprint**, utilizando render.yaml de Git.

1. Conectar al Dashboard la cuenta GitHub con acceso al repositorio
   sistema-gestion-capacitaciones-unsaac.
2. Preparar el grupo y certificado del apartado anterior.
3. Abrir New → Blueprint, elegir el repositorio, la rama **dev/franshesco** y
   el archivo render.yaml en la raíz.
4. Revisar el único recurso, el Web Service Node paz-sur-capacitaciones, con
   plan **Free**. La base existente permanece en Supabase.
5. Introducir DATABASE_URL cuando Render solicite el secreto.
6. Revisar la configuración y confirmar el despliegue desde el Dashboard.

| Campo | Valor |
|---|---|
| Service Type | Web Service |
| Runtime | Node |
| Branch | dev/franshesco |
| Plan | Free |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | /api/health |
| Auto-Deploy | After CI Checks Pass |

package.json ya está en la raíz del repositorio. Esa es la carpeta raíz del
servicio. La confirmación en el Dashboard inicia el primer despliegue y queda
a cargo del usuario. También se puede usar New → Web Service introduciendo
manualmente los mismos valores y vinculando el grupo del certificado.

## Comprobación pública

Cuando Render indique Live.

1. Abrir https://<servicio>.onrender.com/api/health y comprobar respuesta 200,
   estado ok y motor postgresql.
2. Entrar a la interfaz desde ese mismo dominio HTTPS con las claves nuevas.
3. Consultar el panel, registrar y editar una capacitación ficticia y actualizar
   el navegador. Express sirve dist/ y entrega index.html para las rutas SPA.
   Las rutas API mantienen respuestas JSON.
4. Comprobar persistencia de sesión al actualizar e invalidación al cerrar
   sesión. Reiniciar el servicio y consultar el registro para verificar
   persistencia en Supabase.

Las cookies usan HttpOnly, SameSite=Lax y Secure en producción. Las mutaciones
autenticadas requieren CSRF. React llama a /api mediante URLs relativas y
comparte origen con Express. Se conserva el acceso de misma procedencia.
TRUST_PROXY_HOPS limita los saltos confiados para HTTPS y dirección del cliente.
Se probó un salto. La cadena real del proveedor se comprueba al publicar y,
si presenta varios saltos, se ajusta el valor a esa cadena verificada para
conservar el límite de login por cliente. El contador de intentos reside en
memoria y se reinicia con el proceso. Las sesiones se guardan en PostgreSQL.

## Migraciones y diagnóstico

El arranque comprueba dist/index.html y abre PostgreSQL antes de escuchar HTTP.
Las migraciones se serializan con bloqueo asesor y son transaccionales. Las
versiones aplicadas se conservan y sus checksums se verifican.

Se corrigió la diferencia CRLF/LF entre Windows y Render. El ejecutor acepta
ambas representaciones del mismo SQL y calcula los nuevos checksums sobre LF.
La regresión comprueba que los cambios SQL reales siguen rechazándose y que
los registros previos conservan sus checksums. .gitattributes fija LF para SQL.
La preparación conserva los archivos SQL existentes y los datos compartidos.

Consultar Logs de Render ante un fallo.

| Código | Comprobación |
|---|---|
| SELF_SIGNED_CERT_IN_CHAIN | CA correcta, Secret File completo y DB_SSL_ROOT_CERT |
| ENOENT | Existencia y ruta del certificado |
| ECONNREFUSED, ENOTFOUND o timeout | Host, puerto, estado de Supabase y conectividad |
| 28P01 | Credenciales PostgreSQL |
| STARTUP_ERROR | Conexión y estado/checksums de migraciones |
| FRONTEND_BUILD_MISSING | Build y existencia de dist/index.html |
| EADDRINUSE | Puerto ocupado en el entorno local |

Los logs de arranque informan códigos y omiten consultas, contraseñas, cookies
y cadenas completas. El 502 anterior carece de un registro original que permita
atribuir una causa única. Express no genera ese estado en el código revisado.
Un proxy puede devolverlo cuando el backend todavía no escucha, se reinicia o
falla por conexión/TLS. Se verificaron el recorrido local y el login en la
prueba de producción aislada después de corregir la configuración.

## Actualizar el sistema

1. Guardar los cambios en dev/franshesco y ejecutar npm run check y
   npm run test:ui contra la base aislada.
2. Revisar el diff y los secretos, crear el commit y subir esa rama a GitHub.
3. GitHub Actions prepara PostgreSQL aislado, ejecuta backend/build y los casos
   Chromium. Render espera a que los checks se aprueben.
4. Revisar el despliegue en Render y comprobar health, login y un flujo desde
   la URL pública.

Las migraciones futuras se agregan como versiones nuevas. Al cambiar la conexión
o el certificado, actualizar los secretos en Render y elegir Save and deploy
o Save, rebuild, and deploy según corresponda.

## Resultados y límites

Se verificaron instalación limpia y build aislados, npm start con producción y
puerto asignado, frontend, API, cookies, CSRF, panel, alta/edición, reinicio,
persistencia de sesión y capacitación, y logout. También se simuló el checkout
Linux con SQL LF frente a checksums previos Windows. Las escrituras usaron una
base local aislada. Supabase recibió consultas de solo lectura.

Los comandos, resultados y reintentos están en [PRUEBAS.md](PRUEBAS.md).
render.yaml pasó la validación contra el esquema JSON oficial de Render.
La creación del servicio y la comprobación HTTPS pública corresponden al
primer despliegue realizado por el usuario.

Render Free se suspende después de 15 minutos sin tráfico y puede tardar
aproximadamente un minuto en reactivarse. La disponibilidad de PostgreSQL depende
también del proyecto y plan de Supabase. La información importante reside en
PostgreSQL. El frontend se reconstruye desde Git en cada build.

Fuentes oficiales consultadas el 18/12/2026.

- [Blueprint y validación](https://render.com/docs/blueprint-spec).
- [Variables, Secret Files y Environment Groups](https://render.com/docs/configure-environment-variables).
- [Web Services y puerto](https://render.com/docs/web-services).
- [Versión de Node](https://render.com/docs/node-version).
- [Límites gratuitos](https://render.com/docs/free).
- [Express detrás de proxies](https://expressjs.com/en/guide/behind-proxies/).
- [Conexión PostgreSQL de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres).
