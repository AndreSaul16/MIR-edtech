# MIR visual · Qué haría para que destaque de verdad

Mi apuesta sería que MIR visual se convirtiera en **la app en la que entiendes por qué te has equivocado y puedes demostrar que ya no te equivocarías**. El atlas tiene suficiente calidad visual para conseguirlo. Ahora falta aprovecharlo dentro de la experiencia de estudiar.

Las capturas del corazón son especialmente buenas. Conservaría el fondo oscuro, las transparencias, las etiquetas ámbar y el movimiento de cámara. Donde veo más margen de mejora es en lo que hace el estudiante después de mirar.

He leído el resumen, el código, la documentación, las capturas adicionales y los cinco cuadernos oficiales. También he inspeccionado las imágenes de las preguntas y los metadatos del modelo corporal.

## Cuatro descubrimientos que cambian las prioridades

| Lo que he encontrado | Qué oportunidad abre |
|---|---|
| 1.050 preguntas, 1.025 disponibles para práctica y **1.001 disponibles con respuesta válida** | Hay material suficiente para crear experiencias nuevas sin generar preguntas. |
| 100 archivos WebP que corresponden a **31 láminas distintas**, muchas con varias preguntas en la misma página | Se puede mejorar muchísimo la experiencia radiológica con los archivos actuales. |
| 33 enlaces automáticos a estructuras concretas, de los que 31 son practicables y solo 5 tienen imagen disponible | Conviene seleccionar manualmente los casos estrella del atlas. |
| 95 estructuras en los seis órganos, 79 con pista de reto, pero se guarda únicamente la puntuación global de cada partida | Existe material para hacer un entrenador anatómico personalizado. |

Además, he encontrado preguntas de distintos años que parecen diseñadas expresamente para enseñarlas juntas.

---

# 1. Las nueve ideas, por orden de valor

## 1. «El MIR ya te preguntó esto» — Preguntas gemelas

**Es la primera que construiría.**

He encontrado este ejemplo real en los cuadernos.

| MIR 2022-044 | MIR 2023-045 |
|---|---|
| Especificidad del 94 % | Valor predictivo negativo del 92 % |
| La plantilla empieza por «De cada 100 pacientes sanos…» | La plantilla empieza por «De cada 100 resultados negativos…» |
| Opción 2 | Opción 1 |

Las opciones son extraordinariamente parecidas.

**Qué hace el estudiante.** Contesta la primera. En la solución aparece una tarjeta que dice «Un año después, cambiaron la pregunta. ¿La acertarías?». Contesta la segunda sin pistas.

Entonces aparecen dos cuadrículas de cien puntos. Al alternar entre las preguntas cambia el grupo de referencia y se iluminan los puntos correspondientes según sus plantillas oficiales.

El estudiante puede enseñárselo a un compañero y preguntarle si detecta la diferencia antes de pulsar.

He encontrado más parejas interesantes.

| Preguntas | Qué cambia |
|---|---|
| `2022-078` y `2023-041` | Herencia dominante y recesiva. |
| `2022-031` y `2024-031` | Dos formulaciones muy próximas sobre circulación pulmonar. |
| `2024-132` y `2025-126` | Casos muy similares con antecedentes y distractores parecidos. |
| `2025-203` y `2026-085` | Dos casos prostáticos con numerosas coincidencias. |
| `2022-162` y `2024-158` | Dos preguntas que intercambian el foco entre escalas de fragilidad. |

**Por qué merece la pena.** Permite enseñar diferencias concretas con material oficial. Es especialmente valioso mientras falten las explicaciones. También sirve para comprobar si alguien ha aprendido algo o simplemente recuerda la posición de una respuesta.

Empezaría con diez parejas seleccionadas manualmente y dos comparaciones visuales especialmente trabajadas. La similitud textual puede descubrir candidatos. La selección final necesita revisión.

**Archivos** · `src/components/Solution.tsx`, `src/screens/Pregunta.tsx`, `src/components/ExplanationVisual.tsx`, `src/db.ts` y un nuevo `src/features/gemelas/`.

**Esfuerzo medio · 3–4 días.**  
**Riesgo principal** · Confundir semejanza textual con equivalencia clínica. Toda interpretación añadida a la plantilla necesitaría validación.

**Antes del examen — Sí.**

---

## 2. De la radiografía al órgano que puedes tocar

Aquí hay una oportunidad de conseguir una demostración espectacular con recursos que ya están dentro del APK.

He abierto `public/content/img/2026-img10.webp`. El ECG y la radiografía de la pregunta 10 ocupan la esquina inferior derecha de una lámina que también contiene las imágenes 9, 23 y 24.

En `2023-img25.webp`, la radiografía que interesa comparte espacio con otras tres imágenes.

**Qué hace el estudiante.**

1. Abre `2023-025` y encuentra directamente su radiografía ocupando todo el ancho útil.
2. Contesta la pregunta.
3. En la solución aparece **«Ahora localízalo tú»**.
4. La radiografía queda accesible arriba y aparece el pulmón 3D sin etiquetas.
5. Intenta localizar el lóbulo inferior izquierdo, que figura en la respuesta oficial.
6. La cámara gira hasta la vista de la lección «Lo que tapa el corazón».

Puede mantener pulsado un botón para alternar entre radiografía y modelo.

Otro caso excelente sería `2022-022`, con su ECG y el ventrículo derecho que aparece en la plantilla.

**Por qué merece la pena.** Une los dos activos más valiosos de la app. El enlace actual enseña la estructura directamente. Esta experiencia obliga a encontrarla y relacionarla espacialmente.

Técnicamente empezaría con un inventario de rectángulos normalizados por pregunta para encuadrar las imágenes originales. Conservaría siempre «Ver lámina completa». No hace falta modificar los WebP.

**Archivos** · `src/components/QuestionImage.tsx`, `src/components/Solution.tsx`, `src/features/atlas/OrganoPantalla.tsx`, `Reto.tsx`, `preguntas.ts`, `visorOrgano.ts` y un fichero nuevo de encuadres y asociaciones revisadas.

**Esfuerzo medio · 4–5 días para el visor y dos casos completos.**  
**Riesgo principal** · Que el encuadre corte información importante o que se dé a entender que la anatomía del modelo está registrada sobre la imagen del paciente. Son representaciones distintas.

**Antes del examen — Sí, en versión limitada.** Ampliarlo sistemáticamente a todos los casos quedaría para después.

---

## 3. «Las cinco que jurabas saber»

Cambiaría lo primero que se ve al abrir la aplicación.

En `20-inicio.jpg` hay una cuenta atrás, una frase motivadora y un botón para continuar. La información que mejor podría orientar el estudio queda más abajo.

Propondría una pantalla así, con cifras ficticias para ilustrar el diseño.

> **Quedan 31 días**
>
> ### Hoy puedes recuperar 3 fallos
> Los respondiste con seguridad. Vamos a comprobarlos.
>
> ● ● ● ○ ○  
> 3 fallos seguros · 1 duda · 1 pregunta nueva
>
> **Empezar las cinco →**
>
> Continuar simulacro · 87/210

**Qué hace el estudiante.** Obtiene una sesión corta, con principio y final. Primero revisa fallos que cometió con seguridad, después dudas vencidas y finalmente una pregunta distinta del mismo tema, cuando exista.

Al terminar ve algo como:

> Has acertado dos de las tres que antes dabas por hechas.  
> Una sigue costándote. Volverá a aparecer.

Si corresponde con una estructura revisada, puede hacer un ejercicio 3D adicional.

**Por qué merece la pena.** Aprovecha una información que la app ya pide en todas las preguntas, la seguridad, para tomar decisiones visibles. Además, convierte el repaso en una tarea terminable.

He contado 823 preguntas practicables con respuesta válida que tienen otra del mismo tema y asignatura en un año distinto, excluyendo el tema genérico «General». Hay posibilidades reales de variar los ejercicios, aunque la calidad de la clasificación necesita atención.

Mantendría FSRS y calcularía las sesiones por encima de su cola. Congelaría los identificadores al comenzar para que una pregunta recién contestada no reaparezca dentro de las mismas cinco.

**Archivos** · `src/screens/Inicio.tsx`, `src/lib/review.ts`, `src/screens/Pregunta.tsx`, `src/lib/statistics.ts`, `src/db.ts`, `src/styles.css`.

**Esfuerzo medio · 2–3 días.**  
**Riesgo principal** · Convertir una sesión corta en otra fuente de repeticiones artificiales. Separaría los aciertos de primera exposición de los de repaso.

**Antes del examen — Sí.**

---

## 4. Rebobina tu simulacro

Una de las mejores oportunidades técnicas está escondida en el almacenamiento actual.

El simulacro conserva cada respuesta que se guarda, incluso cuando posteriormente se cambia. Ya existe la materia prima para reconstruir las decisiones.

**Qué hace el estudiante.** Al terminar, encuentra una tira de 210 casillas coloreadas y un control para recorrer el examen en el tiempo.

Al seleccionar una pregunta ve su historia:

> **Pregunta 117**  
> Primera respuesta · 2 · Dudo  
> Segunda respuesta · 4 · Segura  
> Plantilla · 2  
> Cambiarla te costó 4 puntos.

Ejemplo ficticio de una sesión. El coste deriva de la puntuación implementada, al pasar de +3 a −1.

En la parte superior hay tres vistas:

- **Mis cambios de opinión.** Cuántos puntos gané y perdí al revisar.
- **Mis trampas de tiempo.** Preguntas largas, falladas y con varias visitas.
- **Mis fallos seguros.** Acceso directo a revisar solo esos casos.

Añadiría una comparación entre la puntuación de las primeras respuestas guardadas y la de las definitivas, aplicando en ambas las mismas reglas de reservas y anulaciones.

**Por qué merece la pena.** Le permite al opositor descubrir cómo toma decisiones bajo presión. Es mucho más interesante que limitarse a ver las netas y el tiempo por bloques.

**Archivos** · `src/components/Simulacro.tsx`, `src/lib/simulacro.ts`, `src/lib/scoring.ts`, `src/lib/statistics.ts`, nuevo componente de revisión.

**Esfuerzo medio · 3–4 días.**  
**Riesgo principal** · Los eventos actuales permiten reconstruir las respuestas guardadas, pero no cada selección provisional ni todo el tiempo de deliberación. Hay que explicar esa diferencia y evitar convertir un resultado aislado en una recomendación universal.

**Antes del examen — Sí, si queda margen.** Es mi primera suplente.

---

## 5. «Estaba entre estas dos»

Este pequeño cambio puede mejorar casi todas las preguntas.

Hoy la aplicación sabe qué opción elegiste y con qué seguridad. Desconoce la alternativa que te hizo dudar.

**Qué hace el estudiante.** Marca «Dudo» y, opcionalmente, señala su segunda candidata. Después de contestar, la solución coloca ambas juntas y destaca las palabras que cambian.

Ejemplo real de `2026-083`:

| Opción 2 | Opción 3 |
|---|---|
| **Recambio** valvular en pacientes sintomáticos. | **Reparación** valvular en pacientes sintomáticos. |

La plantilla señala la opción 2. El estudiante puede guardar una frase propia bajo «Qué me hizo dudar».

En el siguiente repaso, primero tendrá que recordar la diferencia entre sus dos candidatas. Luego podrá volver a resolver la pregunta completa.

**Por qué merece la pena.** Hace visible el origen de la duda y ofrece una actividad útil incluso cuando no hay explicación disponible. También permitiría que el modo escucha reprodujera las notas personales del estudiante.

La diferencia entre textos se puede calcular localmente. No requiere IA.

**Archivos** · `src/components/Question.tsx`, `Solution.tsx`, `Listen.tsx`, `src/db.ts`, `src/types.ts`, `src/styles.css`.

**Esfuerzo pequeño-medio · 2–3 días.**  
**Riesgo principal** · Añadir fricción al responder. La segunda candidata debería ser opcional y aparecer solo cuando se marca «Dudo».

**Antes del examen — Sí.**

---

## 6. «Tú mueves la sangre»

La animación de puntos rojos y azules del corazón es una de las imágenes más atractivas de toda la aplicación. Actualmente se observa mientras se lee.

La convertiría en un juego.

**Qué hace el estudiante.** Una pequeña esfera azul avanza por el recorrido existente y se detiene. Desaparecen las etiquetas.

> **¿Por dónde tiene que pasar ahora?**

El estudiante toca una estructura. Si acierta, vuelve a fluir la sangre. Si falla, la cámara le muestra las dos estructuras implicadas y puede corregirse.

Al terminar, ve todo el recorrido que acaba de reconstruir.

Después puede probarlo al revés, reconstruirlo sin etiquetas o completar los dos circuitos consecutivamente.

**Por qué merece la pena.** Enseña secuencias y relaciones espaciales. Además, el ejemplo del corazón ya tiene los itinerarios definidos en `corazon.ts`, incluyendo identificadores concretos de las estructuras.

Empezaría exclusivamente por los dos recorridos cardíacos. El ojo, por ejemplo, utiliza puntos geométricos para sus flujos y necesitaría una secuencia pedagógica propia.

**Archivos** · `src/features/atlas/organos/corazon.ts`, `types.ts`, `visorOrgano.ts`, `OrganoPantalla.tsx`, nuevo `Recorrido.tsx`.

**Esfuerzo medio · 3–5 días.**  
**Riesgo principal** · Que acertar dependa de tocar una pieza minúscula u oculta. Daría también la posibilidad de elegir entre tres nombres. Revisaría médicamente las secuencias antes de publicarlas.

**Antes del examen — Cabe un prototipo del corazón.** Lo dejaría para después si compite con las tres primeras.

---

## 7. El atlas recuerda qué confundes

Actualmente tienes 79 estructuras con pista de reto. Al terminar una ronda, la aplicación recuerda los puntos que has conseguido. No recuerda qué buscabas ni qué tocaste.

Esto permite una mejora importante.

**Qué hace el estudiante.** En el atlas encuentra un apartado personalizado.

> **Estas dos se te cruzan**  
> Papilar anterolateral · Papilar posteromedial  
> Las has confundido dos veces.
>
> **Compararlas en 3D**

El modelo mantiene ambas estructuras resaltadas con colores distintos. Se pueden alternar, aislar y observar desde varios ángulos. Después desaparecen los nombres y empieza una revancha.

El sistema podría ofrecer una ronda de cinco estructuras mezclando órganos, elegidas a partir de errores anteriores.

Al superar una confusión, aparecería una pequeña animación en la que las dos piezas recuperan su posición.

**Por qué merece la pena.** Hace que el atlas evolucione con el estudiante. Las piezas difíciles dejan de depender de la suerte del sorteo.

Guardaría el objetivo, la pieza tocada, los intentos y la fecha. Usaría un historial propio del atlas, independiente de las respuestas MIR.

**Archivos** · `src/features/atlas/Reto.tsx`, `reto.ts`, `AtlasInicio.tsx`, `visorOrgano.ts`, `src/db.ts`, `src/features/progreso/Progreso.tsx`.

**Esfuerzo medio · 3–4 días.**  
**Riesgo principal** · Interpretar un error de puntería como desconocimiento anatómico. Solo consideraría confusión una asociación repetida y permitiría descartarla.

**Antes del examen — Guardar los errores sí.** La experiencia completa la haría después.

---

## 8. Del cuerpo entero al detalle que resuelve una pregunta

El cuerpo completo es posiblemente el activo más desaprovechado de la aplicación.

He comprobado que el GLB contiene 711 piezas, entre ellas `Esófago`, `Aurícula (izq.)`, `Aurícula (dcho.)`, los dos riñones, las arterias y venas renales y la vena cava inferior.

Hay una pregunta oficial especialmente adecuada para aprovecharlo.

**MIR 2024-030.** Pregunta qué característica anatómica del esófago facilita la ecocardiografía transesofágica.

**Qué hace el estudiante.** Tras contestar, pulsa «Compruébalo en el cuerpo».

1. Aparece el cuerpo completo.
2. La cámara se aproxima al tórax.
3. Se desvanecen las piezas que estorban.
4. Permanecen el esófago y la aurícula izquierda, identificados en el modelo.
5. Puede girarlos y observar la relación descrita en la opción 3 de la plantilla.
6. Un botón abre el corazón detallado.

Sería una lección que alguien podría entender girando el móvil durante unos segundos.

**Por qué merece la pena.** El atlas de órganos permite estudiar sus interiores. El cuerpo puede enseñar relaciones entre estructuras que pertenecen a sistemas distintos. Esa combinación tiene mucho potencial diferencial.

**Archivos** · `src/features/atlas/CuerpoPantalla.tsx`, `visorCuerpo.ts`, `visor.ts`, `preguntas.ts`, `src/components/Solution.tsx`, `scripts/organs/body.mjs`.

**Esfuerzo grande · 6–9 días para un sistema reutilizable.**  
**Riesgo principal** · Los modelos detallados y el cuerpo proceden de fuentes diferentes. Evitaría superponer sus geometrías como si pertenecieran al mismo individuo. Usaría una transición entre escenas y comprobaría cada relación anatómica.

**Después del examen.**

---

## 9. «Te reto con mis fallos» — Dos personas, un móvil

La parte divertida que añadiría tiene que funcionar en una biblioteca, sin cuentas y sin conexión.

**Qué hacen dos compañeros.**

- El primero elige cinco preguntas que falló o cinco piezas anatómicas que le cuestan.
- Pulsa «Pásale el móvil».
- El segundo recibe exactamente esa ronda, sin ver las respuestas del primero.
- Al terminar aparece una comparación de aciertos y errores compartidos.

La pantalla final se centraría en algo como:

> **Los dos habéis fallado la misma.**  
> ¿Quién consigue explicársela al otro?

Si es una estructura, pueden abrir el modelo. Si es una pregunta gemela, reciben la segunda.

Una segunda versión permitiría compartir un código corto que reconstruyera la misma ronda en otra instalación con el mismo contenido.

**Por qué merece la pena.** Es una forma natural de que un estudiante enseñe la aplicación a otro. Incluso los fallos se convierten en motivo para abrirla juntos.

**Archivos** · `src/features/atlas/reto.ts`, `Reto.tsx`, `src/components/Question.tsx`, `src/db.ts`, `src/native/compartir.ts`, nueva pantalla de duelo.

**Esfuerzo medio · 3–4 días en un solo móvil.**  
**Riesgo principal** · Contaminar el historial y el repaso de la persona propietaria del teléfono. El compañero jugaría como invitado y sus respuestas quedarían fuera de sus estadísticas.

**Después del examen.**

---

# 2. Qué cabe realmente antes del 23 de enero

Hay 31 días naturales. Para ser realista, asumiría **15–18 jornadas efectivas de desarrollo**, teniendo en cuenta las fiestas, el trabajo de revisión y las limitaciones del ordenador. Es una estimación mía.

| Idea | Esfuerzo | Decisión |
|---|---|---|
| 1. Preguntas gemelas | Medio | 🟢 Hacer |
| 2. Radiografía y modelo 3D | Medio | 🟢 Hacer dos casos y mejorar el visor |
| 3. Las cinco que jurabas saber | Medio | 🟢 Hacer |
| 4. Rebobinar simulacro | Medio | 🟡 Si queda margen |
| 5. Estaba entre estas dos | Pequeño-medio | 🟡 Alternativa económica |
| 6. Tú mueves la sangre | Medio | 🟡 Solo prototipo |
| 7. El atlas recuerda | Medio | 🟡 Guardar los errores desde ahora |
| 8. Cuerpo y relaciones anatómicas | Grande | ⚪ Después |
| 9. Te reto con mis fallos | Medio | ⚪ Después |

### Calendario que seguiría

| Fechas | Trabajo |
|---|---|
| 23–27 diciembre | Corregir incoherencias graves del simulacro, repaso y contenido. |
| 28 diciembre–3 enero | Sesiones de cinco preguntas y nuevo Inicio. |
| 4–10 enero | Preguntas gemelas y primeras comparaciones visuales. |
| 11–17 enero | Visor de imágenes y dos experiencias imagen→3D. |
| 18–22 enero | Estabilización, revisión de contenido y comprobación en dispositivos. |

Congelaría las funcionalidades nuevas el día 17. En la última semana priorizaría que nadie pierda respuestas, que las imágenes se puedan consultar y que el repaso termine correctamente.

---

# 3. Las tres que haría primero

| Orden de construcción | Motivo |
|---|---|
| **1. Las cinco que jurabas saber** | Mejora la experiencia diaria desde el primer momento. Aprovecha los intentos existentes y ayuda a resolver el problema del repaso en la última semana. |
| **2. Preguntas gemelas** | Es la idea con mayor valor pedagógico diferencial. Puede dar explicaciones visuales concretas sin depender de un servidor. |
| **3. Radiografía y modelo 3D** | Es la demostración que enseñaría a otro estudiante para convencerlo de instalar la app. |

Las tres juntas crean un recorrido que hoy no existe:

**Me equivoqué → descubro qué confundí → lo compruebo visualmente → me enfrento a una pregunta distinta → demuestro que lo he entendido.**

Mediría su valor con tres indicadores locales: cuántos fallos seguros se corrigen días después, cuántas preguntas gemelas nuevas se aciertan tras trabajar la primera y cuántas estructuras se reconocen posteriormente sin ayuda.

---

# 4. Lo que NO haría, aunque parezca buena idea

### No añadiría otro órgano todavía

El rendimiento medido en el S25 Ultra es magnífico. El problema actual es que las seis experiencias terminan prácticamente de la misma manera y apenas recuerdan lo aprendido.

Preferiría un corazón que permita cinco actividades interesantes a doce órganos con la misma actividad.

### No generaría explicaciones médicas masivas para llegar a enero

Mil explicaciones sin revisar son una deuda considerable. Una equivocación presentada con una animación convincente puede resultar especialmente memorable.

Priorizaría parejas oficiales, comparaciones textuales, referencias y un número pequeño de explicaciones verificadas.

### No construiría un simulador fisiológico realista

Los modelos permiten visualizar anatomía y recorridos ilustrativos. No contienen por sí solos la información necesaria para simular presión, flujo, obstrucciones, perfusión o evolución clínica con precisión.

La interactividad propuesta puede conseguirse sin asumir ese compromiso científico.

### No invertiría en clasificaciones públicas, monedas ni una tienda de recompensas

Ya existen niveles, nueve logros y rachas. Añadiría satisfacción al superar una confusión concreta, completar un recorrido o recuperar un fallo difícil.

### No convertiría la aplicación en una predicción de número de orden MIR

Cinco convocatorias, intentos repetidos y clasificaciones temáticas imperfectas son una base insuficiente para ofrecer una predicción fiable.

### No dedicaría enero a optimizar los 120 fps

El visor ya limita la resolución y dispone de reducción adaptativa. Haría una comprobación en un Android modesto antes de decidir dónde invertir.

### No rediseñaría toda la interfaz

El atlas tiene una identidad reconocible. Llevaría algunos de sus recursos —el ámbar, las transiciones y la presencia de las imágenes— a Pregunta y Solución. Conservaría la legibilidad y el carácter tranquilo del resto de la aplicación.

---

# 5. Fallos e incoherencias encontrados

Los siguientes hallazgos proceden de inspección estática y del contenido disponible. No he ejecutado la aplicación ni las pruebas. Distingo los problemas directamente comprobables de los que requieren reproducción en el dispositivo.

## Prioridad alta

### 1. El repaso del 22 de enero puede convertirse en un bucle

**Archivos**

- `src/lib/review.ts:5,30-36,40-43`
- `src/screens/Pregunta.tsx:52-54`

Cada vencimiento de FSRS se limita al final del 22 de enero. Además, la cola de hoy incluye todo lo que venza antes del final del día.

El 22 de enero todas las tarjetas que alguna vez entraron en repaso estarán vencidas para la interfaz. Incluso si se aciertan con seguridad, su siguiente vencimiento vuelve a quedar limitado a ese mismo día.

«Siguiente repaso» excluye únicamente la pregunta actual. Con dos o más tarjetas puede volver a ofrecer preguntas recién resueltas indefinidamente.

**Corrección:** conservar el vencimiento real de FSRS y aplicar el límite del examen al plan de estudio. Crear sesiones finitas y registrar qué tarjetas ya se han trabajado ese día.

### 2. Un simulacro en curso puede revelar si estás acertando

**Archivos**

- `src/app/ContentProvider.tsx:64-67`
- `src/screens/Inicio.tsx:14-24`
- `src/screens/Panel.tsx:9-16`
- `src/lib/review.ts:24-34`
- `src/lib/statistics.ts:3-10`

El acceso directo a la solución está protegido hasta terminar el simulacro. Sin embargo, Inicio y Panel consumen los intentos del simulacro mientras sigue abierto.

Esto permite que una respuesta afecte instantáneamente a las estadísticas y a la cola de fallos. Si solo se ha respondido una pregunta de una determinada categoría, se puede deducir el resultado mirando el panel.

**Corrección:** excluir los intentos de simulacros abiertos de todos los cálculos que puedan revelar su corrección.

### 3. El simulacro de 2025 tiene 25 imágenes pendientes y 24 de esas preguntas puntúan

**Archivos**

- `public/content/preguntas-2025.json:15-423`
- `src/lib/simulacro.ts:22-25`
- `src/components/Simulacro.tsx:70-76,86-89`
- `src/lib/scoring.ts:27-51`

La comprobación de examen completo verifica la numeración y las reservas. No exige que estén disponibles las imágenes.

Las preguntas 1–25 de 2025 están pendientes. La 15 está anulada. Las otras 24 tienen respuesta válida.

Es un comportamiento deliberado en el código, pero la pantalla de selección presenta ese cuaderno igual que los demás.

**Corrección:** advertencia visible antes de empezar. Indicar exactamente cuántas preguntas carecen de imagen y diferenciar este resultado de un simulacro con todos los recursos disponibles. Conservaría intacta la puntuación oficial.

### 4. Algunas preguntas se relacionan con el órgano equivocado

**Archivos**

- `src/features/atlas/preguntas.ts:8-9,24-36`
- `src/features/atlas/organos/corazon.ts:8-9`
- `src/features/atlas/organos/cerebro.ts:9-10`

Dos ejemplos comprobados:

- `2026-040`, en `public/content/preguntas-2026.json:692-704`, aparece entre las preguntas del corazón porque menciona endocarditis precisamente para decir que se ha descartado.
- `2024-008`, en `public/content/preguntas-2024.json:123-136`, contiene una TC craneal y tiene una respuesta oficial cerebral. Está clasificada en Cardiología y menciona un infarto de miocardio como antecedente. El enlace automático conduce al corazón.

El sistema de expresiones regulares reconoce la presencia de términos, pero no siempre su función en el caso.

**Corrección:** añadir un pequeño catálogo de asociaciones revisadas por identificador, incluyendo la posibilidad de excluir explícitamente una relación. Mantener el reconocimiento automático como alternativa.

### 5. Una misma pregunta está clasificada como ORL y Urología

**Archivos**

- `public/content/preguntas-2024.json:893-905`
- `public/content/preguntas-2026.json:1389-1402`

`2024-055` y `2026-081` tienen el mismo enunciado sobre carcinoma adenoide quístico, opciones prácticamente idénticas y la misma plantilla.

En 2024 figura en ORL, Glándulas salivales. En 2026 figura en Urología, Tumores urológicos. Incluso la bibliografía publicada de 2026 menciona los tumores de la parótida.

Esto afecta a la búsqueda, las prioridades y el mapa de conocimiento.

**Corrección:** revisar la clasificación del contenido original y buscar otras incoherencias comparando preguntas similares de diferentes años.

### 6. El mapa de conocimiento puede mostrar un 100 % tras repetir cinco veces una sola pregunta

**Archivos**

- `src/features/progreso/logros.ts:61-77`
- `src/features/progreso/Progreso.tsx:22-25`

El modelo BKT actual considera cada intento como evidencia adicional del dominio de toda la asignatura.

Con los parámetros actuales, cinco aciertos consecutivos sobre una misma pregunta producen aproximadamente esta evolución:

| Intento | Dominio estimado |
|---|---:|
| 1 | 42,9 % |
| 2 | 78,4 % |
| 3 | 94,3 % |
| 4 | 98,7 % |
| 5 | 99,7 % |

Al quinto intento se alcanza el mínimo para mostrar el porcentaje y la interfaz lo redondea a **100 %**.

Es perfectamente posible conseguirlo con una sola pregunta de Cardiología.

**Corrección:** exigir diversidad de preguntas para enseñar el dominio, separar primera exposición de repaso y mostrar la cobertura de la asignatura. Revisaría también si conviene presentar un porcentaje tan preciso.

---

## Prioridad media

### 7. Las imágenes clínicas desperdician gran parte de la pantalla

`src/components/QuestionImage.tsx:9-19,30-42`  
`public/content/preguntas-2026.json:178`

El visor admite zoom y pantalla completa, pero recibe la lámina entera. En la pregunta 10 de 2026 el estudiante tiene que localizar sus dos imágenes entre otras tres.

Es una de las mejoras visuales con mayor retorno inmediato.

### 8. El buscador anuncia preguntas a las que no se puede llegar desplazándose

`src/screens/Buscar.tsx:9,34-36`

La propia captura lo muestra: «43 preguntas, se muestran 40».

Siempre se ejecuta `slice(0, 40)` y no existe «Mostrar más». En Pulmones quedan doce resultados fuera de la lista inicial.

Añadiría paginación progresiva y conservaría la posición al volver.

### 9. «Siguiente pregunta» pierde el contexto del atlas

`src/screens/Buscar.tsx:35`  
`src/components/Question.tsx:87`  
`src/screens/Pregunta.tsx:50-54`

Al entrar desde las preguntas de corazón, el enlace transmite únicamente el identificador de pregunta. La navegación posterior conserva la asignatura si se facilitó, pero pierde el órgano, la búsqueda y el año.

Por ejemplo, después de `2026-010` puede aparecer `2026-011`, que no forma parte de los 43 resultados del buscador del corazón.

Guardaría la colección de origen para que el estudiante pueda completar exactamente la serie elegida.

### 10. El modo escucha oficial está vacío por construcción

`src/components/Listen.tsx:5-7,56-59`  
`public/content/manifest.json:3-22`  
`src/screens/Inicio.tsx:50`

El reproductor exige que exista una perla en la explicación. Los cinco años tienen `explanations: false`.

Por muchos fallos que se acumulen, actualmente no habrá perlas oficiales que reproducir.

Lo aprovecharía para escuchar notas propias, preguntas breves o comparaciones revisadas. Mientras tanto, ocultaría la entrada cuando no haya material.

### 11. El tutor y la sincronización prometen funciones que esta instalación no ofrece

`src/components/SolutionActions.tsx:39-42`  
`src/screens/Inicio.tsx:39`  
`src/components/Simulacro.tsx:89,96`  
`src/screens/Ajustes.tsx:28-32`

La app muestra «Preguntar al tutor», menciona recuperar respuestas entre teléfonos y ofrece «Pausar y sincronizar» incluso en el modo local.

La pantalla de solución de la captura combina «Explicación pendiente» con un tutor que tampoco está disponible. Es una mala conclusión para alguien que acaba de fallar una pregunta.

Adaptaría esos textos y acciones a `configured`.

### 12. Hay restos de la paginación del PDF dentro de las respuestas

`public/content/preguntas-2022.json:179,722`, entre otras.

He contado **30 opciones** de 2022 que terminan con marcas como `- 2 -` o `- 7 -`.

Todas aparecen en la cuarta opción. Es un defecto de extracción que ensucia las respuestas y las futuras comparaciones textuales.

Lo corregiría en el contenido de origen. `scripts/stage-content.mjs:17-25` vuelve a copiar ese contenido y sobrescribe el directorio publicado.

### 13. El propio simulacro proporciona pistas temáticas

`src/components/Question.tsx:98-102`

Se muestran asignatura y tema también cuando `mode === 'simulacro'`.

En algunos casos esas etiquetas anticipan una parte importante del razonamiento. Las ocultaría durante el simulacro y las recuperaría en la corrección.

### 14. Tocar otra pieza transparente puede exigir un toque adicional

`src/features/atlas/visorOrgano.ts:229-236`  
`src/features/atlas/OrganoPantalla.tsx:81-89`

Cuando hay una estructura seleccionada, el cálculo de intersecciones prioriza exclusivamente las piezas sólidas mientras quede alguna. El resto de estructuras transparentes queda fuera de la selección directa.

Esto puede producir la sensación de que el modelo ignora el toque sobre otra pieza visible.

Es una deducción del código que comprobaría en el teléfono. Permitiría seleccionar una estructura transparente si ninguna sólida recibe el toque.

### 15. El panel calcula unos datos y explica otros

`src/screens/Panel.tsx:24-25`  
`src/lib/statistics.ts:14-23`  
`src/app/ContentProvider.tsx:39-50`

El texto indica que el peso de las asignaturas se estima con las preguntas «del año cargado». En realidad se combinan todos los cuadernos disponibles.

Es una corrección pequeña, pero importante para interpretar el porcentaje.

---

# Mi conclusión

Hay un momento concreto que intentaría conseguir antes del 23 de enero.

Un estudiante falla una pregunta del MIR con una radiografía. La aplicación le enseña la imagen bien encuadrada, le pide que encuentre la estructura en tres dimensiones, le presenta otra pregunta oficial relacionada y, unos días después, comprueba si ha aprendido a reconocerla.

**Esa sería la experiencia insignia de MIR visual.**

Ya tienes casi todos sus ingredientes. La inversión de mayor valor está en conectarlos.

Las estimaciones de esfuerzo son orientativas para un desarrollador. Las propuestas clínicas se apoyan en el contenido existente y las plantillas publicadas, cuya revisión médica no he realizado. He respetado la restricción de solo lectura durante toda la revisión, sin modificar archivos, compilar, instalar, abrir servidores, navegadores o emuladores, utilizar adb ni ejecutar tests.