> Documento de investigación original con el que se diseñó este proyecto. La implementación tomó el camino del **modo espectral** (sección 2.4) con un lienzo de píxeles al estilo de un programa de dibujo y persistencia local en el navegador (IndexedDB) en lugar de Prisma y Supabase; el detalle de lo construido está en el [README](../README.md).

# App de música con dibujos (escáner de lienzo)

> Documento de investigación. Idea: dibujar en un lienzo y que una línea vertical lo recorra de izquierda a derecha, como un escáner, convirtiendo lo dibujado en sonido en tiempo real. Los sonidos, ritmos y patrones se guardan y se reutilizan.

---

## Índice

1. [Concepto y experiencia de usuario](#1-concepto-y-experiencia-de-usuario)
2. [Fundamentos](#2-fundamentos)
3. [Arquitectura técnica](#3-arquitectura-técnica)
4. [Modelo de datos y exportación](#4-modelo-de-datos-y-exportación)
5. [Plan por fases, riesgos y mitigación](#5-plan-por-fases-riesgos-y-mitigación)
6. [Pseudocódigo y snippets clave](#6-pseudocódigo-y-snippets-clave)
7. [Referencias y proyectos parecidos](#7-referencias-y-proyectos-parecidos)

---

## 1. Concepto y experiencia de usuario

### 1.1 La idea en una frase

El lienzo es una **partitura gráfica**: el eje horizontal es el **tiempo** y el eje vertical es el **tono** (agudo arriba, grave abajo). Una **línea vertical (el cabezal o *playhead*)** avanza de izquierda a derecha; en cada instante "lee" la columna de píxeles que tiene debajo y suena lo que encuentra. Al llegar al borde derecho vuelve al inicio (loop).

Esto no es una idea nueva, y eso es bueno: tiene más de 70 años de historia (el sintetizador ANS soviético, el UPIC de Xenakis, MetaSynth, Photosounder, Virtual ANS). Lo que sí puede ser propio es la combinación de **dibujo libre + librería de sonidos y patrones reutilizables + cuantización musical opcional**, todo en el navegador.

### 1.2 Dos formas de "leer" el dibujo

Conviene diseñar la app desde el principio con **dos motores de lectura**, porque producen resultados muy distintos y cada uno sirve a un público:

| Modo | Qué hace | Cómo suena | Inspiración |
|---|---|---|---|
| **Espectral (ANS)** | Cada fila del lienzo es un oscilador senoidal. El brillo del píxel controla el volumen de esa frecuencia. | Texturas, drones, barridos, ruido, sonidos "de ciencia ficción". Muy expresivo, poco "musical" en sentido clásico. | ANS, Virtual ANS, MetaSynth, Photosounder |
| **Notas (secuenciador)** | Cada trazo se interpreta como una **nota**: inicio = donde empieza el trazo, duración = largo horizontal, tono = altura cuantizada a una escala, instrumento = color/pincel. | Melodías y ritmos reconocibles con piano, sintes, batería. | Chrome Music Lab *Kandinsky* y *Song Maker*, UPIC |

El modo espectral es el que materializa literalmente la idea de "escáner que convierte el dibujo en ruido/sonido". El modo notas es el que permite **ritmos y patrones reutilizables** de forma natural. La recomendación es tener ambos como **tipos de capa** dentro del mismo proyecto.

### 1.3 Pantallas

1. **Estudio (pantalla principal)**
   - Lienzo grande al centro con la cuadrícula opcional (compases y tiempos en vertical; notas de la escala en horizontal).
   - Cabezal vertical animado.
   - Barra superior: reproducir/pausa, detener, BPM, duración del loop (en compases o segundos), metrónomo, grabar.
   - Panel izquierdo: **capas** (cada capa = un instrumento/motor, con volumen, mute, solo, pan).
   - Panel derecho: **herramientas de dibujo** (pincel, línea, rectángulo, borrador, spray de "ruido", sello/estampa, selector de color), **escala** (mayor, menor, pentatónica, cromática, libre) y **rango de tono** (nota más grave y más aguda).
   - Abajo: **librería** (sonidos, patrones, ritmos) arrastrable al lienzo.
2. **Librería**: explorar, previsualizar (botón de escucha), renombrar, etiquetar, duplicar, borrar.
3. **Editor de instrumento/sonido**: elegir forma de onda, envolvente ADSR, filtro, o cargar una muestra (sample) grabada o subida.
4. **Proyectos**: lista de proyectos guardados con miniatura del lienzo.
5. **Exportar**: WAV (audio), MIDI (solo capas de notas), PNG (imagen del dibujo), JSON (proyecto completo).

### 1.4 Controles e interacciones clave

- **Dibujar mientras suena**: el cambio debe escucharse en la siguiente pasada del cabezal (o incluso en la misma si dibujas delante de él). Es la experiencia "mágica" de la app.
- **Presión del lápiz/stylus** (Pointer Events da `pressure`): más presión = más volumen (o más brillo).
- **Velocidad del escáner**: ligada al BPM (p. ej. el lienzo dura 4 compases) o libre en segundos.
- **Dirección y modos de cabezal**: normal, ping-pong, reversa; varios cabezales a distintas velocidades (polirritmia visual).
- **Selección → "Guardar como patrón"**: seleccionas un rectángulo del lienzo y lo guardas en la librería. Después lo arrastras a otro lugar o a otro proyecto.
- **Sellos (stamps)**: un patrón guardado se usa como pincel; cada clic estampa el patrón (útil para ritmos: un sello de bombo, uno de hi-hat...).
- **Snap a la cuadrícula** activable: con snap, los trazos se alinean a tiempos y notas; sin snap, libertad total (microtonos, glissandos).
- **Deshacer/rehacer** (imprescindible en una app de dibujo).

---

## 2. Fundamentos

### 2.1 Sonido digital

- **Sonido** = variación de presión del aire en el tiempo. En el computador se representa como una secuencia de números (muestras) entre −1 y 1.
- **Frecuencia (Hz)**: cuántas veces por segundo se repite la onda. Determina el **tono** percibido. Rango audible humano ≈ 20 Hz – 20 kHz; para música útil, ≈ 30 Hz – 8 kHz.
- **Amplitud**: qué tan grande es la oscilación. Determina el **volumen**. La percepción del volumen es aproximadamente **logarítmica**: se trabaja en decibeles, `dB = 20·log10(amplitud)`.
- **Timbre**: lo que hace que un piano y una flauta tocando la misma nota suenen distinto. Depende de qué **armónicos** (múltiplos de la frecuencia fundamental) tiene el sonido y de cómo cambia en el tiempo (envolvente).
- **Muestreo**: el audio digital toma *N* muestras por segundo (**frecuencia de muestreo**, típicamente 44 100 o 48 000 Hz). Por el **teorema de Nyquist**, solo se pueden representar frecuencias por debajo de la mitad de la frecuencia de muestreo (24 kHz a 48 kHz). Frecuencias por encima generan **aliasing** (sonidos fantasma metálicos).
- **Síntesis aditiva** (teorema de Fourier, en términos prácticos): cualquier sonido periódico se puede construir sumando senoides de distintas frecuencias y amplitudes:

  ```
  s(t) = Σ_k  A_k(t) · sin(2π · f_k · t + φ_k)
  ```

  Esta ecuación **es literalmente el modo espectral de la app**: cada fila del lienzo es un término `k`, con frecuencia fija `f_k` y amplitud `A_k(t)` = brillo del píxel en la columna que está leyendo el cabezal en el instante `t`.
- **Espectrograma**: la representación inversa (tiempo en X, frecuencia en Y, intensidad = color). El lienzo de la app es, en el modo espectral, un **espectrograma que se dibuja a mano** y se convierte en audio. Por eso, si cargas el espectrograma de un audio real y lo "reproduces", recuperas una versión aproximada del sonido original (sin la fase).
- **Ruido**: sonido sin tono definido, con energía repartida en muchas frecuencias. En el lienzo, **una mancha alta y densa** (muchas filas encendidas a la vez) produce algo muy parecido a ruido filtrado; una **línea fina** produce un tono puro.

### 2.2 Teoría musical mínima necesaria

- **Notas y octavas**: 12 semitonos por octava (Do, Do#, Re, ..., Si). Subir una octava = duplicar la frecuencia.
- **MIDI**: estándar que numera las notas de 0 a 127. La nota 69 es La4 = 440 Hz, la 60 es Do central (Do4). Conversión:

  ```
  f(m) = 440 · 2^((m − 69) / 12)
  m(f) = 69 + 12 · log2(f / 440)
  ```

- **Escalas**: subconjuntos de los 12 semitonos. Se describen como desplazamientos en semitonos desde la tónica:

  | Escala | Semitonos |
  |---|---|
  | Cromática | 0 1 2 3 4 5 6 7 8 9 10 11 |
  | Mayor (jónica) | 0 2 4 5 7 9 11 |
  | Menor natural (eólica) | 0 2 3 5 7 8 10 |
  | Pentatónica mayor | 0 2 4 7 9 |
  | Pentatónica menor | 0 3 5 7 10 |
  | Blues | 0 3 5 6 7 10 |
  | Dórica | 0 2 3 5 7 9 10 |

  Truco de diseño: con la **pentatónica** casi cualquier garabato suena "bien", así que es un excelente valor por defecto para usuarios no músicos.
- **Tempo (BPM)**: pulsos por minuto. Duración de un pulso = `60 / BPM` segundos.
- **Compás**: agrupación de pulsos (4/4 = cuatro negras por compás). Un loop de 4 compases a 120 BPM en 4/4 dura `4 · 4 · 0.5 = 8 s`.
- **Cuantización**: "redondear" eventos a una rejilla. En tiempo: al 1/16 más cercano. En tono: a la nota de la escala más cercana.

### 2.3 La matemática del mapeo

Sea un lienzo de `W × H` píxeles y una imagen `I(x, y)` donde `y = 0` es la fila superior.

#### a) Tiempo → posición del cabezal

Si el loop dura `T` segundos (por BPM o fijado a mano), el cabezal en el instante `t` está en:

```
x(t) = ((t − t0) / T · W) mod W
```

Velocidad en píxeles por segundo = `W / T`. Con `W = 1024` y `T = 8 s`, el cabezal avanza 128 px/s, es decir, cada columna dura ~7,8 ms. Esa es la **resolución temporal** del instrumento.

#### b) Posición vertical → tono (dos opciones)

1. **Escala continua logarítmica (modo espectral)** — reparte las filas de forma que cada octava ocupe la misma altura, igual que el oído:

   ```
   f(y) = f_min · (f_max / f_min)^((H − 1 − y) / (H − 1))
   ```

   Con `f_min = 55 Hz`, `f_max = 7040 Hz` hay 7 octavas. Con `H = 720` filas → 720 / 7 ≈ 103 filas por octava ≈ 8,6 filas por semitono. El ANS original usaba 720 microtonos en 10 octavas (72 por octava), así que esta resolución es comparable.

   No usar escala lineal (`f = f_min + (f_max − f_min)·...`): la mitad superior del lienzo quedaría ocupada por agudos casi indistinguibles y los graves se apretarían en pocos píxeles.

2. **Escala cuantizada (modo notas o modo espectral "afinado")** — las filas se agrupan en bandas, una por cada nota de la escala elegida:

   ```
   n_notas = (número de grados de la escala) · (número de octavas)
   grado   = floor((H − 1 − y) / H · n_notas)
   midi    = tónica + 12 · floor(grado / gradosEscala) + escala[grado mod gradosEscala]
   ```

   La cuadrícula horizontal del lienzo se dibuja exactamente con esas bandas, así el usuario ve "dónde está cada nota".

#### c) Intensidad / grosor / color → volumen y timbre

| Propiedad visual | Mapeo recomendado | Justificación |
|---|---|---|
| **Brillo / opacidad (alfa)** del píxel | Amplitud del oscilador de esa fila. Usar curva perceptual: `A = brillo^2` o en dB (`A = 10^((brillo·60 − 60)/20)` → rango de 60 dB). | El oído percibe el volumen de forma logarítmica; mapeo lineal hace que todo suene igual de fuerte. |
| **Grosor vertical** del trazo | En modo espectral: más filas encendidas = banda de frecuencias más ancha → sonido más "ruidoso" y grueso. En modo notas: velocidad (*velocity*) de la nota. | Coherente con la física: una banda ancha de frecuencias **es** ruido de banda. |
| **Densidad** (cantidad de píxeles encendidos en la columna) | Se traduce sola en ruido; opcionalmente normalizar la ganancia total: `ganancia = 1 / sqrt(nActivos)`. | Evita saturación (clipping) cuando hay manchas grandes. |
| **Color (tono/hue)** | Opción A (MetaSynth): canal rojo = altavoz izquierdo, verde = derecho (paneo estéreo). Opción B (recomendada para la app): **color = capa/instrumento**. Cada color de la paleta está asociado a un sonido de la librería (rojo = piano, azul = bajo, verde = ruido, etc.). | La opción B hace la app más comprensible: el color se vuelve el "instrumento" con que pintas. |
| **Saturación** | Mezcla seno ↔ forma de onda rica (diente de sierra) o cantidad de filtro. | Más saturado = más brillante/áspero. |
| **Textura del pincel** (spray, grano) | Ruido granular: puntos dispersos producen "crepitar". | Aprovecha la percepción de la densidad. |

#### d) Estéreo

Paneo por color (opción A) o por capa. Dentro de un mismo trazo se puede usar la **posición vertical** para "abrir" el estéreo levemente (graves al centro, agudos más abiertos), lo cual suena más amplio sin esfuerzo del usuario.

#### e) Evitar clics y zumbidos

Si las amplitudes cambian bruscamente de una columna a la siguiente, se oye un **clic** (discontinuidad). Solución: **interpolar** la amplitud de cada oscilador a lo largo de la columna (rampa lineal de unos milisegundos), y mantener la **fase continua** de cada oscilador (no reiniciar la senoide en cada columna).

### 2.4 Síntesis espectral: los dos caminos de implementación

1. **Banco de osciladores (aditiva directa)**: `H` osciladores sumados, cada uno con su amplitud. Simple de entender y fiel al ANS. Costo: `H × frecuencia de muestreo` evaluaciones por segundo (720 × 48 000 ≈ 34,5 millones/s). Viable en un AudioWorklet si: se usan tablas de onda (*wavetable lookup*) en lugar de `Math.sin`, se saltan los osciladores con amplitud 0 (el lienzo suele estar casi vacío) y opcionalmente se compila a WebAssembly.
2. **Síntesis por FFT inversa (overlap-add)**: cada columna se interpreta como el espectro de magnitudes de una "ventana" de audio; se le asigna una fase (continua o aleatoria), se aplica la IFFT y se suman ventanas solapadas. Costo casi constante (`O(N log N)` por ventana) sin importar cuántas filas haya encendidas. Es el enfoque de los programas tipo Photosounder. Inconvenientes: las bandas de la FFT son **lineales** en frecuencia (hay que remuestrear la escala logarítmica del lienzo a bins lineales) y la latencia aumenta con el tamaño de la ventana.

**Recomendación**: empezar con el banco de osciladores (MVP, más fácil de depurar y de oír), y pasar a FFT o WASM solo si el perfilado muestra que no alcanza.

### 2.5 Modo notas: segmentación del dibujo en eventos

En el modo notas no se lee cada píxel: se guardan los **trazos** como objetos vectoriales y se convierten en eventos musicales:

- Trazo **casi horizontal** → nota sostenida: inicio = `x_min`, fin = `x_max`, tono = promedio de `y` cuantizado.
- Trazo **inclinado o curvo** → glissando (portamento) o, con snap, una secuencia de notas (se muestrea el trazo en cada paso de la rejilla).
- **Punto o trazo corto** → golpe percusivo (ideal para ritmos).
- **Grosor/presión** → *velocity*.
- **Color** → instrumento.

Ventaja: estos eventos se exportan directo a **MIDI**, se pueden cuantizar al tempo y se reproducen con instrumentos de calidad (samplers).

---

## 3. Arquitectura técnica

### 3.1 Vista general

```mermaid
flowchart LR
  subgraph UI["Hilo principal (React / Next.js)"]
    C[Lienzo<br/>Canvas 2D / WebGL] --> R[Rasterizador<br/>→ matriz de amplitudes]
    C --> V[Trazos vectoriales<br/>→ eventos de notas]
    P[Playhead visual<br/>requestAnimationFrame]
  end
  subgraph AUDIO["Hilo de audio"]
    W[AudioWorklet<br/>banco de osciladores]
    S[Scheduler de notas<br/>Tone.js Transport]
    M[Mezclador<br/>ganancia, paneo, efectos]
  end
  R -- "Float32Array por mensaje<br/>o SharedArrayBuffer" --> W
  V --> S
  W --> M
  S --> M
  M --> OUT[(Salida de audio)]
  W -- "posición actual" --> P
```

Principio clave: **el reloj de audio manda**. La posición del cabezal se calcula a partir de `AudioContext.currentTime` (o de un contador de muestras dentro del worklet), nunca a partir de `setInterval` o del reloj de animación. La animación solo **dibuja** dónde va el audio.

### 3.2 Tecnologías recomendadas (web)

| Pieza | Recomendación | Por qué |
|---|---|---|
| Framework | Next.js + React (lo que ya usas en Personal OS) | Puede vivir como módulo o app aparte reusando autenticación y Supabase. La parte de audio/lienzo es 100 % cliente (`"use client"`, importación dinámica sin SSR). |
| Dibujo | **Canvas 2D** para el MVP; **WebGL** (o PixiJS) si se necesitan lienzos grandes, zoom fluido o efectos. | Canvas 2D basta para 1024×720. `getImageData` permite leer los píxeles directamente. |
| Entrada | **Pointer Events** (`pointerdown/move/up`, `pressure`, `getCoalescedEvents()` para trazos suaves). | Unifica mouse, touch y stylus. |
| Motor espectral | **AudioWorklet** propio (JavaScript; luego WebAssembly si hace falta). | Corre en el hilo de audio, con bloques de 128 muestras, sin que la UI lo bloquee. |
| Motor de notas | **Tone.js** (`Transport`, `Part`, `Sampler`, `PolySynth`, `MembraneSynth`, `NoiseSynth`). | Scheduler preciso ya resuelto, instrumentos listos, render offline con `Tone.Offline`. |
| Exportar WAV | `OfflineAudioContext` (o `Tone.Offline`) + codificador WAV (p. ej. `audiobuffer-to-wav`, o 40 líneas propias). | Render más rápido que tiempo real y sin artefactos. |
| Exportar MIDI | `@tonejs/midi`. | API simple: `addTrack`, `addNote`, `toArray`. |
| Persistencia | Prisma + Supabase (Postgres para metadatos/JSON, **Supabase Storage** para PNG, WAV y samples). | Ya está en tu stack. |
| Estado | Zustand o `useReducer` + historial de comandos para deshacer/rehacer. | El lienzo necesita un historial eficiente. |

### 3.3 Cómo llegan los datos del dibujo al audio

Opción simple (MVP):

1. Cada vez que el usuario termina un trazo (`pointerup`), se rasteriza el lienzo a una matriz `amp[x][y]` (`Float32Array` de `W × H`, ya con la curva perceptual aplicada).
2. Se envía la matriz completa al worklet con `port.postMessage(buffer, [buffer])` (transferencia sin copia).
3. El worklet lleva su propio contador de muestras → sabe en qué columna está → lee las amplitudes.

Para escuchar **mientras** se dibuja (no solo al soltar), enviar solo las **columnas modificadas** (rectángulo sucio) cada ~30 ms.

Opción avanzada: **SharedArrayBuffer** compartido entre UI y worklet (cero mensajes). Requiere que el sitio sirva las cabeceras `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Embedder-Policy: require-corp` (aislamiento de origen). En Next.js se configuran en `next.config` → `headers()`, pero pueden romper recursos de terceros (imágenes, scripts) que no envíen CORP/CORS. Por eso es mejor dejarlo para una fase posterior.

### 3.4 Latencia y sincronía

- **Latencia de salida**: depende del navegador y del sistema (típicamente 10–40 ms en escritorio, más en Android). Crear el contexto con `new AudioContext({ latencyHint: "interactive" })`. Se puede consultar `ctx.baseLatency` y `ctx.outputLatency`.
- **Sincronía visual**: el cabezal se dibuja en la posición `x(ctx.currentTime − outputLatency)` para que lo que ves coincida con lo que oyes.
- **Dos relojes**: el reloj de JavaScript (impreciso, se congela si la pestaña está ocupada) y el reloj de audio (preciso). Patrón *lookahead*: un temporizador de JS cada ~25 ms programa eventos de audio con ~100 ms de anticipación usando tiempos exactos del reloj de audio. Tone.js ya implementa esto.
- **Arranque**: los navegadores exigen un gesto del usuario para iniciar audio (`await ctx.resume()` o `await Tone.start()` en el clic de reproducir).

### 3.5 Rendimiento

- Saltar filas con amplitud 0 (el lienzo es mayormente vacío) → el costo real es proporcional a lo dibujado, no a `H`.
- Tabla de seno precalculada (p. ej. 4096 valores) con interpolación lineal en vez de `Math.sin`.
- Limitar `H` audible (p. ej. 256–512 bandas de audio aunque el lienzo visual tenga más resolución; se agrupan filas).
- Normalización de ganancia + limitador (`DynamicsCompressorNode`) al final para evitar saturación.
- Si no alcanza: portar el `process()` a **Rust/C → WebAssembly** o pasar a la síntesis por IFFT.
- Nunca reservar memoria (crear arrays/objetos) dentro de `process()`: provoca pausas del recolector de basura y cortes de audio.

### 3.6 Alternativas móviles

1. **PWA (recomendado primero)**: la misma app web, instalable, funciona offline con service worker. Web Audio y AudioWorklet están disponibles en Safari iOS y Chrome Android modernos. Cuidados: en iOS el modo silencio del teléfono puede silenciar el audio web, y hay que iniciar el contexto en un toque.
2. **Nativa / híbrida** si se necesita latencia muy baja o stylus avanzado: Flutter o React Native para la interfaz con un motor de audio nativo (AudioKit en iOS, Oboe en Android, o JUCE en C++ para ambos). Mucho más trabajo; solo justificable si la versión web demuestra que la idea funciona y la latencia es el cuello de botella.

---

## 4. Modelo de datos y exportación

### 4.1 Conceptos

| Entidad | Qué es |
|---|---|
| **Proyecto** | Un lienzo completo con su tempo, duración, escala y capas. |
| **Capa** | Una "pista" del lienzo con un motor (espectral o notas), un instrumento y su mezcla. Contiene trazos. |
| **Trazo** | Dibujo vectorial: lista de puntos `(x, y, presión, t)`, pincel, color, grosor. Es la **fuente de verdad**; el raster se regenera a partir de los trazos. |
| **Sonido** | Algo que se puede tocar: un preset de sintetizador (JSON de parámetros) o un sample de audio (archivo en Storage). |
| **Patrón** | Un recorte reutilizable: un conjunto de trazos con su ancho en tiempo (p. ej. 1 compás) y su capa/instrumento. Se puede estampar, repetir o arrastrar a otro proyecto. |
| **Ritmo** | Un patrón especializado de percusión (rejilla de pasos × instrumentos de percusión). Puede generarse desde trazos o editarse como rejilla. |
| **Instrumento / paleta** | Asociación color → sonido. |

Guardar los trazos en **coordenadas normalizadas** (`x` en tiempo musical —compases/pulsos— y `y` en tono —nota MIDI o frecuencia—) en lugar de píxeles permite cambiar el tamaño del lienzo, el tempo o el zoom sin perder el dibujo.

### 4.2 Esquema sugerido (Prisma)

```prisma
model MusicProject {
  id          String        @id @default(cuid())
  userId      String
  title       String
  bpm         Float         @default(120)
  beatsPerBar Int           @default(4)
  bars        Int           @default(4)        // duración del loop
  rootMidi    Int           @default(60)       // tónica (Do4)
  scale       String        @default("pentatonic_major")
  pitchMinHz  Float         @default(55)
  pitchMaxHz  Float         @default(7040)
  thumbnail   String?                           // ruta en Storage (PNG)
  layers      DrawLayer[]
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt
  @@index([userId])
}

model DrawLayer {
  id         String        @id @default(cuid())
  projectId  String
  project    MusicProject  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  name       String
  engine     String        // "spectral" | "notes"
  soundId    String?
  sound      Sound?        @relation(fields: [soundId], references: [id])
  volume     Float         @default(0.8)
  pan        Float         @default(0)
  muted      Boolean       @default(false)
  order      Int
  strokes    Json          // [{ points: [[beat, midi, pressure], ...], brush, color, width }]
}

model Sound {
  id         String   @id @default(cuid())
  userId     String
  name       String
  kind       String   // "synth_preset" | "sample"
  params     Json?    // si es preset: oscilador, ADSR, filtro...
  filePath   String?  // si es sample: ruta en Supabase Storage
  tags       String[]
  createdAt  DateTime @default(now())
  layers     DrawLayer[]
  @@index([userId])
}

model Pattern {
  id           String   @id @default(cuid())
  userId       String
  name         String
  kind         String   // "pattern" | "rhythm" | "stamp"
  lengthBeats  Float
  engine       String
  soundId      String?
  strokes      Json?    // trazos normalizados al patrón
  steps        Json?    // para ritmos: { "kick": [1,0,0,0,...], "hat": [...] }
  previewPath  String?  // WAV corto para escuchar en la librería
  tags         String[]
  createdAt    DateTime @default(now())
  @@index([userId])
}
```

Notas:
- `strokes` como `Json` es suficiente al principio (un proyecto típico pesa decenas de KB). Si crece mucho, mover a Storage como archivo `.json` comprimido.
- Los archivos binarios (PNG, WAV, samples) van a **Supabase Storage** en un bucket privado por usuario; en la base de datos solo la ruta.
- Habilitar RLS en Supabase igual que el resto de tablas del proyecto.

### 4.3 Exportación

| Formato | Cómo | Notas |
|---|---|---|
| **WAV** | Crear un `OfflineAudioContext(2, duración·48000, 48000)`, registrar el mismo AudioWorklet (`offlineCtx.audioWorklet.addModule`), cargar el dibujo, `startRendering()`, codificar el `AudioBuffer` a WAV (cabecera RIFF + PCM 16 bits). | Mismo código que en tiempo real = mismo sonido. Para capas de notas: `Tone.Offline`. |
| **MIDI** | Recorrer los eventos del modo notas → `@tonejs/midi` → `midi.toArray()` → descarga. | El modo espectral **no** se traduce bien a MIDI. Opción experimental: detectar "crestas" (filas con picos de energía) y convertirlas en notas. |
| **PNG** | `canvas.toBlob()`. | Bonus: el PNG se puede volver a importar como dibujo (igual que Virtual ANS importa imágenes). |
| **Proyecto (JSON)** | Serializar proyecto + capas + trazos + referencias a sonidos. | Para respaldos y para compartir. |
| **Grabación en vivo** | `MediaStreamAudioDestinationNode` + `MediaRecorder` (WebM/Opus). | Útil para capturar improvisaciones mientras dibujas. |

Importación interesante: **audio → lienzo**. Calcular el espectrograma de un WAV (STFT) y pintarlo en el lienzo con escala logarítmica. Así el usuario puede "editar un sonido dibujando sobre él", como hacen Photosounder y Virtual ANS.

---

## 5. Plan por fases, riesgos y mitigación

### Fase 0 — Prototipo de concepto (1–2 fines de semana)
- Página única: lienzo Canvas 2D de 800×400, pincel blanco sobre negro.
- AudioWorklet con banco de 400 osciladores, escala logarítmica, cabezal en loop de 8 s.
- **Criterio de éxito**: dibujas una línea diagonal y oyes un glissando; dibujas una mancha y oyes ruido.

### Fase 1 — MVP
- Grosor, opacidad y presión del pincel; borrador; deshacer/rehacer.
- BPM y compases, cuadrícula visual, snap opcional.
- Selector de escala con modo espectral **afinado** (filas agrupadas en notas).
- Guardar y abrir proyectos (Prisma + Supabase), miniatura PNG.
- Exportar WAV.

### Fase 2 — Modo notas y librería
- Capas con motor "notas" y Tone.js (piano por samples, sintes, batería).
- Paleta color → instrumento.
- Selección → guardar como **patrón**; librería con previsualización; arrastrar patrones al lienzo; sellos.
- Editor de ritmos por rejilla (alternativa precisa al dibujo para percusión).
- Exportar MIDI.

### Fase 3 — Versión completa
- Varios cabezales, ping-pong, velocidades independientes por capa (polirritmia).
- Importar imagen y audio (espectrograma → lienzo).
- Efectos por capa (reverb, delay, filtro), automatización.
- Grabación en vivo, PWA instalable, soporte stylus fino.
- Optimización (WASM o IFFT), SharedArrayBuffer si se justifica.
- Compartir proyectos por enlace público.

### Riesgos principales

| Riesgo | Impacto | Mitigación |
|---|---|---|
| El modo espectral suena "feo" o caótico para no músicos | Alto: la gente abandona | Escala afinada pentatónica por defecto, pinceles con preset musical, ejemplos precargados, modo notas como alternativa. |
| Rendimiento del banco de osciladores (cortes, *glitches*) | Alto | Saltar filas vacías, wavetables, limitar bandas, perfilar con DevTools; plan B: WASM / IFFT. |
| Clics al cambiar de columna | Medio | Interpolación de amplitud y fase continua (ver §2.3 e). |
| Latencia en móviles (sobre todo Android) | Medio | Compensación visual con `outputLatency`; aceptar que el dibujo en vivo es "casi" inmediato; app nativa solo si es crítico. |
| Saturación con manchas grandes | Medio | Normalización por energía + compresor/limitador final. |
| Desfase entre lo que se ve y lo que se oye | Medio | Reloj de audio como fuente única; el worklet informa su posición. |
| Proyectos pesados en la base de datos | Bajo | Trazos simplificados (algoritmo Ramer–Douglas–Peucker), compresión, mover a Storage. |
| Alcance excesivo (querer todo a la vez) | Alto | Respetar las fases; la Fase 0 decide si la idea "engancha". |

---

## 6. Pseudocódigo y snippets clave

### 6.1 Mapeo fila → frecuencia (logarítmico y cuantizado)

```ts
// Escala continua logarítmica
export function rowToFreq(y: number, H: number, fMin = 55, fMax = 7040): number {
  const u = (H - 1 - y) / (H - 1);          // 0 abajo, 1 arriba
  return fMin * Math.pow(fMax / fMin, u);
}

// Escala cuantizada a una escala musical
const SCALES: Record<string, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic_major: [0, 2, 4, 7, 9],
  pentatonic_minor: [0, 3, 5, 7, 10],
};

export function rowToMidi(y: number, H: number, rootMidi: number, scale: number[], octaves: number): number {
  const nNotes = scale.length * octaves;
  const degree = Math.min(nNotes - 1, Math.floor(((H - 1 - y) / H) * nNotes));
  const octave = Math.floor(degree / scale.length);
  return rootMidi + 12 * octave + scale[degree % scale.length];
}

export const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
```

### 6.2 Rasterizar el lienzo a una matriz de amplitudes

```ts
// Lee el canvas y produce amp[x * H + y] en [0, 1] con curva perceptual
export function canvasToAmplitudes(ctx: CanvasRenderingContext2D, W: number, H: number): Float32Array {
  const { data } = ctx.getImageData(0, 0, W, H);   // RGBA
  const amp = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      const a = lum * (data[i + 3] / 255);
      amp[x * H + y] = a * a;                        // brillo² ≈ curva perceptual simple
    }
  }
  return amp;                                         // columna-mayor: rápido de leer por el escáner
}
```

### 6.3 El escáner: AudioWorklet con banco de osciladores

```js
// scanner-processor.js  (se carga con audioWorklet.addModule)
const TABLE_SIZE = 4096;
const SINE = new Float32Array(TABLE_SIZE + 1);
for (let i = 0; i <= TABLE_SIZE; i++) SINE[i] = Math.sin((2 * Math.PI * i) / TABLE_SIZE);

class ScannerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.W = 0; this.H = 0;
    this.amp = null;            // Float32Array W*H
    this.freqs = null;          // Float32Array H (Hz por fila)
    this.phase = null;          // Float32Array H (fase continua por oscilador, 0..1)
    this.cur = null;            // amplitud actual suavizada por fila
    this.loopSamples = 48000 * 8;
    this.pos = 0;               // contador de muestras dentro del loop
    this.playing = false;
    this.blocks = 0;            // bloques procesados (para informar la posición)
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === "init") {
        this.W = m.W; this.H = m.H;
        this.freqs = m.freqs;
        this.phase = new Float32Array(m.H);
        this.cur = new Float32Array(m.H);
      } else if (m.type === "image") {
        this.amp = m.amp;       // matriz completa (transferida)
      } else if (m.type === "patch") {
        // columnas modificadas: { x0, cols: Float32Array }
        this.amp.set(m.cols, m.x0 * this.H);
      } else if (m.type === "loop") {
        this.loopSamples = Math.round(m.seconds * sampleRate);
      } else if (m.type === "play") {
        this.playing = m.value;
      }
    };
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    const L = out[0], R = out[1] ?? out[0];
    const n = L.length;                                 // 128 muestras
    if (!this.playing || !this.amp) { L.fill(0); if (R !== L) R.fill(0); return true; }

    const H = this.H;
    // Columna objetivo para este bloque (128 muestras ≈ 2,7 ms: menos que una columna)
    const x = Math.floor((this.pos / this.loopSamples) * this.W) % this.W;
    const base = x * H;
    const smooth = 0.02;                                // suavizado exponencial → sin clics

    L.fill(0);
    let active = 0;
    for (let y = 0; y < H; y++) {
      const target = this.amp[base + y];
      let a = this.cur[y];
      if (target === 0 && a < 1e-4) { this.cur[y] = 0; continue; }  // fila en silencio: saltar
      active++;
      const inc = this.freqs[y] / sampleRate;           // avance de fase por muestra
      let ph = this.phase[y];
      for (let i = 0; i < n; i++) {
        a += (target - a) * smooth;                     // rampa de amplitud
        const idx = ph * TABLE_SIZE;
        const k = idx | 0;
        const s = SINE[k] + (SINE[k + 1] - SINE[k]) * (idx - k);   // interpolación lineal
        L[i] += a * s;
        ph += inc; if (ph >= 1) ph -= 1;
      }
      this.phase[y] = ph; this.cur[y] = a;
    }
    // Normalización suave según cuántas filas suenan
    const g = active > 0 ? 0.3 / Math.sqrt(active) : 0;
    for (let i = 0; i < n; i++) L[i] *= g;
    if (R !== L) R.set(L);

    this.pos = (this.pos + n) % this.loopSamples;
    // Informar a la UI la posición cada ~4 bloques
    if (++this.blocks % 4 === 0) this.port.postMessage({ type: "pos", x });
    return true;
  }
}
registerProcessor("scanner", ScannerProcessor);
```

### 6.4 Lado de la UI: iniciar audio y dibujar el cabezal

```ts
const ctx = new AudioContext({ latencyHint: "interactive" });
await ctx.audioWorklet.addModule("/worklets/scanner-processor.js");
const node = new AudioWorkletNode(ctx, "scanner", { outputChannelCount: [2] });
const limiter = new DynamicsCompressorNode(ctx, { threshold: -6, ratio: 20 });
node.connect(limiter).connect(ctx.destination);

const freqs = new Float32Array(H).map((_, y) => rowToFreq(y, H));
node.port.postMessage({ type: "init", W, H, freqs });
node.port.postMessage({ type: "loop", seconds: (60 / bpm) * beatsPerBar * bars });

playButton.onclick = async () => {
  await ctx.resume();                                   // requiere gesto del usuario
  const amp = canvasToAmplitudes(canvasCtx, W, H);
  node.port.postMessage({ type: "image", amp }, [amp.buffer]);
  node.port.postMessage({ type: "play", value: true });
};

// El cabezal visual sigue al audio (no al revés)
let lastX = 0;
node.port.onmessage = (e) => { if (e.data.type === "pos") lastX = e.data.x; };
function frame() {
  drawPlayhead(lastX);                                  // línea vertical sobre un canvas superpuesto
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

> Refinamiento: en vez de esperar el mensaje de posición, calcular `x` en la UI con `ctx.currentTime` y el instante de arranque, restando `ctx.outputLatency`. Es más suave y no depende de la frecuencia de mensajes.

### 6.5 Modo notas: trazos → eventos y scheduler con Tone.js

```ts
import * as Tone from "tone";

type Stroke = { points: [number, number, number][]; color: string; width: number }; // [beat, midi, pressure]

function strokeToNotes(s: Stroke, grid = 0.25 /* 1/16 en pulsos */) {
  const xs = s.points.map((p) => p[0]);
  const start = Math.round(Math.min(...xs) / grid) * grid;
  const end = Math.max(start + grid, Math.round(Math.max(...xs) / grid) * grid);
  const midi = Math.round(s.points.reduce((acc, p) => acc + p[1], 0) / s.points.length);
  const vel = Math.min(1, s.points.reduce((acc, p) => acc + p[2], 0) / s.points.length + 0.2);
  return { time: start, duration: end - start, midi, velocity: vel, color: s.color };
}

const instruments: Record<string, Tone.PolySynth | Tone.Sampler> = {
  "#ff4d4d": new Tone.PolySynth(Tone.Synth).toDestination(),
  "#4d79ff": new Tone.PolySynth(Tone.FMSynth).toDestination(),
};

function schedule(strokes: Stroke[], bpm: number, loopBeats: number) {
  Tone.getTransport().bpm.value = bpm;
  const secPerBeat = 60 / bpm;
  const events = strokes.map((s) => strokeToNotes(s));
  const part = new Tone.Part((time, ev) => {
    instruments[ev.color]?.triggerAttackRelease(
      Tone.Frequency(ev.midi, "midi").toFrequency(),
      ev.duration * secPerBeat,
      time,                    // ← tiempo exacto del reloj de audio
      ev.velocity,
    );
  }, events.map((e) => [e.time * secPerBeat, e]));
  part.loop = true;
  part.loopEnd = loopBeats * secPerBeat;
  part.start(0);
  Tone.getTransport().start();
}
```

### 6.6 Exportar a WAV (render offline del mismo worklet)

```ts
async function exportWav(amp: Float32Array, seconds: number) {
  const sr = 48000;
  const off = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
  await off.audioWorklet.addModule("/worklets/scanner-processor.js");
  const node = new AudioWorkletNode(off, "scanner", { outputChannelCount: [2] });
  node.connect(off.destination);
  node.port.postMessage({ type: "init", W, H, freqs });
  node.port.postMessage({ type: "loop", seconds });
  node.port.postMessage({ type: "image", amp });
  node.port.postMessage({ type: "play", value: true });
  const buffer = await off.startRendering();
  return encodeWav(buffer);    // cabecera RIFF/WAVE + PCM 16 bits intercalado
}
```

> Ojo: los mensajes del `port` son asíncronos; en el render offline conviene pasar la configuración inicial en `processorOptions` del constructor del nodo para garantizar que el worklet la tenga antes del primer bloque.

---

## 7. Referencias y proyectos parecidos

### Historia e inspiración directa

- **Sintetizador ANS** (Evgeny Murzin, 1937–1957): instrumento fotoelectrónico; se dibujaba sobre una placa de vidrio cubierta con masilla negra y un banco de fotocélulas la leía; 720 microtonos en 10 octavas. Usado en la banda sonora de *Solaris* (Tarkovsky). — <https://en.wikipedia.org/wiki/ANS_synthesizer>
- **UPIC** (Iannis Xenakis): sistema para componer dibujando en una tableta digitalizadora, eje X = tiempo, eje Y = tono. — <https://en.wikipedia.org/wiki/UPIC>
- **Artículo del ZKM** sobre el UPIC y la notación gráfica actual (PDF). — <https://zkm.de/system/files/field_media_file/2024/07/11/202656/pdf_from_xenakiss_upic_to_graphic_notation_today_zkm.pdf>

### Software actual

- **Virtual ANS** (Alexander Zolotov / WarmPlace): simulador del ANS; importa imágenes y audio, exporta WAV e imágenes; multiplataforma. — Manual: <https://www.warmplace.ru/soft/ans/manual.php> · Reseña en Sound On Sound: <https://www.soundonsound.com/reviews/warmplace-virtual-ans>
- **MetaSynth** (U&I Software): su *Image Synth* convierte una rejilla de píxeles en sonido (brillo = amplitud, color = paneo estéreo). — <https://en.wikipedia.org/wiki/MetaSynth> · Reseña: <https://www.soundonsound.com/reviews/ui-software-metasynth-xx-ctx>
- **Photosounder**: editor/sintetizador de audio basado completamente en imágenes; lee la imagen de izquierda a derecha y tiene modo de síntesis en vivo. — <https://www.kvraudio.com/product/5336/review> · Página de producto: <https://www.pluginboutique.com/product/1-Instruments/4-Synth/1350-Photosounder>
- **IanniX**: secuenciador gráfico de código abierto inspirado en el UPIC (GPL-3). — <https://github.com/buzzinglight/IanniX>
- **Chrome Music Lab – Kandinsky y Song Maker**: dibujar en el navegador y reproducir; Song Maker se construyó con Web Audio API, WebMIDI y Tone.js. — <https://medium.com/@activetheory/chrome-music-lab-making-kandinsky-7de5ab04f4fe> · <https://experiments.withgoogle.com/song-maker>
- Comparativa de sintetizadores espectrales gratuitos (CDM). — <https://cdm.link/three-free-spectral-synths/>

### Documentación técnica

- **Web Audio – AudioWorklet** (MDN): <https://developer.mozilla.org/docs/Web/API/Web_Audio_API/Using_AudioWorklet>
- **AudioWorklet en Firefox** (bloques de 128 muestras, presupuesto por bloque): <https://hacks.mozilla.org/2020/05/high-performance-web-audio-with-audioworklet-in-firefox/>
- **"A tale of two clocks"** (scheduling preciso con lookahead): <https://web.dev/articles/audio-scheduling>
- **OfflineAudioContext** (MDN): <https://developer.mozilla.org/docs/Web/API/OfflineAudioContext>
- **Tone.js**: <https://github.com/Tonejs/Tone.js> · `Offline`: <https://tonejs.github.io/docs/15.0.4/functions/Offline.html>
- **@tonejs/midi** (leer/escribir MIDI): <https://github.com/Tonejs/Midi>
- **audiobuffer-to-wav** (codificador WAV): <https://github.com/Jam3/audiobuffer-to-wav>
- **Web MIDI API** (MDN), por si se quiere tocar con un controlador: <https://developer.mozilla.org/docs/Web/API/Web_MIDI_API>
