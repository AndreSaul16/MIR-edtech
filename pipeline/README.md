# Preparación del contenido MIR

Python 3.10. Todos los comandos de este documento se ejecutan desde la raíz del repositorio.
El pipeline publica bajo `content/`; las descargas y las salidas intermedias permanecen en
`pipeline/raw/` y `pipeline/work/` (ignorados por git). Estado y procedencia: [DOWNLOADS.md](DOWNLOADS.md).

```bash
python3.10 -m venv pipeline/.venv
pipeline/.venv/bin/python -m pip install -r pipeline/requirements.txt
pipeline/.venv/bin/python -m pytest pipeline/tests -q
```

`requirements.lock.txt` contiene las versiones instaladas con Python 3.10 en esta sesión.
No hace falta activar el entorno si se usa su intérprete como en estos ejemplos.

## Fuentes oficiales y años

El año del contenido es el del examen/acceso: **2026 corresponde a la convocatoria oficial
2025/2026**, parámetro `anyo=2025`. No se descarga el examen de enero de 2027 como si fuera 2026.

Punto de entrada: [Formación Especializada — Ministerio de Sanidad](https://www.sanidad.gob.es/areas/profesionesSanitarias/formacionEspecializada/home.htm).
El [histórico actual FSE](https://fse.sanidad.gob.es/fseweb/datosAnteriores/cuadernosExamen)
ha sustituido la antigua página JSF. Su API pública requiere la misma sesión **anónima**
que usa el navegador; el descargador la obtiene automáticamente, sin credenciales de usuario.
No se guardan tokens ni cookies en el repositorio ni en los informes.

`sources.json` es editable: una entrada por año/archivo, con URL, formato y notas.
Los PDF de cuaderno/imágenes llegan en un envoltorio JSON/base64; se guardan como PDF reales.
Se comprueba la identificación del documento, la versión y que las imágenes no sean un PDF vacío.
Cada descarga lleva un recibo `.source.json` con URL, fecha y SHA256; la caché se revalida.

```bash
pipeline/.venv/bin/python pipeline/download.py
# Solo un año; reintentos y timeout configurables:
pipeline/.venv/bin/python pipeline/download.py 2023 --timeout 120 --retries 3
```

El código de salida es 1 si queda cualquier fuente pendiente, incluida una URL null.
Los informes detallados están en `work/download-report.json` y `work/YYYY/download-report.json`.

No se ha encontrado un enlace de **PDF original de plantilla definitiva** para ninguno de los
cinco años; esas cinco URL quedan a null. El portal sí ofrece las tablas oficiales del histórico
cerrado en `getHojaRespuestas`, guardadas como `respuestas.json`. `answers.py` puede usar ese
respaldo únicamente con un recibo íntegro, procedencia Sanidad, año, Medicina, versión 0 y marca
de definitiva. En esa tabla `V_i` es el número de pregunta y `RC_i` su respuesta: una celda
explícitamente vacía significa anulada; una celda o fila ausente provoca error. No se fabrica
un PDF para presentarlo como original oficial.

Las cinco tablas se han vuelto a descargar y cotejar con las anulaciones posteriores a las
impugnaciones. `answer-audit.json` registra URL, SHA256, anuladas y corroboración; un cambio
respecto al cotejo exige revisión. En 2026 también coinciden las 210 celdas con la copia
redistribuida del PDF definitivo. Esa copia no sustituye al JSON oficial como fuente de clave.

Si se obtiene un PDF definitivo versión 0, añadir su URL en `sources.json` o colocarlo en
`raw/YYYY/respuestas.pdf`. Tiene prioridad sobre el JSON y debe identificarse como MEDICINA,
DEFINITIVA y versión 0. Las plantillas provisionales, duplicadas o incompletas se rechazan.

## Preparación y publicación

```bash
pipeline/.venv/bin/python pipeline/extract.py 2026 --regex-only
pipeline/.venv/bin/python pipeline/answers.py 2026
pipeline/.venv/bin/python pipeline/images.py 2026
pipeline/.venv/bin/python pipeline/tag.py 2026 --dry-run
```

`extract.py` lee columnas con PyMuPDF, retira instrucciones de portada y conserva las cuatro
opciones en orden. Primero usa regex. El respaldo LLM recibe solo los números no resueltos y
bloques de cuatro páginas con una página de solapamiento (`--pages-per-chunk`), mediante
herramienta obligatoria y el esquema `schemas/extract.schema.json`. No resuelve preguntas.
Un PDF sin texto requiere OCR/revisión externa; no se inventa una transcripción de páginas vacías.
Antes del respaldo LLM se aplican las transcripciones de `overrides/YYYY.json`, ligadas al
SHA256 del PDF y con procedencia de revisión. Se incluye la pregunta 142 de 2025 (página PDF 24).

Cachés de extracción, etiquetas y explicaciones se ligan a entradas/esquemas/modelos; las
escrituras JSON son atómicas. Las cachés de explicaciones incluyen también prompt, verificador
e imagen. Para repetir una explicación rechazada tras los tres intentos, revisar y retirar su
carpeta específica en `work/YYYY/explain/`, o cambiar las entradas pertinentes.

Las imágenes son páginas completas en WebP, calidad 80 y lado mayor máximo de 1600 px, sin
inversión ni filtros. **Convención única: `img/YYYY-imgN.webp`**, siendo N el número de imagen,
no el número de pregunta. Varias preguntas pueden compartir archivo. Si una página contiene
varios rótulos, cada N conserva la página completa (incluidos todos sus paneles). No se recortan
paneles clínicos automáticamente. Se reconocen referencias como `IMÁGENES 5a y 5b` → imagen 5.
Referencias a números de imagen diferentes en una pregunta requieren revisión/composición manual;
el modelo de datos solo admite una ruta.

Los rótulos textuales se detectan automáticamente. Para rótulos rasterizados, `image-pages.json`
contiene mapas de páginas PDF (1-indexadas) comprobados visualmente y ligados al SHA256 del PDF.
Se incluye el de 2026. Puede añadirse un mapa de trabajo `work/YYYY/image-pages.json` con forma
`{"3": [1, 2], "4": [3, 4]}`; este mapa manual tiene prioridad. No se supone que página N sea
imagen N. Una referencia sin imagen bloquea el flujo por defecto. Solo con
`--allow-missing-images` (images/validate/run_year) se permite omitir la ruta y marcar
`imagen_pendiente: true`; se enumeran los IDs pendientes. El flag no admite rutas inexistentes,
referencias múltiples ni marcadores en preguntas sin referencia. En 2025 faltan las imágenes
1–25: el portal entrega un PDF vacío incluso probando las versiones 0–4 y rutas alternativas.

`content/taxonomia.json` contiene 39 asignaturas con 5–15 temas por asignatura, incluido
`General` en todas. `blocks.json` contiene rangos inclusivos inferidos tras inspeccionar el
contenido de 2024–2026; no son etiquetas oficiales. Un rango fija la asignatura. Las imágenes,
reservas y zonas mixtas, así como todo 2022–2023, usan el clasificador determinista de
`classify.py`/`keywords.json` contra la taxonomía. Pondera más el enunciado que las opciones y
registra evidencia/confianza heurística (no calibrada) en `work/YYYY/tag-report.json`.
El mejor tema se elige por palabras clave; sin evidencia se usa `General`. Sin evidencia de
asignatura se usa Medicina Familiar y Comunitaria con confianza 0 para revisión. Las parejas
inválidas se rechazan aunque ambas palabras existan por separado.

Correcciones manuales opcionales: `work/YYYY/tags.json`, un objeto por número de pregunta:
`{"1": {"asignatura": "Cardiología", "tema": "Arritmias"}}` y `tag.py YYYY --no-llm`.
Las que deban sobrevivir a una regeneración van con ese mismo formato en `overrides/tags-YYYY.json`,
que sí está versionado. Pueden contradecir un bloque de `blocks.json` (son rangos inferidos), pero no
la taxonomía. Si una pregunta está en los dos sitios, manda `work/YYYY/tags.json`.
`--no-llm` usa las correcciones o el clasificador local, sin cargar cachés LLM. Tras clasificar se escribe una muestra
reproducible de 20 preguntas por año en `work/YYYY/revisar.md` (semilla = año).
La bibliografía puede incorporarse como `work/YYYY/bibliografia.json`, objeto por número.
En 2026 `bibliography.py` la prepara automáticamente a partir de un formulario de Sanidad
redistribuido por PROMIR: 209 referencias por pregunta, la 177 vacía. Es un formulario previo
a impugnaciones y no una descarga directa actual de Sanidad; se indica en cada campo.
Se cotejan número y enunciado, se conserva la procedencia y se excluyen claves/justificaciones
provisionales. No se generan referencias por LLM. Detalles y limitaciones en DOWNLOADS.md.

```bash
# Preparación completa con fuentes ya verificadas; por defecto no permite llamadas LLM:
pipeline/.venv/bin/python pipeline/run_year.py 2026 --skip-download --no-publish
# Publicación local de todos los años con imágenes disponibles:
for year in 2022 2023 2024 2026; do
  pipeline/.venv/bin/python pipeline/run_year.py "$year" --skip-download
  pipeline/.venv/bin/python pipeline/validate.py "$year"
done
pipeline/.venv/bin/python pipeline/run_year.py 2025 --skip-download --allow-missing-images
pipeline/.venv/bin/python pipeline/validate.py 2025 --allow-missing-images

# Tras configurar la API, completar y revisar antes de publicar:
pipeline/.venv/bin/python pipeline/run_year.py 2026 --allow-llm --no-publish
pipeline/.venv/bin/python pipeline/validate.py pipeline/work/2026/publish/preguntas-2026.json
# Ejecutar sin --no-publish publica en content/ solo después de validar.
```

La cadena es descarga → extracción → bibliografía disponible → clave → imágenes → etiquetas → validación → publicación.
Valida exactamente 210 preguntas, números 1..210 únicos, opciones, tipos estrictos, reserva iff
num>200, parejas de taxonomía, rutas y todas las referencias de imagen. Al publicar se vuelve a
comparar `correcta` con la fuente oficial. Primero copia imágenes y finalmente publica el índice
JSON mediante reemplazo atómico. No se publica un año incompleto. No toca `app/` ni `supabase/`.

## Explicaciones y verificación

**No se ha llamado a ninguna API de pago en esta tarea.** Las pruebas usan clientes simulados.
El modo `--dry-run` no inicializa Anthropic ni escribe registros de consumo:

```bash
pipeline/.venv/bin/python pipeline/explain.py 2026 \
  --input pipeline/work/2026/preguntas-imagenes.json \
  --content-root pipeline/work/2026/publish --dry-run
```

Variables de entorno (ver `.env.example`; se exportan en la shell, no se cargan implícitamente):

- `ANTHROPIC_API_KEY`: requerida solo cuando haga falta una llamada real.
- `MIR_MODEL`: por defecto `claude-opus-5-5`.
- `MIR_VERIFY_MODEL`: opcional; por defecto el mismo modelo, en una **llamada independiente**.
- `MIR_INPUT_USD_PER_MTOK`, `MIR_OUTPUT_USD_PER_MTOK` y tarifas de caché opcionales: USD/millón
  de tokens, para el modelo elegido. Sin tarifas, se registran tokens y `estimated_usd: null`;
  no se inventa un precio para un modelo configurable.

```bash
# Estos comandos permiten gasto y NO se han ejecutado aquí:
pipeline/.venv/bin/python pipeline/explain.py --concurrency 3
pipeline/.venv/bin/python pipeline/explain.py 2026 --num 1
pipeline/.venv/bin/python pipeline/run_year.py 2026 --allow-llm --with-explanations --no-publish
```

Sin año, `explain.py` recorre 2026 → 2022. La concurrencia por defecto y máxima simultánea es el
número de trabajadores indicado (3 por defecto; configurable). Cada llamada completada registra
modelo, tarea, identificador, tokens, coste estimado y errores de validación en `work/costs.jsonl`.
No se registran claves, imágenes ni prompts en el registro de consumo.

`prompts/explicacion.md` y `schemas/explicacion.schema.json` respetan `Explicacion` de AGENTS.md.
La clave literal es «La correcta es la N según la plantilla definitiva.»; las anuladas no tienen
opción correcta ni distractores. Se relee la fuente oficial antes de generar. Se adjunta el WebP
tanto al generador como al verificador. Se exige un máximo de 150 palabras fuera del visual,
los tres distractores, `que_mirar` solo con imagen y motivo cuando hay desactualización.

`verify.py` comprueba coherencia clínica, clave e imagen en otra llamada. Una negativa produce
hasta **dos regeneraciones** (tres generaciones en total). Solo se guarda como aceptada una
explicación validada y verificada. Si falla la red durante verificación, se reutiliza la generación
al reanudar. El año completo se escribe como `content/explicaciones-YYYY.json`; `--num` solo
escribe una explicación en work y nunca sustituye la colección anual por un fragmento.

La suite cubre claves/anulaciones, PDF con columnas, opciones numéricas, caché, imágenes
compartidas, taxonomía, publicación, ausencia de API en dry-run, imágenes en ambas llamadas,
verificación, regeneración y consumo simulado. Los fixtures son textos sintéticos para probar
el formato, no preguntas de estudio ni contenido publicable.
