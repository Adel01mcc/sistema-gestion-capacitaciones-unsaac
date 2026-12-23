import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const chapterPath = 'docs/latex/capitulos/09_migracion_mariadb.tex';
const chapter = readFileSync(chapterPath, 'utf8');
const main = readFileSync('docs/latex/main.tex', 'utf8');
const inclusion = '\input{capitulos/09_migracion_mariadb}';
assert.equal(main.split(inclusion).length - 1, 1);
assert.ok(main.indexOf(inclusion) > main.indexOf('\input{capitulos/09_refactorizacion_franshesco}'));
assert.ok(main.indexOf(inclusion) < main.indexOf('\input{capitulos/10_resultados}'));
const environments = [];
for (const token of chapter.matchAll(/\\(begin|end)\{([^}]+)\}/g)) {
  if (token[1] === 'begin') environments.push(token[2]);
  else assert.equal(environments.pop(), token[2]);
}
assert.equal(environments.length, 0);
let references = 0;
for (const reference of chapter.matchAll(/\\path\{([^}]+)\}/g)) {
  // Las rutas privadas solo se nombran. La fuente SQLite ausente se documenta,
  // sin exigir que exista ni abrirla como parte de esta comprobación.
  if (reference[1].startsWith('.env') || reference[1] === 'data/paz-sur.sqlite') continue;
  assert.ok(existsSync(reference[1]), `Referencia pública ausente: ${reference[1]}`);
  references++;
}
const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
const guide = readFileSync('docs/MIGRACION_MARIADB.md', 'utf8');
for (const command of guide.matchAll(/npm\.cmd run ([\w:]+)/g)) assert.ok(scripts[command[1]], `Script inexistente: ${command[1]}`);
const historical = 'docs/latex/sprint2_adel';
assert.match(readFileSync(`${historical}/README.md`, 'utf8'), /Nota histórica.*14\/12\/2026/);
assert.match(readFileSync(`${historical}/codigo/server/db.js`, 'utf8'), /node:sqlite/);
let copies = 0;
for (const line of readFileSync(`${historical}/FUENTES_SHA256.txt`, 'utf8').split(/\r?\n/)) {
  const entry = line.match(/^([a-f0-9]{64})  (.+)  <- /);
  if (!entry) continue;
  const digest = createHash('sha256').update(readFileSync(`${historical}/${entry[2]}`)).digest('hex');
  assert.equal(digest, entry[1], `Snapshot histórico alterado: ${entry[2]}`);
  copies++;
}
const archive = 'docs/latex/Sprint_2_Adel_Merma_Overleaf.zip';
assert.ok(existsSync(archive));
console.log('Fecha Lima: 2026-12-14');
console.log('Comando: node docs/evidencias/mariadb/verificar-latex-fuentes.mjs');
console.log(`Capítulo incluido una vez, antes de resultados; entornos cerrados; ${references} referencias públicas existentes.`);
console.log('Comandos del documento presentes en package.json; no se leyeron archivos privados.');
console.log(`Snapshot histórico SQLite: ${copies} copias coinciden con su manifiesto, sin comparar contra el código MariaDB activo.`);
console.log(`ZIP histórico SHA-256: ${createHash('sha256').update(readFileSync(archive)).digest('hex')}`);
console.log('ExitCode: 0');
console.log('Límite: validación estática, sin compilación LaTeX ni inspección visual de un PDF.');
