// Comprobación de solo lectura: nunca ejecuta login, semilla ni migraciones.
async function verify() {
  const base = new URL(process.env.DEPLOYMENT_URL || 'https://paz-sur-capacitaciones.onrender.com');
  if (!['http:','https:'].includes(base.protocol) || base.username || base.password) throw new Error('DEPLOYMENT_URL debe ser una dirección HTTP sin credenciales.');
  const health = await fetch(new URL('/api/health', base), { signal: AbortSignal.timeout(120000) });
  if (!health.ok) throw new Error(`Health respondió HTTP ${health.status}.`);
  const result = await health.json();
  if (result.data?.status !== 'ok' || result.data?.database !== 'postgresql') throw new Error('Health no confirma la aplicación y PostgreSQL.');
  if (result.data.version !== 'sprint3-working-increment') throw new Error('Render todavía no está ejecutando el incremento del Sprint 3.');
  const expected = process.env.EXPECTED_COMMIT;
  if (expected && result.data.commit !== expected) throw new Error('El commit publicado todavía no coincide con el esperado.');
  if (result.data.commit) console.log('Commit en Render', result.data.commit);
  const page = await fetch(base, { signal: AbortSignal.timeout(30000) });
  if (!page.ok || !(page.headers.get('content-type') || '').includes('text/html')) throw new Error('La interfaz no responde correctamente.');
  const html = await page.text();
  const asset = /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
  if (!html.includes('id="root"') || !asset) throw new Error('La respuesta no contiene la interfaz compilada.');
  const script = await fetch(new URL(asset, base), { signal: AbortSignal.timeout(30000) });
  if (!script.ok || !/javascript/.test(script.headers.get('content-type') || '')) throw new Error('El JavaScript compilado no está disponible.');
  await script.arrayBuffer();
  console.log('Despliegue comprobado: health PostgreSQL, versión Sprint 3, HTML y JavaScript disponibles.');
}
await verify().catch(error => { console.error('Verificación incompleta:', error.message); process.exitCode = 1; });
