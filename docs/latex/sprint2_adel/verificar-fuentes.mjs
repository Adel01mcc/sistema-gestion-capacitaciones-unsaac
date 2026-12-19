import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const tex = readFileSync(resolve(here, 'main.tex'), 'utf8');
const required = ['resultados.tex', 'referencias.bib', 'imagenes/escudo-unsaac.png', 'README.md', 'GUION_EXPOSICION_ADEL.md', 'PREGUNTAS_Y_RESPUESTAS.md', 'DICCIONARIO_DATOS.md'];
for (const match of tex.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/g)) required.push(match[1]);
for (const match of tex.matchAll(/\\lstinputlisting(?:\[[^\]]*\])?\{([^}]+)\}/g)) if (!match[1].includes('#')) required.push(match[1]);
for (const match of tex.matchAll(/\\fragmento\{([^}]+)\}\{(\d+)\}\{(\d+)\}/g)) {
  const path = `codigo/${match[1]}`;
  required.push(path);
  const lines = readFileSync(resolve(here, path), 'utf8').trimEnd().split(/\r?\n/);
  assert.ok(Number(match[2]) <= lines.length, `Inicio de fragmento fuera de archivo: ${path}`);
  assert.ok(Number(match[3]) <= lines.length, `Fin de fragmento fuera de archivo: ${path}`);
}
for (const path of required) assert.ok(existsSync(resolve(here, path)), `Referencia ausente: ${path}`);
assert.equal([...tex.matchAll(/\\chapter\{/g)].length, 22, 'Deben existir 21 capítulos, más Anexos; Referencias se genera con BibTeX.');
assert.match(tex, /\\bibliography\{referencias\}/);
assert.match(tex, /231446/);
const environments = [];
for (const match of tex.matchAll(/\\(begin|end)\{([^}]+)\}/g)) {
  if (match[1] === 'begin') environments.push(match[2]);
  else assert.equal(environments.pop(), match[2], `Entorno mal cerrado: ${match[2]}`);
}
assert.equal(environments.length, 0, 'Entornos LaTeX sin cerrar');
const bibliography = readFileSync(resolve(here, 'referencias.bib'), 'utf8');
for (const match of tex.matchAll(/\\cite\{([^}]+)\}/g)) {
  for (const key of match[1].split(',')) assert.ok(bibliography.includes(`{${key},`), `Clave bibliográfica ausente: ${key}`);
}
assert.equal(readdirSync(resolve(here, 'diagramas')).filter(name => name.endsWith('.mmd')).length, 6);
const questions = readFileSync(resolve(here, 'PREGUNTAS_Y_RESPUESTAS.md'), 'utf8');
assert.ok([...questions.matchAll(/^\d+\. \*\*/gm)].length >= 25);
let copies = 0;
for (const line of readFileSync(resolve(here, 'FUENTES_SHA256.txt'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([a-f0-9]{64})  (.+)  <- (.+)$/);
  if (!match) continue;
  const content = readFileSync(resolve(here, match[2]));
  assert.equal(createHash('sha256').update(content).digest('hex'), match[1], `Copia modificada: ${match[2]}`);
  const original = readFileSync(resolve(root, match[3]));
  assert.equal(createHash('sha256').update(original).digest('hex'), match[1], `Copia desactualizada respecto al repositorio: ${match[3]}`);
  copies++;
}
const log = `Fecha Lima: 2026-12-13\nComando: node docs/latex/sprint2_adel/verificar-fuentes.mjs\nReferencias de archivo comprobadas: ${required.length}\nEntornos LaTeX cerrados y claves bibliográficas existentes\nCapítulos explícitos: 22 + Referencias generada = 23\nDiagramas Mermaid: 6\nPreguntas: ${[...questions.matchAll(/^\d+\. \*\*/gm)].length}\nCopias verificadas SHA-256: ${copies}\nCódigo universitario: 231446, confirmado por usuario\nExitCode: 0\nLímite: esta comprobación NO compila LaTeX ni inspecciona un PDF.\n`;
writeFileSync(resolve(here, 'evidencias/verificacion-fuentes.txt'), log);
console.log(log);
