# MIR visual: plan de mejoras (23 de diciembre de 2026)

Reúne las propuestas de Astra 6.3 (`ideas-astra.md`), Opus 5.6, Leonardo, Mónica y Nolan. (✓) = comprobado en el código o los datos.

## 0. Guardar en git
Nada de `apps/mobile`, `content`, `pipeline` ni `supabase` está en git (✓). Son 356 archivos y 20 MB, sin claves detectadas. No hay repositorio remoto configurado.

## 1. Arreglos
- Repaso: todo se amontona el 22 de enero y después queda vencido para siempre (✓ `src/lib/review.ts:33`).
- «Seguir» abre la pregunta recién contestada (✓). «Empezar práctica» abre siempre la primera de la asignatura (✓).
- Asignatura y tema visibles antes de responder, también en simulacro (✓ `Question.tsx:99`).
- Un simulacro abierto ya cuenta en Inicio y Panel (✓).
- Simulacro de 2025: avisar de que faltan 25 imágenes (✓).
- 31 preguntas de 2022 con el número de página del PDF dentro del texto (✓). Corregir en `content/`, no solo en `public/`.
- Ocultar tutor, sincronización y modo escucha mientras no tengan contenido (✓).
- Mapa de conocimiento: 5 aciertos en una sola pregunta dan 99,7 % (✓ por el modelo BKT). Exigir preguntas distintas.
- Buscador: enseña 40 de 43 y no deja ver más (✓). Al entrar en una pregunta se pierde la serie.
- Enlaces 3D equivocados: excluir 2026-040 y 2024-008. Clasificación: 2026-081 es ORL, no Urología (✓).
- Icono: fondo #1B392E y corazón sin baldosa en la cabecera. Ya hechos y sin compilar: icono nuevo, panel de la lección y margen del reloj.

## 2. Lo que se nota cada día
- Recortar las 100 imágenes: hoy se ve la lámina entera (31 láminas distintas ✓). Siempre con «Ver lámina completa». Revisarlas una a una.
- Solución: resultado y 3D arriba; enunciado y bibliografía plegados.
- Inicio: sesión de hoy con principio y final, y el órgano 3D con protagonismo.
- Las 9 insignias de Mónica en el Panel (`insignias/`).

## 3. Corazón con más detalle (piloto)
- Fantasma de una sola capa, sombra precalculada desde la geometría real, color fiel y material por tejido.
- Después: latido único que arrastre las coronarias (✓ hoy no lo hace), venas cardíacas y corte macizo.
- Cerebro, iris y anillos de la tráquea: conservar más triángulos del original. El corazón no los necesita.
- No dibujar por código anatomía que el modelo no tiene.

## 4. Lo que la haría única
- Preguntas gemelas: 2022-044 y 2023-045 (✓), entre otras. Elegidas a mano.
- De la radiografía al órgano: 2023-025 (lóbulo inferior izquierdo) y 2022-022 (ventrículo derecho) (✓).
- Repaso espaciado de estructuras 3D: guardar qué se falla en el Reto.

## Después del examen
Autopsia del simulacro, retar a otra persona en el mismo móvil, lecciones con el cuerpo completo, explicaciones revisadas por un médico.

## No hacer
Más órganos por ahora, explicaciones de IA sin revisar, clasificaciones o monedas, predecir el número de orden.

## Decisión de color
Leonardo quería el ámbar para los botones y Mónica la menta. Se queda la menta para lo que se toca y el ámbar para «mira aquí», como ya hace el Atlas. La respuesta correcta tendrá su propio aspecto, porque hoy es igual que la opción seleccionada (✓ `styles.css`).
