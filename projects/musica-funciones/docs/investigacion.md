# App de música con funciones matemáticas

> Documento de investigación. Idea: cada **función matemática es una voz o un ritmo**. Las funciones pueden ser **cíclicas** (periódicas) o **no cíclicas** (un tramo de 0 a _x_ que se repite en loop). Se combinan varias a la vez, se elige **escala** e **instrumento**, y todo se cuantiza al tempo y a la escala.

> Nota: este es el documento de investigación original con el que se diseñó el proyecto. Algunas recomendaciones (Next.js, Prisma, Supabase, Tone.js, math.js) se pensaron para integrarlo en una app más grande; la implementación de este repositorio es una app independiente sin backend y explica en el README qué decisiones cambió y por qué.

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

Una **voz** es una función `f(t)` donde `t` es el tiempo musical (en pulsos). La app **muestrea** la función en una rejilla (por ejemplo, cada semicorchea), convierte cada valor en una **nota de la escala** (si la voz es melódica) o en un **golpe sí/no** (si es rítmica), y lo toca con el instrumento elegido. Varias voces suenan juntas como una banda.

Es un punto medio entre una **calculadora gráfica** (tipo Desmos), un **secuenciador por pasos** y el **live coding** (Strudel, Sonic Pi), pero pensado para que la "partitura" sea una fórmula.

### 1.2 Tipos de voz

| Tipo                | Qué produce                   | Cómo se lee la función                                                         |
| ------------------- | ----------------------------- | ------------------------------------------------------------------------------ |
| **Melodía**         | Una nota por paso             | Valor de `f(t)` → altura en la escala.                                         |
| **Ritmo**           | Golpes de percusión           | `f(t)` → ¿suena o no? (umbral, cruce por cero, probabilidad, cambio de valor). |
| **Acordes / bajo**  | Grados de la escala → acordes | Valor → grado (I, IV, V...) → tríada construida sobre ese grado.               |
| **Modulación**      | No suena: controla otra voz   | `f(t)` → volumen, duración, filtro, paneo o probabilidad de otra voz.          |
| **Onda (avanzado)** | Audio directo                 | `f(t)` evaluada a 48 000 Hz es la forma de onda (estilo _bytebeat_).           |

### 1.3 Pantallas

1. **Estudio**
   - **Lista de voces** (como pistas de un DAW). Cada voz tiene:
     - Campo de fórmula con resaltado y validación en vivo: `f(t) = 3*sin(2*pi*t/8) + floor(t/4) mod 3`
     - Selector de **tipo** (melodía, ritmo, acordes, modulación).
     - **Dominio**: cíclica (periodo automático o manual) o tramo `[0, x]` en loop, con `x` en pulsos o compases, y número de repeticiones (∞ o _n_).
     - **Resolución** del muestreo: 1/4, 1/8, 1/16, tresillos...
     - **Rango** de la función (`y_min`, `y_max`): automático (calculado) o manual.
     - **Instrumento**, volumen, paneo, mute/solo.
     - Parámetros extra con deslizadores (`a`, `b`, `k`...) que se pueden usar dentro de la fórmula y mover en vivo.
   - **Gráfica** de cada función sobre una rejilla musical: eje X = tiempo (compases), eje Y = las notas de la escala como líneas horizontales; los puntos muestreados se ven como "notas" sobre la curva (piano roll superpuesto a la gráfica).
   - **Transporte**: ▶/⏹, BPM, compás (4/4, 3/4, 7/8...), swing, metrónomo.
   - **Global**: tónica (Do, Re...), escala (mayor, menor, modos, pentatónicas...), octava base.
2. **Librería de funciones**: fórmulas guardadas con nombre, etiquetas y vista previa; plantillas de ejemplo (onda senoidal, escalera, euclidiano, caos logístico...).
3. **Librería de instrumentos**: presets de sintetizador y samplers (piano, bajo, pads, batería).
4. **Proyectos**: guardar, abrir, duplicar.
5. **Exportar**: MIDI, WAV, JSON.

### 1.4 Interacciones clave

- **Editar la fórmula mientras suena**: el cambio entra en el siguiente paso (o en el siguiente compás, configurable). Es la experiencia de live coding.
- **Deslizadores de parámetros**: cualquier símbolo desconocido en la fórmula (p. ej. `a`) crea automáticamente un deslizador. Moverlo cambia la música en tiempo real.
- **Arrastrar la curva**: tocar un punto de la gráfica y desplazarla modifica la fase o la amplitud (edición visual de la fórmula, como un "nudge").
- **Seed** para funciones aleatorias (ruido): misma semilla = misma música → reproducible y guardable.
- **"Congelar" a patrón**: convertir la salida de una función en un patrón de notas fijo, editable a mano, guardable en la librería.

---

## 2. Fundamentos

### 2.1 Sonido digital (lo necesario)

- **Frecuencia** (Hz) → tono. **Amplitud** → volumen (percepción logarítmica, en dB: `20·log10(A)`). **Timbre** → mezcla de armónicos y su evolución en el tiempo (envolvente ADSR: ataque, decaimiento, sostenimiento, relajación).
- **Muestreo**: el audio digital son números tomados 44 100 o 48 000 veces por segundo. Nyquist: solo se representan frecuencias menores a la mitad de esa tasa; por encima aparece _aliasing_.
- **Dos "tasas" distintas en esta app** (clave para entenderla):
  - **Tasa de control** (lenta): la función se evalúa unas pocas veces por pulso (p. ej. 4 por pulso con semicorcheas) para decidir **qué nota** suena. Es lo que hace la app en el modo normal.
  - **Tasa de audio** (rápida): la función se evalúa 48 000 veces por segundo y su valor **es la onda**. Es el modo avanzado (bytebeat). Aquí el timbre sale de la forma de la función.

### 2.2 Teoría musical necesaria

- **Notas MIDI y frecuencia**:
  ```
  f(m) = 440 · 2^((m − 69) / 12)      (m = 69 → La4 = 440 Hz; m = 60 → Do4)
  ```
- **Escalas** como lista de semitonos desde la tónica:

  | Escala                 | Semitonos      | Carácter                   |
  | ---------------------- | -------------- | -------------------------- |
  | Mayor (jónica)         | 0 2 4 5 7 9 11 | Alegre, estable            |
  | Menor natural (eólica) | 0 2 3 5 7 8 10 | Triste, serio              |
  | Menor armónica         | 0 2 3 5 7 8 11 | Dramático, "oriental"      |
  | Dórica                 | 0 2 3 5 7 9 10 | Menor con luz (jazz, funk) |
  | Frigia                 | 0 1 3 5 7 8 10 | Oscuro, flamenco           |
  | Lidia                  | 0 2 4 6 7 9 11 | Soñador (bandas sonoras)   |
  | Mixolidia              | 0 2 4 5 7 9 10 | Mayor "bluesero", rock     |
  | Pentatónica mayor      | 0 2 4 7 9      | Imposible sonar mal        |
  | Pentatónica menor      | 0 3 5 7 10     | Rock, blues                |
  | Blues                  | 0 3 5 6 7 10   | Blues                      |
  | Tonos enteros          | 0 2 4 6 8 10   | Ambiguo, onírico           |
  | Cromática              | 0..11          | Sin filtro                 |

- **Grado de escala**: posición dentro de la escala (0 = tónica, 1 = segunda nota...). La conversión grado → MIDI:
  ```
  octava = floor(grado / k)            (k = número de notas de la escala)
  midi   = tónica + 12·octava + escala[grado mod k]
  ```
  Funciona también con grados negativos si se usa un `mod` que siempre devuelva positivo (`((g % k) + k) % k`).
- **Tempo y compás**: duración de un pulso = `60 / BPM` s. En 4/4 un compás = 4 pulsos. Un paso de semicorchea = `1/4` de pulso.
- **Cuantización**:
  - **En tiempo**: la función solo se lee en los instantes de la rejilla (`t = 0, 0.25, 0.5, ...`). Esto cuantiza automáticamente.
  - **En altura**: el valor continuo se redondea al grado de escala más cercano.
- **Acordes sobre la escala** (para voces de acompañamiento): tríada sobre el grado `g` = grados `g, g+2, g+4`. Así, una función que da `0, 3, 4, 0` produce I–IV–V–I sin saber teoría.
- **Swing**: retrasar los pasos impares un porcentaje (p. ej. 1/16 impares +20 %).

### 2.3 La matemática del mapeo

#### a) Muestreo en el tiempo

Para una voz con resolución `r` pasos por pulso, el paso `n` ocurre en el pulso `t_n = n / r`. Se evalúa `y_n = f(t_n)`.

#### b) Cíclica vs. no cíclica (dominio)

- **Cíclica (periódica)**: `f(t + P) = f(t)`. Ej.: `sin(2πt/P)`, `t mod P`, `floor(t) mod 5`. Se evalúa directamente con `t` creciente, sin necesidad de reiniciar. El periodo `P` se puede declarar (para mostrar el ciclo y calcular el rango) o detectar numéricamente.
- **No cíclica con loop de tramo**: se toma el tramo `[0, X)` y se repite:
  ```
  t_local = t mod X                      (loop infinito)
  repetición = floor(t / X)              (útil como variable: cambia algo en cada vuelta)
  ```
  Si el usuario pide _n_ repeticiones, la voz se silencia (o pasa a otra función) cuando `repetición ≥ n`.
- Exponer **ambas variables** a la fórmula es muy potente: `t` (tiempo global), `x` (tiempo local dentro del tramo), `i` (índice de repetición), `n` (índice del paso). Ej.: `f(x, i) = sin(x) + i` sube la melodía un grado en cada vuelta.

#### c) Rango → notas (normalización)

Se elige un rango de salida en grados de escala `[g_min, g_max]` (por ejemplo, 2 octavas de pentatónica = 10 grados) y un rango de entrada de la función `[y_min, y_max]`:

```
u     = clamp((y − y_min) / (y_max − y_min), 0, 1)      // 0..1
grado = g_min + round(u · (g_max − g_min))
midi  = gradoAMidi(grado, tónica, escala)
```

- `y_min`, `y_max` **automáticos**: muestrear uno o varios ciclos (o el tramo `[0, X)`) y tomar mínimo y máximo. Ignorar `NaN`/`±∞` (p. ej. `tan(t)` o `1/t`).
- **Modo directo** (alternativa): no normalizar; el valor de `f` **es** el grado (`round(f(t))`). Más predecible para fórmulas pensadas para música, como `t mod 7`.
- **Notas repetidas**: si dos pasos seguidos dan la misma nota, opción "ligar" (una nota larga) u opción "repetir" (golpes). Ligar suena mucho más musical con funciones suaves.

#### d) Función como ritmo

Varias reglas, todas útiles; el usuario elige:

| Regla                         | Golpe en el paso `n` si...                 | Resultado típico                                                             |
| ----------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------- |
| **Umbral**                    | `f(t_n) > θ`                               | Ráfagas de golpes mientras la curva está "arriba".                           |
| **Cruce por cero ascendente** | `f(t_{n−1}) ≤ 0 < f(t_n)`                  | Un golpe por ciclo de la función: el periodo de la función es el ritmo.      |
| **Cambio de valor entero**    | `floor(f(t_n)) ≠ floor(f(t_{n−1}))`        | Densidad proporcional a la pendiente: más rápido donde la curva sube rápido. |
| **Probabilidad**              | `random(seed, n) < f(t_n)` con `f ∈ [0,1]` | Ritmos generativos con densidad variable (acelerandos, "lluvia").            |
| **Booleana**                  | `f(t_n) ≠ 0`                               | Fórmulas lógicas: `(n mod 3 == 0) or (n mod 4 == 0)`.                        |

La intensidad del golpe (_velocity_) puede salir de `|f(t_n)|` o de otra función de modulación.

#### e) Polirritmia y polimetría

- Dos voces con periodos `P1 = 3` y `P2 = 4` pulsos → el patrón combinado se repite cada `mcm(3, 4) = 12` pulsos. Es la polirritmia 3:4 clásica.
- Voces con distinta resolución (una en tresillos, `r = 3`, otra en semicorcheas, `r = 4`) → 3 contra 4 dentro del pulso.
- La app puede mostrar el **ciclo total** = mcm de los periodos, para que el usuario sepa cuándo "vuelve a empezar" todo.

#### f) Ritmos euclidianos como función

El ritmo euclidiano `E(k, n)` reparte `k` golpes en `n` pasos lo más uniforme posible (Toussaint mostró que genera muchos ritmos tradicionales; `E(3,8)` es el _tresillo_ cubano). Se puede escribir como función cerrada:

```
golpe(i) = floor(i·k / n) ≠ floor((i − 1)·k / n)
```

Es un excelente ejemplo de "función = ritmo" para incluir como plantilla, y conecta la idea de la app con un resultado matemático real.

#### g) Catálogo de funciones de ejemplo (plantillas)

| Fórmula (t en pulsos)                   | Tipo                       | Cómo suena                                                               |
| --------------------------------------- | -------------------------- | ------------------------------------------------------------------------ |
| `sin(2*pi*t/8)`                         | Melodía cíclica, P = 8     | Sube y baja suavemente en 2 compases. Arpegio "ola".                     |
| `abs((t mod 4) - 2)`                    | Melodía (triángulo), P = 4 | Sube y baja en línea recta: arpegio clásico.                             |
| `t mod 8`                               | Melodía (diente de sierra) | Escala ascendente que vuelve a empezar.                                  |
| `floor(t) mod 5`                        | Melodía en escalones       | Notas largas que suben de a una.                                         |
| `(3*n) mod 7`                           | Melodía (modo directo)     | Recorre la escala saltando de 3 en 3: patrón tipo "ciclo de terceras".   |
| `sin(t) + sin(1.5*t)`                   | Melodía casi periódica     | Dos ondas desfasadas: patrón que tarda mucho en repetirse.               |
| `sin(2*pi*t/4) * (1 + i)`               | Tramo con loop             | La amplitud crece en cada vuelta: la melodía se abre.                    |
| `x^2` en `[0, 4)`                       | No cíclica en loop         | Empieza lento y acelera hacia agudos; reinicia cada 4 pulsos.            |
| `r*y*(1-y)` (mapa logístico, `r ≈ 3.7`) | Recursiva, caótica         | Nunca se repite pero suena "con lógica". Requiere estado (`y` anterior). |
| `fib(n) mod 12`                         | Secuencia                  | Fibonacci módulo 12: ciclo de Pisano (periodo 24).                       |
| `noise(t/2, seed)`                      | Ruido suave (Perlin/valor) | Improvisación "humana", reproducible por semilla.                        |
| `floor(n*3/8) != floor((n-1)*3/8)`      | Ritmo euclidiano E(3,8)    | Tresillo cubano.                                                         |
| `n mod 4 == 0`                          | Ritmo                      | Bombo en cada negra (four-on-the-floor).                                 |
| `(n mod 3 == 0) or (n mod 4 == 0)`      | Ritmo                      | Polirritmia 3 contra 4 en una sola voz.                                  |
| `sin(2*pi*t) > 0.5`                     | Ritmo por umbral           | Golpes agrupados cada pulso.                                             |
| `(t*(t>>5                               | t>>8))>>(t>>16)`           | Onda (bytebeat, tasa de audio)                                           | Textura chiptune autogenerada. |

### 2.4 Del valor al sonido: instrumentos

- **Sintetizadores**: oscilador (seno, triángulo, cuadrada, sierra) + envolvente + filtro. FM para campanas y bajos eléctricos.
- **Samplers**: grabaciones reales (piano, cuerdas) repitcheadas a cada nota. Mucho más realista; pesan (MB de audio a descargar).
- **Percusión sintetizada**: bombo = senoide con barrido de frecuencia descendente; caja/hi-hat = ruido filtrado con envolvente corta; o samples.
- En la app, el instrumento es una propiedad de la voz y se puede cambiar sin tocar la fórmula.

---

## 3. Arquitectura técnica

### 3.1 Vista general

```mermaid
flowchart LR
  subgraph UI["Hilo principal (React / Next.js)"]
    E[Editor de fórmula] --> P[Parser seguro<br/>math.js → función compilada]
    G[Gráfica + piano roll<br/>Canvas / SVG]
    S[Deslizadores de parámetros]
  end
  subgraph ENGINE["Motor musical"]
    SCH[Scheduler con lookahead<br/>Tone.js Transport]
    MAP[Mapeo: muestreo → cuantización<br/>→ notas / golpes]
    INS[Instrumentos<br/>Synth, Sampler, Drums]
  end
  P --> MAP
  S --> MAP
  SCH -- "cada paso: (t, time)" --> MAP
  MAP -- "triggerAttackRelease(nota, dur, time)" --> INS
  INS --> OUT[(Salida de audio)]
  MAP -- "notas generadas" --> G
```

A diferencia de la app de dibujos, aquí **no hace falta un AudioWorklet** para el modo normal: el trabajo es decidir notas unas pocas veces por pulso (barato) y dispararlas con precisión (lo resuelve el scheduler). El AudioWorklet solo aparece en el modo avanzado de **tasa de audio** (bytebeat).

### 3.2 Tecnologías recomendadas (web)

| Pieza              | Recomendación                                                                                                                                           | Por qué                                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework          | Next.js + React (como Personal OS)                                                                                                                      | Reusar autenticación, Prisma y Supabase. Componentes de audio solo en cliente.                                                                                        |
| Parser de fórmulas | **math.js** (`math.compile(expr)` → `.evaluate(scope)`), o un parser propio pequeño (Pratt) si se quiere controlar la sintaxis y el tamaño del bundle.  | **Nunca** usar `eval` / `new Function` con texto del usuario (especialmente si se comparten proyectos). math.js bloquea el acceso a JavaScript desde las expresiones. |
| Funciones extra    | Registrar en el scope: `noise`, `fib`, `euclid`, `step`, `tri`, `saw`, `square`, `clamp`, `lerp`, `rand(seed)`...                                       | Hacen las fórmulas musicales más cortas.                                                                                                                              |
| Scheduler          | **Tone.js** `Transport` + `Loop`/`Sequence` (o un scheduler propio con el patrón _lookahead_).                                                          | Tiempos exactos del reloj de audio, BPM, swing, loop.                                                                                                                 |
| Instrumentos       | Tone.js: `PolySynth`, `FMSynth`, `AMSynth`, `MembraneSynth` (bombo), `NoiseSynth`/`MetalSynth` (caja/platillos), `Sampler` (piano y demás con samples). | Listo para usar, buena calidad.                                                                                                                                       |
| Gráfica            | Canvas 2D (rápido para muchas curvas) o SVG (más fácil de hacer interactivo).                                                                           | Dibujar curva continua + puntos muestreados + líneas de la escala.                                                                                                    |
| Editor de fórmulas | `<input>` con validación en vivo; más adelante CodeMirror para resaltado y autocompletado.                                                              | Error de sintaxis → mostrar mensaje sin cortar la música (seguir usando la última versión válida).                                                                    |
| Exportar MIDI      | `@tonejs/midi`.                                                                                                                                         | Las notas ya son eventos discretos: exportación directa.                                                                                                              |
| Exportar WAV       | `Tone.Offline` (o `OfflineAudioContext`) + codificador WAV.                                                                                             | Render más rápido que tiempo real.                                                                                                                                    |
| Modo tasa de audio | AudioWorklet que evalúa una función compilada por muestra.                                                                                              | Única parte que exige el hilo de audio.                                                                                                                               |

### 3.3 El scheduler (corazón de la app)

Patrón _"a tale of two clocks"_:

1. Un temporizador de JavaScript se despierta cada ~25 ms.
2. Mira qué pasos de la rejilla caen dentro de los próximos ~100 ms (ventana de _lookahead_).
3. Para cada paso y cada voz: evalúa `f(t)`, mapea a nota/golpe y **programa** el sonido en el tiempo exacto del reloj de audio (`time`).
4. El sonido sale con precisión de muestra aunque el hilo de JavaScript se retrase un poco.

Tone.js lo hace por dentro: el callback de `Transport.scheduleRepeat` o `Tone.Loop` recibe `time` (exacto) y solo hay que pasarlo al instrumento.

**Regla de oro**: dentro del callback, no hacer nada pesado (ni renderizar React, ni parsear fórmulas). Las fórmulas se compilan **al editarlas**, no al tocarlas. La UI se actualiza con `Tone.getDraw().schedule(() => ..., time)` o con un `requestAnimationFrame` que lee el estado.

### 3.4 Latencia, sincronía y precisión

- `new AudioContext({ latencyHint: "interactive" })`; arrancar con `await Tone.start()` en un clic.
- Precisión numérica: con `t` creciendo sin límite durante horas, `sin(t)` sigue bien en `float64`; aun así, para funciones periódicas declaradas conviene evaluar con `t mod P` para mantener los números pequeños.
- **Cambios en vivo**: al recompilar una fórmula, aplicarla desde el **siguiente paso** (o el siguiente compás si el usuario quiere transiciones limpias). Así no hay notas duplicadas ni saltos.
- **Pre-cálculo**: para voces deterministas y periódicas, se puede precalcular el ciclo entero en un array de eventos (rápido y exportable). Para voces con estado (mapa logístico) o con parámetros en vivo, evaluar paso a paso.
- **Determinismo**: el aleatorio siempre con semilla (`rand(seed, n)`), nunca `Math.random()`, para que guardar un proyecto signifique reproducir lo mismo.

### 3.5 Rendimiento

- Evaluar 8 voces × 4 pasos por pulso × 2 pulsos/s (120 BPM) = 64 evaluaciones por segundo: insignificante.
- El costo real está en los **instrumentos** (polifonía de samplers, efectos). Limitar polifonía por voz y reutilizar instancias.
- La gráfica: redibujar solo cuando cambia la fórmula o el rango; el cursor de reproducción en una capa aparte.
- Modo bytebeat: compilar la expresión a una función JS **dentro del worklet** a partir del árbol de math.js (o un mini-compilador propio) para evitar la sobrecarga del intérprete en 48 000 evaluaciones/s.

### 3.6 Alternativas móviles

- **PWA** primero: la interfaz (lista de voces + gráfica) se adapta bien a pantallas pequeñas; teclado matemático personalizado para escribir fórmulas en el móvil (botones `sin`, `π`, `mod`, `^`, `t`, `n`).
- Nativa (Flutter/React Native con un motor de audio nativo) solo si se busca latencia mínima o publicar en tiendas; la lógica de mapeo (pura y determinista) se puede portar tal cual.

---

## 4. Modelo de datos y exportación

### 4.1 Conceptos

| Entidad              | Qué es                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Proyecto**         | Tempo, compás, swing, tónica, escala y una lista de voces.                                                     |
| **Voz**              | Una función + cómo leerla (tipo, dominio, resolución, mapeo de rango, regla de ritmo) + instrumento + mezcla.  |
| **Función guardada** | Fórmula reutilizable con nombre, parámetros por defecto y descripción. Una voz puede referenciarla o copiarla. |
| **Instrumento**      | Preset de sintetizador (JSON) o sampler (referencia a samples en Storage).                                     |
| **Patrón congelado** | El resultado materializado de una voz (lista de notas) para editarlo a mano o reutilizarlo.                    |

### 4.2 Esquema sugerido (Prisma)

```prisma
model MathProject {
  id          String     @id @default(cuid())
  userId      String
  title       String
  bpm         Float      @default(110)
  beatsPerBar Int        @default(4)
  beatUnit    Int        @default(4)
  swing       Float      @default(0)          // 0..0.5
  rootMidi    Int        @default(60)
  scale       String     @default("pentatonic_minor")
  customScale Int[]                           // si scale = "custom"
  voices      MathVoice[]
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
  @@index([userId])
}

model MathVoice {
  id           String        @id @default(cuid())
  projectId    String
  project      MathProject   @relation(fields: [projectId], references: [id], onDelete: Cascade)
  name         String
  order        Int
  role         String        // "melody" | "rhythm" | "chords" | "mod" | "audio"
  expression   String        // "3*sin(2*pi*t/8) + a"
  params       Json          // { "a": { "value": 0.5, "min": 0, "max": 2 } }
  domainMode   String        // "periodic" | "segment"
  period       Float?        // en pulsos (si periodic)
  segmentEnd   Float?        // X en pulsos (si segment)
  repeats      Int?          // null = infinito
  stepsPerBeat Int           @default(4)
  rangeMode    String        @default("auto")   // "auto" | "manual" | "direct"
  yMin         Float?
  yMax         Float?
  degreeMin    Int           @default(0)
  degreeMax    Int           @default(10)
  octaveShift  Int           @default(0)
  tieRepeats   Boolean       @default(true)
  rhythmRule   String?       // "threshold" | "zeroCross" | "intChange" | "probability" | "boolean"
  threshold    Float?
  seed         Int           @default(1)
  targetVoiceId String?      // para role = "mod": a qué voz modula
  targetParam  String?       // "velocity" | "duration" | "cutoff" | "pan" | "probability"
  instrumentId String?
  instrument   Instrument?   @relation(fields: [instrumentId], references: [id])
  volume       Float         @default(0.8)
  pan          Float         @default(0)
  muted        Boolean       @default(false)
}

model SavedFunction {
  id          String   @id @default(cuid())
  userId      String
  name        String
  expression  String
  params      Json
  description String?
  tags        String[]
  createdAt   DateTime @default(now())
  @@index([userId])
}

model Instrument {
  id        String      @id @default(cuid())
  userId    String?     // null = preset del sistema
  name      String
  kind      String      // "synth" | "fm" | "sampler" | "drum"
  params    Json        // oscilador, ADSR, filtro... o mapa nota→ruta de sample
  voices    MathVoice[]
}
```

Notas:

- Guardar la **expresión como texto** (y la versión del parser) es suficiente: la música se reconstruye de forma determinista. No hace falta guardar notas.
- Los samples de instrumentos van a **Supabase Storage**; RLS como el resto del proyecto.
- Una versión ligera puede guardar todo el proyecto en un solo campo `Json`; el esquema detallado facilita búsquedas y la librería.

### 4.3 Exportación

| Formato    | Cómo                                                                                                                                             | Notas                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| **MIDI**   | Recorrer `ciclo total` (mcm de periodos, o N compases) paso a paso, generar notas → `@tonejs/midi` (una pista por voz, canal 10 para percusión). | Exportación natural: lo que la app genera ya son notas. Ideal para seguir trabajando en un DAW. |
| **WAV**    | `Tone.Offline(({ transport }) => { ...mismas voces...; transport.start() }, duración)` → `AudioBuffer` → codificador WAV.                        | Mismo motor que en vivo. Esperar a que carguen los samples antes de renderizar.                 |
| **JSON**   | Proyecto completo (fórmulas + parámetros).                                                                                                       | Compartir y respaldar. Muy liviano.                                                             |
| **Enlace** | Codificar el JSON comprimido en la URL (como hace Strudel) o un ID público.                                                                      | Compartir sin cuenta.                                                                           |

---

## 5. Plan por fases, riesgos y mitigación

### Fase 0 — Prototipo (1 fin de semana)

- Una sola voz: input de fórmula → math.js → muestreo a 1/16 → pentatónica → `Tone.Synth`.
- BPM fijo, loop de 4 compases, gráfica simple de la curva.
- **Criterio de éxito**: escribir `sin(2*pi*t/8)` y escuchar un arpegio que sube y baja.

### Fase 1 — MVP

- Varias voces (melodía y ritmo), mute/solo, volumen.
- Selector de escala y tónica, rango automático, ligar notas repetidas.
- Dominio periódico y tramo `[0, X)` con loop; variables `t`, `x`, `i`, `n`.
- 4–5 instrumentos (synth, FM, bajo, kit de batería sintetizado).
- Gráfica con rejilla de escala y puntos muestreados; cursor de reproducción.
- Guardar/abrir proyectos (Prisma + Supabase). Exportar MIDI.

### Fase 2 — Expresividad

- Deslizadores de parámetros automáticos.
- Reglas de ritmo (umbral, cruce por cero, cambio de entero, probabilidad, booleana).
- Voces de modulación (velocity, duración, filtro, paneo).
- Acordes por grados.
- Librería de funciones y plantillas (euclidianos, logístico, Fibonacci, ruido).
- Sampler de piano y kits por samples. Exportar WAV.
- Edición en vivo con transición en el siguiente compás.

### Fase 3 — Versión completa

- Funciones con estado (recurrencias: `y_n = g(y_{n−1})`), con semilla y reinicio por loop.
- Modo **tasa de audio** (bytebeat/floatbeat) en AudioWorklet, como "instrumento" adicional.
- Escalas personalizadas y microtonales (EDO-n: `f = f0 · 2^(k/n)`).
- Arreglo: secciones (A, B, C) con distintas fórmulas, cadenas de patrones.
- Web MIDI: salida a sintes externos / DAW; entrada para fijar la tónica con un teclado.
- PWA con teclado matemático; compartir por enlace.

### Riesgos principales

| Riesgo                                                              | Impacto | Mitigación                                                                                                                    |
| ------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Las funciones "matemáticamente bonitas" suenan aburridas o caóticas | Alto    | Plantillas curadas, pentatónica por defecto, ligar repetidas, rango de 1–2 octavas, modulación de velocity para dar dinámica. |
| Usuario no sabe escribir fórmulas                                   | Alto    | Plantillas, deslizadores, edición visual de la curva, teclado matemático, mensajes de error claros.                           |
| Inyección de código si se comparten proyectos                       | Alto    | Parser seguro (math.js o propio), sin `eval`; límite de tamaño de expresión y de tiempo de evaluación.                        |
| Fórmulas con `NaN`, `∞` o costosas                                  | Medio   | Validar al compilar; muestrear en una prueba antes de aplicar; reemplazar valores no finitos por silencio.                    |
| Cortes o desfases en el audio                                       | Medio   | Scheduler con lookahead; nada pesado en callbacks; compilación fuera del bucle.                                               |
| Cambiar fórmulas en vivo produce saltos                             | Bajo    | Aplicar en el siguiente paso/compás; fundido opcional.                                                                        |
| Samples pesados en móvil                                            | Medio   | Carga diferida, samples comprimidos, sintes como alternativa por defecto.                                                     |
| Alcance excesivo                                                    | Alto    | Respetar fases; validar con la Fase 0 si "engancha".                                                                          |

---

## 6. Pseudocódigo y snippets clave

### 6.1 Escalas y conversión grado → MIDI

```ts
export const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  pentatonic_major: [0, 2, 4, 7, 9],
  pentatonic_minor: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
  whole_tone: [0, 2, 4, 6, 8, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

const mod = (a: number, m: number) => ((a % m) + m) % m;

export function degreeToMidi(degree: number, rootMidi: number, scale: number[]): number {
  const k = scale.length;
  const octave = Math.floor(degree / k);
  return rootMidi + 12 * octave + scale[mod(degree, k)];
}

export const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
```

### 6.2 Compilar la fórmula de forma segura

```ts
import { create, all } from 'mathjs';

const math = create(all);

// Funciones musicales extra disponibles en las fórmulas
math.import(
  {
    saw: (x: number) => x - Math.floor(x),
    tri: (x: number) => 1 - Math.abs(2 * (x - Math.floor(x)) - 1),
    square: (x: number) => (x - Math.floor(x) < 0.5 ? 1 : -1),
    euclid: (n: number, k: number, steps: number) =>
      Math.floor((n * k) / steps) !== Math.floor(((n - 1) * k) / steps) ? 1 : 0,
    rand: (seed: number, n: number) => hash01(seed * 9973 + n), // pseudoaleatorio determinista
  },
  { override: true },
);

export type Compiled = (scope: Record<string, number>) => number;

export function compileExpression(src: string): {
  fn?: Compiled;
  error?: string;
  freeVars: string[];
} {
  try {
    const node = math.parse(src);
    const reserved = new Set(['t', 'x', 'i', 'n', 'pi', 'e', 'y']);
    const freeVars = node
      .filter((nd: any) => nd.isSymbolNode && !(nd.name in math) && !reserved.has(nd.name))
      .map((nd: any) => nd.name);
    const code = node.compile();
    const fn: Compiled = (scope) => {
      const v = Number(code.evaluate(scope));
      return Number.isFinite(v) ? v : NaN;
    };
    fn({ t: 0, x: 0, i: 0, n: 0, y: 0, ...Object.fromEntries(freeVars.map((v) => [v, 0])) }); // prueba
    return { fn, freeVars: [...new Set(freeVars)] }; // freeVars → deslizadores automáticos
  } catch (err) {
    return { error: (err as Error).message, freeVars: [] };
  }
}
```

### 6.3 Muestrear f(t) y cuantizar a la escala

```ts
type Voice = {
  fn: Compiled;
  role: 'melody' | 'rhythm';
  domainMode: 'periodic' | 'segment';
  period?: number; // pulsos
  segmentEnd?: number; // X en pulsos
  repeats?: number | null;
  stepsPerBeat: number;
  rangeMode: 'auto' | 'manual' | 'direct';
  yMin: number;
  yMax: number;
  degreeMin: number;
  degreeMax: number;
  tieRepeats: boolean;
  rhythmRule?: 'threshold' | 'zeroCross' | 'intChange' | 'probability' | 'boolean';
  threshold?: number;
  params: Record<string, number>;
  state: { prevY?: number; prevMidi?: number; y?: number }; // para ritmos y recurrencias
};

// Calcula el rango automático muestreando un ciclo o el tramo
export function autoRange(v: Voice): [number, number] {
  const span = v.domainMode === 'periodic' ? (v.period ?? 16) : (v.segmentEnd ?? 16);
  let lo = Infinity,
    hi = -Infinity;
  const N = Math.max(64, span * v.stepsPerBeat);
  for (let s = 0; s < N; s++) {
    const t = (s / N) * span;
    const y = v.fn({ t, x: t, i: 0, n: s, ...v.params });
    if (Number.isFinite(y)) {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  }
  return lo < hi ? [lo, hi] : [lo - 1, lo + 1];
}

// Evalúa la voz en el paso global n; devuelve un evento o null
export function evalStep(v: Voice, n: number, root: number, scale: number[]) {
  const t = n / v.stepsPerBeat; // tiempo global en pulsos
  let x = t,
    i = 0;
  if (v.domainMode === 'segment' && v.segmentEnd) {
    i = Math.floor(t / v.segmentEnd); // número de repetición
    if (v.repeats != null && i >= v.repeats) return null;
    x = t - i * v.segmentEnd; // tiempo local dentro del tramo
  } else if (v.period) {
    x = t % v.period; // mantiene números pequeños
  }
  const y = v.fn({ t, x, i, n, y: v.state.y ?? 0, ...v.params });
  const prevY = v.state.prevY;
  v.state.prevY = y;
  v.state.y = y;
  if (!Number.isFinite(y)) return null;

  if (v.role === 'rhythm') {
    const hit = (() => {
      switch (v.rhythmRule) {
        case 'threshold':
          return y > (v.threshold ?? 0);
        case 'zeroCross':
          return prevY !== undefined && prevY <= 0 && y > 0;
        case 'intChange':
          return prevY !== undefined && Math.floor(y) !== Math.floor(prevY);
        case 'probability':
          return hash01(n * 7919 + 17) < Math.max(0, Math.min(1, y));
        default:
          return y !== 0; // booleana
      }
    })();
    return hit ? { type: 'hit' as const, velocity: Math.min(1, 0.5 + Math.abs(y) / 2) } : null;
  }

  // Melodía: valor → grado → MIDI
  let degree: number;
  if (v.rangeMode === 'direct') {
    degree = Math.round(y);
  } else {
    const u = Math.max(0, Math.min(1, (y - v.yMin) / (v.yMax - v.yMin)));
    degree = v.degreeMin + Math.round(u * (v.degreeMax - v.degreeMin));
  }
  const midi = degreeToMidi(degree, root, scale);
  if (v.tieRepeats && midi === v.state.prevMidi) return { type: 'tie' as const }; // alarga la nota anterior
  v.state.prevMidi = midi;
  return { type: 'note' as const, midi };
}
```

### 6.4 Scheduler con Tone.js (todas las voces sincronizadas)

```ts
import * as Tone from 'tone';

export async function startEngine(
  project: { bpm: number; root: number; scale: number[]; voices: Voice[] },
  instruments: Map<Voice, Tone.PolySynth | Tone.Sampler | Tone.MembraneSynth>,
) {
  await Tone.start(); // en el clic de ▶
  const transport = Tone.getTransport();
  transport.bpm.value = project.bpm;

  const STEPS_PER_BEAT = 12; // mcm(3, 4): soporta tresillos y semicorcheas a la vez
  let tick = 0;
  const pending = new Map<Voice, { midi: number; start: number; steps: number }>(); // para notas ligadas

  transport.scheduleRepeat(
    (time) => {
      const secPerTick = 60 / project.bpm / STEPS_PER_BEAT;
      for (const v of project.voices) {
        const ratio = STEPS_PER_BEAT / v.stepsPerBeat;
        if (tick % ratio !== 0) continue; // esta voz no tiene paso en este tick
        const n = tick / ratio;
        const ev = evalStep(v, n, project.root, project.scale);
        const inst = instruments.get(v)!;
        const stepDur = ratio * secPerTick;

        if (ev?.type === 'tie' && pending.has(v)) {
          pending.get(v)!.steps++;
          continue;
        }
        // cerrar nota pendiente (si la había) y disparar la nueva
        const p = pending.get(v);
        if (p) {
          (inst as any).triggerAttackRelease(
            Tone.Frequency(p.midi, 'midi').toFrequency(),
            p.steps * stepDur * 0.95,
            p.start,
          );
          pending.delete(v);
        }
        if (ev?.type === 'note') pending.set(v, { midi: ev.midi, start: time, steps: 1 });
        if (ev?.type === 'hit') (inst as any).triggerAttackRelease('C2', '16n', time, ev.velocity);
      }
      tick++;
    },
    `${192 / STEPS_PER_BEAT}i`,
  ); // "16i": un tick = 1/12 de negra (PPQ 192, ver nota)

  transport.start();
}
```

> Nota de implementación: el intervalo de `scheduleRepeat` debe ser la duración de un tick (`1 / STEPS_PER_BEAT` de negra). En Tone.js se puede expresar en _ticks_ del transporte (`"Ni"`, con `N = PPQ / STEPS_PER_BEAT`; el PPQ por defecto es 192, así que 192/12 = 16 → `"16i"`), o en segundos si el BPM es fijo. El esquema "notas pendientes" retrasa el disparo de una nota hasta saber cuánto dura (por las ligaduras); la alternativa más simple es precalcular el ciclo entero (§3.4) y programarlo con `Tone.Part`.

### 6.5 Scheduler propio sin librerías (patrón lookahead)

```ts
const ctx = new AudioContext({ latencyHint: 'interactive' });
const LOOKAHEAD_MS = 25; // cada cuánto se despierta JS
const SCHEDULE_AHEAD = 0.1; // segundos programados por adelantado
let nextStepTime = 0,
  step = 0;

function scheduler() {
  while (nextStepTime < ctx.currentTime + SCHEDULE_AHEAD) {
    for (const v of voices) {
      const ev = evalStep(v, step, root, scale);
      if (ev?.type === 'note') playOsc(midiToFreq(ev.midi), nextStepTime, stepSeconds * 0.9);
    }
    nextStepTime += stepSeconds; // stepSeconds = 60 / bpm / stepsPerBeat
    step++;
  }
}
setInterval(scheduler, LOOKAHEAD_MS);

function playOsc(freq: number, when: number, dur: number) {
  const osc = new OscillatorNode(ctx, { type: 'triangle', frequency: freq });
  const g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(0.3, when + 0.01); // ataque
  g.gain.exponentialRampToValueAtTime(0.001, when + dur); // caída
  osc.connect(g).connect(ctx.destination);
  osc.start(when);
  osc.stop(when + dur + 0.05);
}
```

### 6.6 Exportar a MIDI

```ts
import { Midi } from '@tonejs/midi';

export function exportMidi(
  project: { bpm: number; root: number; scale: number[]; voices: Voice[] },
  bars: number,
) {
  const midi = new Midi();
  midi.header.setTempo(project.bpm);
  const secPerBeat = 60 / project.bpm;
  for (const v of project.voices) {
    const track = midi.addTrack();
    track.name = 'voz';
    if (v.role === 'rhythm') track.channel = 9; // canal 10 (índice 9) = percusión GM
    const steps = bars * 4 * v.stepsPerBeat;
    const stepSec = secPerBeat / v.stepsPerBeat;
    v.state = {};
    let open: { midi: number; time: number; dur: number } | null = null;
    for (let n = 0; n < steps; n++) {
      const ev = evalStep(v, n, project.root, project.scale);
      if (ev?.type === 'tie' && open) {
        open.dur += stepSec;
        continue;
      }
      if (open) {
        track.addNote({ midi: open.midi, time: open.time, duration: open.dur });
        open = null;
      }
      if (ev?.type === 'note') open = { midi: ev.midi, time: n * stepSec, dur: stepSec };
      if (ev?.type === 'hit')
        track.addNote({ midi: 36, time: n * stepSec, duration: stepSec, velocity: ev.velocity });
    }
    if (open) track.addNote({ midi: open.midi, time: open.time, duration: open.dur });
  }
  return new Blob([midi.toArray()], { type: 'audio/midi' });
}
```

### 6.7 Modo tasa de audio (bytebeat) en un AudioWorklet

```js
// bytebeat-processor.js — la función recibe t (contador de muestras a 8 kHz clásico) y devuelve 0..255
class BytebeatProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.t = 0;
    this.rate = options.processorOptions.rate ?? 8000; // tasa "virtual" del bytebeat
    this.fn = (t) => (t * ((t >> 5) | (t >> 8))) >> (t >> 16); // en la app: función compilada recibida por mensaje
  }
  process(_in, outputs) {
    const out = outputs[0][0];
    const step = this.rate / sampleRate;
    for (let i = 0; i < out.length; i++) {
      const v = this.fn(Math.floor(this.t)) & 255;
      out[i] = (v / 127.5 - 1) * 0.3; // 0..255 → −1..1
      this.t += step;
    }
    return true;
  }
}
registerProcessor('bytebeat', BytebeatProcessor);
```

> Seguridad: en el worklet no hay `math.js` cargado por defecto; la función se puede reconstruir a partir del árbol de expresión ya validado (generando código solo con operadores y funciones de una lista blanca), nunca a partir del texto crudo del usuario.

---

## 7. Referencias y proyectos parecidos

### Música algorítmica y live coding

- **Strudel**: port de TidalCycles a JavaScript, live coding de patrones directamente en el navegador; código abierto (GPL-3). — Artículo ICLC 2023: <https://iclc.toplap.org/2023/catalogue/paper/strudel-live-coding-patterns-on-the-web.html> · Nota en CDM: <https://cdm.link/musical-powerful-live-coding-in-the-browser-is-near-with-strudel-usable-now/>
- **Sonic Pi** (Sam Aaron): entorno de live coding basado en Ruby, pensado para enseñar programación con música. — <https://en.wikipedia.org/wiki/Sonic_Pi>
- **Bytebeat** (Viznut, 2011): música generada por una sola expresión de `t`. — Artículo académico: <https://arxiv.org/abs/1112.1368> · Colección de código: <https://github.com/kragen/viznut-music> · Compositor en el navegador: <https://sarpnt.github.io/bytebeat-composer>
- **IanniX**: secuenciador gráfico con scripts en JavaScript para partituras generativas. — <https://github.com/buzzinglight/IanniX>

### Matemática y ritmo

- **Ritmos euclidianos** — G. Toussaint, _The Euclidean Algorithm Generates Traditional Musical Rhythms_ (BRIDGES 2005): <https://cgm.cs.mcgill.ca/~godfried/publications/banff.pdf> · Resumen: <https://en.wikipedia.org/wiki/Euclidean_rhythm>
- **The Distance Geometry of Music** (Demaine, Toussaint et al.): <https://arxiv.org/abs/0705.4085>

### Graficar y oír funciones

- **Desmos – Audio Trace**: recorre una curva de izquierda a derecha y la convierte en tono (accesibilidad). — <https://help.desmos.com/hc/en-us/articles/37064105800333-Audio-Trace>
- **Enseñar pendiente con música** (Edutopia, uso en clase de Desmos): <https://www.edutopia.org/article/teaching-slope-through-music>

### Teoría musical interactiva

- **Ableton – Learning Music** (escalas, acordes, ritmos en el navegador): <https://www.ableton.com/en/blog/learn-music-in-your-browser/>
- **Chrome Music Lab – Song Maker** (secuenciador web hecho con Web Audio, WebMIDI y Tone.js): <https://experiments.withgoogle.com/song-maker>

### Documentación técnica

- **math.js – parsing y compilación de expresiones**: <https://mathjs.org/docs/expressions/parsing.html> · Sintaxis: <https://mathjs.org/docs/expressions/syntax.html>
- **Tone.js**: <https://github.com/Tonejs/Tone.js> · `Offline`: <https://tonejs.github.io/docs/15.0.4/functions/Offline.html> · `Transport` (14.7): <https://tonejs.github.io/docs/14.7.58/Transport>
- **@tonejs/midi**: <https://github.com/Tonejs/Midi>
- **"A tale of two clocks"** (scheduling con lookahead): <https://web.dev/articles/audio-scheduling>
- **AudioWorklet** (MDN): <https://developer.mozilla.org/docs/Web/API/Web_Audio_API/Using_AudioWorklet>
- **OfflineAudioContext** (MDN): <https://developer.mozilla.org/docs/Web/API/OfflineAudioContext>
- **Web MIDI API** (MDN): <https://developer.mozilla.org/docs/Web/API/Web_MIDI_API>
