# Revisión técnica por IA — PostgreSQL y alta inicial

17/12/2026, America/Lima. Lectura de `server/db.js`,
`server/bootstrap-admin.js`, `tests/database.js`, `.env.example`, scripts npm,
workflow, rutas de autenticación y guía Supabase. No es revisión humana.

**Resultado final:** R-PG-01 corregido y revalidado; sin hallazgos materiales
abiertos en este alcance.

## Hallazgo material R-PG-01 — esquema con mayúsculas (medio, cerrado)

En la primera revisión, la validación aceptaba `DB_SCHEMA` con mayúsculas y el
migrador creaba su nombre entre comillas, mientras `pool.options` fijaba
`search_path` sin comillas. PostgreSQL convertía ese identificador a minúsculas:
podía consultar otro esquema existente o no encontrar las tablas creadas. No
afectaba al valor predeterminado `paz_sur`.

Reproducción aislada real: crear una fixture sin migraciones, abrir un segundo
pool con el mismo nombre de esquema convertido a mayúsculas y consultar
`SELECT current_schema()`. No se utilizaron datos de trabajo ni credenciales
remotas; ambos pools se cerraron y la fixture se limpió. Resultado:

```json
{"requestedSchemaRespected":false,"usedDifferentExistingSchema":true}
```

Raíz corrigió `validSchema` en los dos puntos de entrada: `databaseConfig`
y `createDatabase` rechazan esquemas con mayúsculas antes de construir el pool.
La validación de `DB_DATABASE` conserva los identificadores admitidos. Se leyó
`final-config-review.txt`: 11 pruebas de configuración/core aprobadas, código 0.

El revisor repitió las dos llamadas con `Paz_Sur` mediante
`node --input-type=module`, usando `assert.throws` para configuración y
`assert.rejects` para constructor. Código 0, sin abrir conexión ni modificar
datos. Resultado real:

```json
{"envUppercaseSchemaRejected":true,"explicitUppercaseSchemaRejected":true}
```

## Controles sin otros hallazgos materiales

- `DATABASE_URL` prevalece sobre host, puerto, usuario, contraseña y base de los
  campos separados. Solo admite protocolos PostgreSQL. La conexión remota exige
  TLS con `rejectUnauthorized: true`; `require` también valida el certificado.
  Las URL inválidas se rechazan sin incluir su contenido en el mensaje.
- No se encontraron conexiones ni claves PostgreSQL/Supabase en `src/`.
  `.env.example` contiene campos vacíos y ejemplos; `.env.*` está ignorado.
  Vite utiliza host/puerto del servidor para el proxy, sin inyectar credenciales.
- La guía diferencia la cuenta que administra Supabase de la identidad de Paz
  Sur. No presenta registro en Google/Supabase ni login OAuth como realizados.
- `db:admin` es una consola del servidor: fija el primer administrador activo,
  reutiliza validaciones/hash/auditoría y bloquea la fila administrativa antes de
  comprobar si existe otro. Los dos callbacks usan la misma transacción; no hay
  un endpoint público de autorregistro privilegiado. Las siguientes cuentas se
  gestionan mediante rutas autenticadas de usuarios y roles.
- Las fixtures usan exclusivamente `PG_TEST_*`, exigen una base dedicada y
  crean esquemas aleatorios. La limpieza valida su nombre y elimina solo el
  esquema propio. CI configura un servicio efímero, credenciales ficticias,
  instalación reproducible, pruebas/build y Playwright; no usa secretos cloud.

## Evidencia y límites

Se leyeron `final-check-first.txt`/estado: 153 aprobadas, 0 fallos/omitidas y
build exitoso, código 0; `final-ui.txt`/estado: 14 aprobadas, código 0. Son las
ejecuciones locales de la entrega, no una nueva suite ejecutada por este revisor.
Las ejecuciones adicionales del revisor fueron la reproducción aislada de
R-PG-01 y su revalidación dirigida después de la corrección. El revisor no
amplió la suite ni modificó código del producto.

No se conectó a un proyecto Supabase real, no se comprobó un handshake TLS
remoto ni la configuración real de su Data API/cuenta. No se acredita una
ejecución remota de GitHub Actions, despliegue o revisión humana. Los secretos
privados del equipo no se leyeron ni se incluyeron en esta nota.
