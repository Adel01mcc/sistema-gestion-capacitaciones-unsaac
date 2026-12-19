import { mkdirSync, copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, relative, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const sources = [];
function copy(source, target) {
  const absolute = resolve(root, source);
  if (!existsSync(absolute)) throw new Error(`Fuente requerida ausente: ${source}`);
  const destination = resolve(here, target);
  if (!destination.startsWith(here + sep)) throw new Error('Destino fuera del informe');
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(absolute, destination);
  sources.push(`${createHash('sha256').update(readFileSync(destination)).digest('hex')}  ${relative(here, destination).replaceAll('\\', '/')}  <- ${source}`);
}
for (const folder of ['server/services', 'server/repositories', 'server/validation', 'server/routes', 'server/migrations']) {
  for (const entry of readdirSync(resolve(root, folder))) {
    if (/\.(js|sql)$/.test(entry)) copy(`${folder}/${entry}`, `codigo/${folder}/${entry}`);
  }
}
for (const file of ['server/db.js', 'server/constants.js', 'server/app.js', 'server/composition.js', '.github/workflows/ci.yml']) copy(file, `codigo/${file}`);
for (const entry of readdirSync(resolve(root, 'tests'))) {
  if (entry.endsWith('.test.js')) copy(`tests/${entry}`, `codigo/tests/${entry}`);
}
copy('docs/presentacion/imagenes/escudo-unsaac.png', 'imagenes/escudo-unsaac.png');
const captureDirectory = 'docs/evidencias/sprint2/adel/imagenes';
if (existsSync(resolve(root, captureDirectory))) {
  for (const entry of readdirSync(resolve(root, captureDirectory))) {
    if (entry.endsWith('.png')) copy(`${captureDirectory}/${entry}`, `imagenes/${entry}`);
  }
}
for (const entry of readdirSync(resolve(root, 'docs/evidencias/sprint2/adel'))) {
  // El registro de este verificador se genera aquí; excluir su copia central
  // evita que actualizarlo invalide el manifiesto que acaba de comprobar.
  if (/\.(txt|json|md)$/.test(entry) && !['verificacion-informe-fuentes.txt', 'paquete-overleaf-verificacion.txt'].includes(entry)) copy(`docs/evidencias/sprint2/adel/${entry}`, `evidencias/${entry}`);
}
writeFileSync(join(here, 'FUENTES_SHA256.txt'), 'Copias literales del árbol de trabajo; no constituyen commits nuevos.\n' + sources.join('\n') + '\n');
console.log(`${sources.length} fuentes copiadas; manifiesto SHA-256 actualizado.`);
