> Actualización del17/12/2026: este material se conserva como antecedente. El motor vigente es PostgreSQL preparado para Supabase; consultar docs/SUPABASE_POSTGRESQL.md y el README principal.

# Informe individual de Adel — Sprint 2

> **Nota histórica — 14/12/2026:** este informe y su ZIP documentan la entrega del **13/12/2026 con SQLite**. El proyecto activo migró después a **MariaDB**; consulta [la documentación actual](../../MIGRACION_MARIADB.md) y [el capítulo de migración](../capitulos/09_migracion_mariadb.tex). Se conservan las copias de código, pruebas y evidencias del día 13 y el ZIP original, sin reinterpretar sus cifras como resultados de MariaDB. Los comandos de preparación/verificación de fuentes descritos abajo corresponden a aquel árbol: **no ejecutes el preparador contra el código actual para reconstruir la entrega histórica**, porque reemplazaría sus copias. Para compilar esa entrega utiliza las fuentes conservadas o el ZIP existente. El verificador que compara contra el repositorio activo puede detectar diferencias esperadas tras la migración; eso no convierte el informe histórico en una evidencia nueva.

Fecha de preparación: **13/12/2026, America/Lima**. Implementación y documentación asistidas por Codex; revisión humana e integración a `main` pendientes de realizar.

`main.tex` es el informe individual. Conserva la carátula institucional y reutiliza el escudo ya existente en `docs/presentacion/imagenes/escudo-unsaac.png`. El docente y la facultad siguen la solicitud vigente. El código **231446** fue confirmado por el usuario durante esta sesión; no se atribuye su procedencia a los informes históricos, donde no se localizó.

## Compilar en Overleaf

El paquete `docs/latex/Sprint_2_Adel_Merma_Overleaf.zip` contiene las fuentes ya preparadas. Puede subirse directamente como proyecto nuevo de Overleaf; no necesita instalar Node ni ejecutar el preparador dentro de Overleaf.

1. Si se parte del repositorio, ejecutar `node docs/latex/sprint2_adel/preparar-fuentes.mjs` desde su raíz. Copia fuentes reales del backend y evidencias, sin abrir `.env` ni bases de datos. En el paquete ZIP este paso ya está realizado.
2. Subir el contenido completo de `docs/latex/sprint2_adel/` a un proyecto de Overleaf.
3. Seleccionar `main.tex` como documento principal y **pdfLaTeX** como compilador. Ejecutar Recompile; BibTeX se ejecuta automáticamente cuando corresponde.
4. Descargar el PDF y guardarlo como `Sprint_2_Adel_Merma.pdf` en esta carpeta. Revisar visualmente portada, tablas, diagramas y fragmentos antes de usarlo como entrega final.

Comprobación de fuentes dentro del repositorio:

```powershell
node docs/latex/sprint2_adel/preparar-fuentes.mjs
node docs/latex/sprint2_adel/verificar-fuentes.mjs
```

El verificador comprueba archivos referenciados, rangos reales de fragmentos, cierre de entornos, claves bibliográficas, los 23 apartados, seis diagramas y al menos 25 preguntas. También compara SHA-256 de las copias con sus fuentes actuales. Su salida queda en `evidencias/verificacion-fuentes.txt`; no evalúa el diseño final de un PDF.

Alternativa local, si ya está instalado LaTeX:

```powershell
Set-Location docs/latex/sprint2_adel
pdflatex -interaction=nonstopmode -halt-on-error main.tex
bibtex main
pdflatex -interaction=nonstopmode -halt-on-error main.tex
pdflatex -interaction=nonstopmode -halt-on-error main.tex
Copy-Item main.pdf Sprint_2_Adel_Merma.pdf
```

No se encontró `pdflatex`, `xelatex`, `latexmk`, `pdftoppm` ni `pdfinfo` en el entorno consultado. **No se generó ni se afirma la existencia de un PDF nuevo.** La verificación local de fuentes comprueba dependencias del documento, no sustituye una compilación LaTeX o la inspección visual del PDF. Registro: `evidencias/herramientas-informe.txt`.

## Material para exposición

- `GUION_EXPOSICION_ADEL.md`: guion de 10–12 minutos y versión de cinco minutos; duración estimada, sin ensayo cronometrado.
- `PREGUNTAS_Y_RESPUESTAS.md`: preguntas sustentadas en archivos del proyecto.
- `diagramas/`: seis fuentes Mermaid editables; las figuras del informe se dibujan con TikZ, sin dependencias externas de conversión.
- `imagenes/`: escudo conservado y capturas reales de regresión inicial/final, con datos ficticios. La interfaz mostrada pertenece a los aportes previos del equipo.
- `DICCIONARIO_DATOS.md`: tablas incorporadas y contrato compartido con participantes/asistencia.
- `codigo/`: copias literales para compilar fuera del repositorio; `FUENTES_SHA256.txt` permite cotejarlas.
- `evidencias/`: copia de las salidas reales conservadas en `docs/evidencias/sprint2/adel/`.

El documento distingue lo recibido en `99736e7`, lo ampliado en esta sesión y los acuerdos de negocio provisionales. Ninguna cifra histórica reemplaza la ejecución actual y ninguna historia se declara «Hecha» sin la revisión humana e integración exigidas por la DoD.
