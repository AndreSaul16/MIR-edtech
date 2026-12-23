# Práctica, repaso y sincronización

> Viene del README de MIR. Donde dice `app/` es `apps/mobile/`; las pantallas se han repartido en `src/screens`.

PWA móvil en español con Vite, React, TypeScript, React Router (hash), Dexie y Vitest. Requiere Node.js 22.12+ (también 24+) y pnpm 11. El almacén y la caché de pnpm se mantienen dentro de `app/node_modules/` para permitir instalaciones en un workspace restringido.

```sh
cd app
pnpm install
pnpm dev
```

Abre la URL de Vite. Las seis pantallas son Inicio, Pregunta, Solución, Simulacro, Panel y Ajustes. Pregunta y Solución se recorren desde «Seguir» o el cuaderno de preguntas. La solución solo se muestra después de registrar respuesta (incluido blanco), seguridad y tiempo.

```sh
pnpm exec tsc --noEmit
pnpm exec vitest run
```

Los tests cubren puntuación y reservas, replay FSRS y límite de fechas, estadísticas, simulacros, reportes, tutor, lectura, exportación, autenticación y sincronización con un servidor falso en memoria. También conservan los casos S1 de contenido, borradores, guardado, acceso a soluciones, tablas y navegación. IndexedDB se prueba con `fake-indexeddb`; no se necesitan credenciales ni un servidor real.

## Contenido y funcionamiento local

`predev` y `prebuild` ejecutan `scripts/stage-content.mjs`: copian `../content/` a `public/content/` (ignorado por git), eliminan archivos obsoletos y generan `public/content/manifest.json`. El índice tiene la forma `{ "years": [{ "year": 2026, "explanations": false }] }`, ordenado del año más reciente al más antiguo; la disponibilidad de explicaciones se deriva de los archivos publicados. Con el contenido actual incluye 2022–2026.

`src/content.ts` lee el manifiesto y carga todos sus cuadernos para práctica, repaso y estadísticas. El selector de simulacro muestra los años del índice y exige exactamente las preguntas 1–210 y sus reservas 201–210. `loadContent(year)` permite solicitar un cuaderno. Solo un manifiesto ausente (404; desarrollo sin `content/`) activa las 12 preguntas ficticias de `src/sample/`; una carga fallida o inválida muestra un error o conserva el contenido oficial ya guardado, sin sustituirlo por la demo. Si faltan explicaciones se mantienen la plantilla, la respuesta y la bibliografía oficial. El índice también lista en `extras` el material curado que exista: `parejas.json` (preguntas gemelas), `enlaces3d.json` (correcciones a los enlaces con el atlas; `null` quita el automático) y `recortes.json` (la imagen de cada pregunta, sin el resto de la lámina). Los tres son opcionales. Las rutas publicadas como `img/2026-img1.webp` se resuelven como `/content/img/2026-img1.webp`; la demo usa `/img/placeholder.svg`.

Las preguntas con `imagen_pendiente: true` se excluyen de práctica, continuación y repaso, incluso si se respondieron en simulacro. El simulacro conserva las 210 preguntas y la puntuación oficial: muestra «Imagen no disponible» cuando falta la imagen.

La demo lleva una advertencia visible y no representa un examen oficial. La respuesta resaltada sale exclusivamente de `Pregunta.correcta`, nunca de `Explicacion.clave`. Los intentos guardan `origen: 'demo' | 'oficial'` como metadato local para evitar mezclar estadísticas y excluir los eventos de demostración de la sincronización. Ambos orígenes mantienen el modelo `Intento` intacto y el indicador `pendiente: 1`. La sincronización modifica solo sus metadatos de entrega, conservando inmutables los campos del evento.

`src/db.ts` migra IndexedDB `mir-visual` de v1 a v2 sin borrar respuestas: añade `reportes` e índice `simulacroId`. Cada respuesta usa `crypto.randomUUID()` y `add`. Respuesta, continuación y borrado del borrador se guardan en una transacción. El borrador incluye selección, seguridad, huella del contenido y tiempo acumulado; se guarda al cambiar, cada cinco segundos y al salir. Los borradores de simulacro están separados por sesión y son locales. Ajustes descarga `{ intentos, reportes }` como JSON, incluidos metadatos y eventos reservados del simulacro.

El contenido oficial válido se conserva en `localStorage` (`mir:content:YYYY` y `mir:exam:YYYY`) para mostrar preguntas inmediatamente. El contenido nuevo se aplica fuera de pregunta/solución, conservando estable la plantilla durante la respuesta. La demo sigue claramente identificada hasta volver a Inicio si la carga oficial termina mientras se está contestando. Un simulacro puede iniciarse offline si su cuaderno completo ya está almacenado. Todos los JSON e imágenes publicados se precargan al instalar el service worker, aunque nunca se hayan abierto.

## Repaso, Inicio y Panel

`src/lib/review.ts` deriva las tarjetas usando ts-fsrs 5.4.2, sin fuzz ni pasos de minutos. Reproduce **todos** los intentos de una pregunta en orden de fecha (desempate por UUID), deduplicados por ID: fallo/blanco → Again; acierto con azar → Hard; con dudo → Good; con segura → Easy. Se reproducen también los aciertos seguros anteriores al primer fallo, pero una pregunta solo entra en la cola después de un fallo, blanco o acierto inseguro. Las anuladas, las preguntas con imagen pendiente y los IDs sin plantilla cargada se excluyen. No se sincronizan tarjetas ni vencimientos. El vencimiento no se recorta a la fecha del examen (antes se amontonaba todo la víspera). Un fallo marcado como «segura» sale antes que los demás y, tras acertarlo, vuelve como tarde a los siete días.

Inicio propone una sesión de 5, 15 o 30 pasos (`src/lib/sesion.ts`): como mucho un 70 % de repaso, el resto preguntas nuevas y, si toca, una o dos estructuras del atlas. La lista se guarda en `estado['sesion:<origen>']` y lo hecho se deduce de los intentos posteriores, así que cerrar la app no pierde el avance. Mientras no se usen, los dos cuadernos completos más recientes se reservan para simulacros. «Seguir» abre la pregunta que se dejó sin contestar o la siguiente nueva, nunca la recién contestada. Las respuestas de un simulacro abierto no cuentan en Inicio, Panel ni repaso hasta que se termina (`sinSimulacroAbierto`).

Al repasar un fallo puede salir otra pregunta oficial en su lugar (`src/lib/parecidas.ts`): una pareja curada o la más parecida del mismo tema, si supera el mínimo, no se ha visto y no es de un cuaderno reservado. El intento guarda `repasaA`, que hace avanzar también a la original; la vez siguiente sale la original. Es un dato local que no se sincroniza.

La asignatura y el tema no se muestran antes de contestar. El tiempo de cada pregunta se detiene con la app en segundo plano.

`src/features/atlas/repaso3d.ts` aplica el mismo FSRS a las estructuras del atlas. Entran las que no se encontraron a la primera en un reto y las que son la clave de una pregunta fallada; se guardan como eventos `estructura` en la tabla `atlas`.

`src/lib/statistics.ts` calcula aciertos por seguridad excluyendo blancos y anuladas del denominador. Desde 30 respuestas por marca, muestra «te compensa contestar» solo por encima del 25 %; en el 25 % o por debajo muestra «mejor en blanco». Las prioridades usan el peso relativo de preguntas ordinarias válidas de cada asignatura entre todos los cuadernos cargados × tasa de fallos (incluye blancos), en orden descendente.

## Protocolo del simulacro: eventos sobre el contrato existente

No requiere otra tabla ni columnas nuevas en Supabase. Se reservan registros de `intentos` con `pregunta_id = '__mir_simulacro_v1__:' + JSON.stringify(action)`, `modo = 'simulacro'`, `simulacro_id = UUID de sesión`, `elegida = null`, `seguridad = 'segura'`, `ms = 0`. Cada registro tiene su propio UUID y fecha ISO. Son marcadores, **no respuestas**: no cuentan en aciertos, número de respuestas, repaso ni puntuación. El backend debe aceptar estos IDs de texto reservados, sin exigir que correspondan a una pregunta; no se envían al tutor.

Acciones versionadas:

- `{ type: 'simulacro_iniciado', year: 2026 }`: `fecha` es el inicio. En la misma transacción se escribe `estado['simulacro_iniciado:<simulacroId>'] = { year, startedAt }`. Al descargar el marcador se reconstruye esa fila local.
- `{ type: 'position', index: 0 }`: posición 0–209 para retomar la navegación en el otro teléfono.
- `{ type: 'mark', questionId: '2026-011', marked: true }`: poner/quitar una marca de revisión.
- `{ type: 'pause' }`, `{ type: 'resume' }`, `{ type: 'finish' }`: control del reloj y cierre.

`src/lib/simulacro.ts` reproduce los eventos de la sesión; el reloj de 4 h 30 se calcula desde el inicio menos intervalos de pausa, contando el tiempo con la app cerrada. El temporizador no depende de acumular ticks. A igualdad de fecha se ordenan inicio, respuestas, posición/marcas, pausa, reanudación y cierre; UUID desempata dentro del mismo tipo. Los dos teléfonos necesitan relojes razonablemente ajustados. Cambiar una respuesta crea otro intento; para puntuar gana el último válido anterior al cierre o al agotamiento del tiempo. Todos los intentos conservan su historia para FSRS. Las respuestas después del cierre, durante pausa o después del límite no se aceptan desde la interfaz.

Las soluciones se muestran al terminar. `scoring.ts` aplica +3/−1/0 y sustituciones de reservas; las preguntas sin guardar son blancos implícitos, no se inventan eventos ni marcas de seguridad para ellas. Los tiempos de bloques 1–50, 51–100, 101–150, 151–200 y 201–210 suman los milisegundos de respuestas guardadas, incluidas revisiones; excluyen navegación sin guardar y pausas. El total del reloj se muestra aparte. Pausar guarda el evento y solicita sincronización: el otro teléfono recibe el progreso al abrir, reconectar o pulsar «Sincronizar ahora».

## Supabase opcional y sincronización

Copia `.env.example` a `.env.local` y establece **ambas** variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` para activar el cliente. Solo se usan claves públicas anónimas, nunca `service_role`. Sin configuración, la app funciona completamente local y no crea cliente Supabase. Con configuración y sin sesión online, aparece el acceso mediante enlace mágico. Una sesión o renovación que no responde sin red no bloquea la práctica local. La URL de acceso al hosting debe estar permitida como redirect en Supabase. Cerrar sesión intenta sincronizar primero y conserva los datos locales. El almacén está vinculado a una sola cuenta; no sube datos de una cuenta anterior a otra distinta.

`src/sync/engine.ts` depende de la interfaz `SyncRemote`; `SupabaseRemote` implementa el contrato snake_case, y las pruebas usan un falso en memoria con dos bases Dexie independientes. Sincroniza al abrir sesión/app, al evento `online`, cada diez respuestas oficiales pendientes y al guardar reportes o controles del simulacro; Ajustes permite pedirlo manualmente. Las peticiones concurrentes se serializan y una petición durante una sincronización provoca otra pasada, para recoger eventos guardados durante el envío.

Primero sube intentos y reportes pendientes mediante upsert por `id` con `ignoreDuplicates: true`, preservando el contenido y `recibido_en` de eventos ya presentes. Solo marca `pendiente=0` después de confirmar cada envío. Luego descarga intentos en páginas de 500 ordenadas por `(recibido_en, id)`. `estado['sync:cursor:<userId>']` conserva ambos valores con la precisión original del servidor: `recibido_en > fecha` más el desempate `recibido_en = fecha AND id > últimoId` evita perder filas con la misma fecha entre páginas. Cada página y cursor se guardan atómicamente. Un fallo permite repetir por UUID sin duplicar ni saltarse datos. Los reportes se suben; el contrato de esta fase solo descarga intentos. Los eventos de demo siguen pendientes localmente y nunca se envían.

El tutor, la sincronización y Modo escucha solo aparecen si hay servidor o perlas. El formulario «Avisar de un error» guarda un reporte con texto opcional incluso sin conexión. El tutor llama `supabase.functions.invoke('tutor', { body: { preguntaId, mensajes } })` con mensajes `{ role: 'user' | 'assistant', content }`. Muestra `respuesta` y `restantes` si se devuelve; mantiene el texto al fallar, informa de falta de configuración/conexión y no sustituye la plantilla oficial. Las preguntas demo no llaman al tutor.

Modo escucha lee las perlas disponibles de preguntas cuyo último intento fue fallo o blanco, en orden de la cola FSRS. Usa Speech Synthesis con idioma `es-ES`, priorizando una voz española local, e incluye reproducir/pausar/continuar/siguiente y controles Media Session cuando existen. Una voz local instalada es necesaria para garantizar la lectura offline. El navegador decide si mantiene la voz al bloquear pantalla; no se garantiza reproducción en segundo plano.

## Despliegue manual en hosting estático

No se necesitan GitHub Actions ni servicios de backend para esta fase. Desde `app/`, el contenido se prepara automáticamente antes de generar el sitio:

```sh
pnpm build
```

`pnpm build` genera **`app/dist/`**. Sube el contenido de `dist/` a la raíz de cualquier hosting estático HTTPS. El comando se documenta para el despliegue; no se ejecutó durante la implementación S1 ni S2. No hace falta reescritura de rutas de React por usar hash routing. El hosting debe devolver un 404 real para contenido inexistente, servir `.json` como `application/json` y `.webp` como `image/webp`. Sirve `sw.js`, `index.html` y el manifiesto con revalidación (`Cache-Control: no-cache`); los assets con hash pueden usar caché inmutable. El despliegue asume la raíz del dominio, no un subdirectorio.

La configuración de `vite-plugin-pwa` usa `autoUpdate`. Precarga HTML, JS, CSS, iconos, el placeholder y **todos** los JSON y WebP de `content/` (límite de 8 MiB por archivo, contenido actual de unos 7 MB en total). La prueba de integración comprueba el inventario real de Workbox sin ejecutar una compilación. Los JSON e imágenes están disponibles offline tras la primera visita online y la instalación completa del worker, sin abrir cada imagen. Las revisiones de precache cambian al publicar contenido nuevo: vuelve a generar y desplegar la app al sustituir archivos. Se mantiene `CacheFirst` de ejecución para recursos adicionales que no estén en el precache. Las imágenes nunca reciben filtros ni inversión en modo oscuro.

Comprueba el service worker con el sitio desplegado o `pnpm preview` sobre una compilación ya existente. `pnpm dev` no activa el service worker. Tras la primera visita online y la instalación del worker, activa modo avión y prueba Inicio → Pregunta → Solución, el cierre y reapertura, la exportación y una imagen que no hayas consultado antes. Comprueba en ambos teléfonos el zoom de dos dedos y el diálogo de pantalla completa, y el tema del sistema a 360–430 px. El objetivo de apertura cacheada <2 s queda pendiente de medición en dispositivos reales; no se ha ejecutado una compilación de producción en esta tarea.

## Validación pendiente en dispositivos/servidor

No se han usado credenciales reales, ejecutado una compilación de producción ni modificado `pipeline/`, `content/` o `supabase/`. La integración de auth/RLS/tutor requiere comprobarse contra el backend real; la sincronización se verifica con el falso en memoria y el contrato público. Quedan por medir apertura cacheada <2 s y comprobar gestos, contraste, voz offline y bloqueo de pantalla en los dos teléfonos. Las limitaciones de voces y ejecución en segundo plano dependen del navegador.
