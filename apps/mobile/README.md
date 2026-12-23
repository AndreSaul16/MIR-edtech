# MIR visual (Android)

App única que une **MIR** (preguntas oficiales, repaso espaciado, simulacro) y **MIR-edtech** (anatomía 3D, progreso, mapa de conocimiento). Funciona sin conexión y sin servidor.

## Obtener el APK

Hace falta Node 24, pnpm, JDK 21 y el SDK de Android 37 (`android/local.properties` con `sdk.dir`).

```bash
pnpm install
JAVA_HOME=~/java/temurin-21 pnpm run apk
# → android/app/build/outputs/apk/debug/app-debug.apk
```

Es un APK de depuración: se instala directamente, pero Google Play exige uno firmado (`./gradlew bundleRelease` con tu clave).

Para trabajar en el navegador: `pnpm dev`. Tests: `pnpm test`.

## Dónde está cada cosa

| Carpeta | Contenido |
|---|---|
| `src/app` | Armazón: navegación, contenido, iconos |
| `src/screens` | Inicio, Pregunta, Buscar, Panel, Escucha, Ajustes |
| `src/features/atlas` | Visor 3D (Three.js + GSAP), lecciones y retos |
| `src/features/atlas/organos` | Textos de cada órgano: aquí se corrige o amplía una lección |
| `src/features/progreso` | Racha, nivel, logros y mapa de conocimiento, portados de `services/` |
| `src/native` | Lo que solo existe en Android: compartir, voz, botón Atrás, barras |
| `scripts/organs` | Conversión de los modelos anatómicos |
| `../../content` | Preguntas e imágenes oficiales |

Three.js y GSAP solo se cargan al abrir el atlas.

El detalle de contenido, repaso, simulacro y sincronización está en [docs/practica-y-sincronizacion.md](docs/practica-y-sincronizacion.md).

## Cambiar una lección o añadir una estructura

1. El `id` de cada estructura en `src/features/atlas/organos/*.ts` es el nombre de su pieza en el modelo.
2. Un paso (`leccion`) es una escena: qué resaltar, cuánto separar o cortar, desde dónde mirar y qué flujos dibujar.
3. `pnpm test` avisa si un paso cita una pieza que no existe.

## Regenerar los modelos

Los `.glb` ya están en `public/organos`. Solo hace falta para cambiar piezas o detalle:

```bash
pnpm organs
```

Los originales se guardan en `.organ-cache/` (fuera de git). `sources.mjs` corrige errores del origen: en el cerebro, los lados están intercambiados y ocho etiquetas no corresponden a su malla.

## Licencias de los modelos

- Órganos: [Human Reference Atlas](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html), CC BY 4.0.
- Cuerpo completo: [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), © The Database Center for Life Science, CC BY 4.0, a partir de [human-atlas](https://github.com/ashemag/human-atlas) (código MIT).

La atribución es obligatoria y está en Ajustes. No la quites.

## Pendiente

- Revisión médica de las lecciones 3D.
- Explicaciones de las preguntas: se generan con `pipeline/` y una clave de API.
- Sincronización y tutor: necesitan un proyecto de Supabase. Sin él no se muestran.
- Las parejas de preguntas, los enlaces 3D y las etiquetas de tema corregidas a mano están pendientes de revisión médica.
- Grupos, foro, pagos y pacientes virtuales siguen solo en `apps/web`, porque necesitan servidor.
