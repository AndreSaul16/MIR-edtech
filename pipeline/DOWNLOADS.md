# Fuentes y publicación — 2026-11-07

Trabajo limitado a `pipeline/` y `content/`. Python 3.10 (`pipeline/.venv`), **sin
Anthropic, sin clave API y sin llamadas de pago**. No se han generado preguntas ni
explicaciones. Año = año del examen: 2026 usa `anyo=2025` en Sanidad.

| Examen | Preguntas publicadas | WebP | Imágenes pendientes | Anuladas definitivas | Bibliografía |
|---|---:|---:|---:|---|---:|
| 2022 | 210 | 25 | 0 | 120, 126, 189 | — |
| 2023 | 210 | 25 | 0 | 15, 40, 128, 138 | — |
| 2024 | 210 | 25 | 0 | 64, 68, 113, 180, 206 | — |
| 2025 | 210 | 0 | 25 (preguntas 1–25) | 15, 26, 28, 56, 162, 186 | — |
| 2026 | 210 | 25 | 0 | 13, 50, 64, 139, 142, 161, 208 | 209 |

Las cinco colecciones están en `content/preguntas-YYYY.json`. Validación estricta
correcta en 2022–2024 y 2026; 2025 pasa **solo** con `--allow-missing-images`.
Sin ese flag, 2025 se rechaza y se enumeran las 25 preguntas afectadas.

## Pregunta 142 de 2025

El texto está completo en la **página PDF 24 (impresa 22)** del cuaderno versión 0.
El «2.» de «mucositis grado 2.» ocupa una línea independiente y el splitter
conservador lo trata como una quinta etiqueta. Se mantiene ese rechazo conservador
para otros casos ambiguos: `overrides/2025.json` contiene la transcripción cotejada
con el texto y con la página renderizada. Conserva las cuatro opciones, incluido
«grado 2.» en la segunda. Está ligada al SHA256 del PDF y no incluye respuesta:
`correcta` se une después desde Sanidad. Resultado: **209 por regex + 1 override**.

## Cuadernillo de imágenes de 2025: sigue sin localizarse una URL oficial válida

Se ha repetido la búsqueda en Sanidad y se ha inspeccionado el JavaScript que usa
el [portal histórico oficial](https://fse.sanidad.gob.es/fseweb/datosAnteriores/cuadernosExamen).
El endpoint real es `getDatosCuadernosExamen`, con `titulacion=M`, `anyo=2024`,
`opcionSelect=I`. Se probaron versiones **-1, 0, 1, 2, 3 y 4**. Las versiones 0–4
entregan exactamente el mismo `Cuaderno_2024_M_I.pdf`: **13.221 bytes, una página
vacía, sin imágenes ni dibujos**. La versión -1 no devuelve un documento JSON.
El catálogo `getVersiones` enumera 0–4, por lo que no hay otra versión publicada allí.

También se probaron estas rutas alternativas, sin obtener PDF:

- `https://fse.sanidad.gob.es/fseweb/public/convocatoria/2024/cuadernos/Cuaderno_2024_M_I.pdf`
- `https://fse.sanidad.gob.es/fseweb/convocatoria/actual/Cuaderno_2024_M_I.pdf`
- `https://www.sanidad.gob.es/areas/profesionesSanitarias/formacionEspecializada/docs/Cuaderno_2024_M_I.pdf`
- Las antiguas rutas JSF de cuadernos y respuestas: devuelven ahora el HTML de la SPA.

Evidencia de las peticiones en `work/research-sources.json` y
`work/research-paths.json` (ignorados por git). El PDF vacío anterior permanece
como `raw/2025/imagenes.pdf.rejected`; nunca se convierte en una imagen clínica.
No se han sustituido imágenes por material inventado ni por otro año.

**Excepción explícita:** `imagen_pendiente?: true` solo es válido si el enunciado
cita una imagen y no hay `imagen`. No acepta false/null/1 ni oculta rutas rotas o
referencias múltiples. El flag se propaga por enlace, validación y publicación;
`work/2025/missing-images.json` y `publish-report.json` enumeran los 25 IDs.
La app queda fuera de este encargo: este campo no implica que su interfaz ya sepa
avisar de la falta de imagen; requiere integración antes de usar esas 25 preguntas.

## Plantillas definitivas: procedencia y comprobación post-impugnaciones

La nueva búsqueda no ha localizado URL original de PDF definitivo en el dominio
Sanidad para ninguno de los cinco años. No se han cambiado las cinco URL null ni
se ha fabricado un PDF. El histórico actual renderiza tablas JSON mediante
`https://fse.sanidad.gob.es/hera/api/datos/convocatoria/getHojaRespuestas`, con
`titulacion=M`, `anyo=YYYY-1`, `version=0`. La sesión es anónima, sin credenciales.

Se han **descargado de nuevo las cinco tablas**. Se comprueban las 210 celdas
numeradas, sin ausencias ni duplicados. `RC_i` explícitamente vacía significa
anulada. El conjunto de anulaciones coincide en todos los años con las plantillas
publicadas tras las impugnaciones (tabla de arriba). En 2026 son siete, incluyendo
139, 142 y la reserva 208: no es la provisional de cuatro anulaciones.

`answer-audit.json` conserva por año la URL primaria, SHA256, anuladas y las fuentes
de corroboración consultadas. `load_key` verifica recibo, host, endpoint, parámetros,
año, versión, marca definitiva y SHA256; además comprueba el cotejo guardado. Un
cambio posterior requiere revisar el cotejo. Al publicar, todas las `correcta` se
comparan otra vez contra esa clave oficial.

Como comprobación adicional se descargó la [copia redistribuida de la plantilla
definitiva de 2026](https://blog.promir.es/wp-content/uploads/2026/02/Respuestas-definitivas-MIR-2026-Version-de-examen-0.pdf),
que se identifica como aprobada definitivamente por la Comisión Calificadora:
**sus 210 respuestas coinciden con el JSON oficial**, incluidas las siete celdas
vacías. Se conserva como `raw/2026/respuestas-mirror.pdf`, no como el PDF original
que falta. El JSON oficial sigue siendo la única fuente de `correcta`.

Corroboración histórica consultada (no se importa ninguna clave de estas noticias):

- [2022: tres anuladas, publicación definitiva tras reclamaciones](https://actasanitaria.com/politica-y-sociedad/sanidad-publica-respuestas-definitivas-examen-mir-2022_2001120_102.html).
- [2023: 15, 40, 128, 138, resolución de impugnaciones](https://isanidad.com/240110/sanidad-anula-cuatro-preguntas-examen-mir-publica-plantilla-definitiva-respuestas-correctas/).
- [2024: 64, 68, 113, 180, 206](https://www.redaccionmedica.com/formacion/mir/20240206/el-examen-mir-carga-con-anulaciones-en-sus-respuestas-definitivas/219834_0.html).
- [2025: seis anuladas, 15, 26, 28, 56, 162, 186](https://isanidad.com/319105/sanidad-publica-las-respuestas-definitivas-del-examen-mir-2025-con-seis-preguntas-impugnadas/).

## Bibliografía de 2026

Sanidad sí publicó un formulario bibliográfico por pregunta. El original directo
no se ha recuperado del portal actual: su menú muestra ya la convocatoria 2027;
el listado de documentos de `anyo=2025` está vacío y las rutas antiguas responden
con la SPA. Las búsquedas por bibliografía y el intento de ruta estática de Sanidad
no devolvieron un PDF válido (`work/research-keys.json`).

Se ha descargado la [copia institucional redistribuida por PROMIR](https://blog.promir.es/wp-content/uploads/2026/01/Referencias-bibliograficas-respuestas-MIR-2026.pdf),
enlazada desde [su página de respuestas](https://blog.promir.es/respuestas-mir/).
Son 428 páginas identificadas como «FORMULARIO PREGUNTAS DE EXAMEN DEL AÑO
2025-26», con membrete del Ministerio. **Es un formulario previo a las
impugnaciones, no una bibliografía definitiva verificada ni una descarga directa
de Sanidad.** La procedencia, URL redistribuida y SHA256 están en `sources.json`
y en el recibo de `raw/2026/bibliografia-mirror.pdf`.

`bibliography.py` coteja las 210 numeraciones y sus enunciados con el examen.
Extrae solo título, autoría bibliográfica, editorial, tomo, edición y páginas;
excluye «AUTOR/A DE LA PREGUNTA», justificaciones y respuestas provisionales.
Conserva las referencias tal como están, sin reparar por conjetura DOI o erratas.
Publica `bibliografia` en **209 preguntas** con aviso de formulario previo a
impugnaciones. La **177** tiene ambos campos de referencias vacíos: se omite el
campo y se informa en `work/2026/bibliography-report.json`. También se conservan
las referencias históricas de las anuladas sin darles una respuesta correcta.
Requiere revisión humana de vigencia/edición y, si aparece, cotejo con el original
oficial actualizado. No se han inventado referencias.

## Clasificación y revisión humana

Se inspeccionaron los enunciados y opciones de versión 0 de 2024–2026 para rellenar
`blocks.json`. Son **rangos inferidos del contenido, no etiquetas oficiales**.
Se excluyen imágenes 1–25, reservas y zonas mixtas sin un bloque claro. 2022–2023
se clasifican enteramente por palabras clave, sin imponerles bloques recientes.
`keywords.json` añade vocabulario/sinónimos clínicos a los nombres de la taxonomía;
`classify.py` normaliza acentos, usa prefijos y pondera más el enunciado que las
opciones, con penalización por términos compartidos. No usa la clave ni la
bibliografía para clasificar. Sin evidencia de tema asigna **General**, añadido a
las 39 asignaturas. Sin evidencia de asignatura usa Medicina Familiar y Comunitaria,
confianza 0, marcada para revisión. Las etiquetas no son una revisión experta.

`work/YYYY/tag-report.json` guarda método, palabras coincidentes y confianza
heurística 0–1 (no probabilidad calibrada). Las etiquetas manuales de `tags.json`
tienen prioridad y deben respetar taxonomía/bloque. Las salidas públicas no llevan
campos de confianza ajenos al modelo.

Están escritas las **cinco muestras reproducibles de 20 preguntas** (semilla=año):
`work/2022/revisar.md` … `work/2026/revisar.md`. Hay que revisar asignatura y tema,
priorizando palabras clave con baja confianza y las zonas mixtas. Estos archivos
son de trabajo y están ignorados por git.

## Ejecución y comprobaciones

```bash
# Revalida las fuentes; exit 1 esperado: faltan cinco PDF originales y el de imágenes 2025.
pipeline/.venv/bin/python pipeline/download.py --timeout 20 --retries 0
# 14 fuentes válidas: 9 PDF y 5 tablas oficiales. Bibliografía se descarga aparte.

for year in 2022 2023 2024 2026; do
  pipeline/.venv/bin/python pipeline/run_year.py "$year" --skip-download
  pipeline/.venv/bin/python pipeline/validate.py "$year"
done
pipeline/.venv/bin/python pipeline/run_year.py 2025 --skip-download --allow-missing-images
pipeline/.venv/bin/python pipeline/validate.py 2025 --allow-missing-images
pipeline/.venv/bin/python -m pytest pipeline/tests -q
```

La publicación vuelve a cotejar la clave, copia las imágenes y reemplaza al final
el índice JSON atómicamente. WebP calidad 80, lado máximo 1600 px, páginas completas,
sin filtros ni inversión. Véase `publication-report.json` para el tamaño final,
conteos y validación por año. Tamaño total de `content/`: **7.357.820 bytes (7,017 MiB)**;
mayor WebP: **154.232 bytes**. Las cinco colecciones contienen **1.050 preguntas**
y hay **100 WebP**. Suite final: **79 pruebas correctas**. No se ha ejecutado build de la app ni realizado commit.
