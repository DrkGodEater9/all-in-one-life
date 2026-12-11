# Música con funciones

Compón música escribiendo funciones matemáticas. Cada función es una **voz** (melodía o acordes) o un **ritmo** (percusión). La app muestrea la función al ritmo del tempo, convierte cada valor en una nota de la escala elegida (o en un golpe sí/no) y la toca con el instrumento que escojas. Varias funciones suenan a la vez como una banda, y cada una se ve graficada con un cursor que avanza mientras suena.

```
f(t) = sin(2*pi*t/8)            una melodía que sube y baja cada 2 compases
f(n) = n mod 4 == 0             un bombo en cada pulso
f(n) = euclid(n, 3, 8)          el tresillo cubano como ritmo euclidiano
f(x, i) = sin(2*pi*x/4) * (1+i) un tramo en loop que se abre en cada vuelta
```

Es una app web 100 % en el navegador: no tiene backend, no necesita cuenta y guarda las composiciones en el propio navegador.

## Contenido

- [Qué puedes hacer](#qué-puedes-hacer)
- [Instalar, correr y probar](#instalar-correr-y-probar)
- [Crear su propio repositorio](#crear-su-propio-repositorio)
- [Cómo se usa](#cómo-se-usa)
- [Cómo funciona por dentro](#cómo-funciona-por-dentro)
- [Arquitectura](#arquitectura)
- [Modelo de datos](#modelo-de-datos)
- [Decisiones técnicas](#decisiones-técnicas)
- [Estructura del código](#estructura-del-código)
- [Diseño y fundamentos](#diseño-y-fundamentos)
- [Calidad, seguridad y accesibilidad](#calidad-seguridad-y-accesibilidad)
- [Hoja de ruta](#hoja-de-ruta)
- [Investigación y referencias](#investigación-y-referencias)

## Qué puedes hacer

- Escribir funciones con validación en vivo y mensajes de error claros en español (con la posición del error y sugerencias como "¿Quisiste decir 'sin'?").
- Usar las variables `t` (tiempo global en pulsos), `x` (tiempo local del tramo o periodo), `i` (número de vuelta) y `n` (índice del paso).
- Elegir para cada voz:
  - **Tipo**: melodía, acordes (tríada sobre el grado) o ritmo.
  - **Dominio**: cíclica (periodo declarado o detectado automáticamente) o tramo `[0, X)` en loop con repeticiones finitas o infinitas.
  - **Resolución**: 1, 2, 3, 4, 6 u 8 pasos por pulso (negras, corcheas, tresillos, semicorcheas...).
  - **Rango → notas**: automático (muestreando la función), manual (`y_min`, `y_max`) o directo (el valor es el grado).
  - **Grados** mínimo y máximo, octava, ligar notas repetidas.
  - **Regla de ritmo**: booleana, umbral, cruce por cero, cambio de entero o probabilidad con semilla.
  - **Instrumento**: piano eléctrico, sinte lead, chiptune, campana FM, bajo, pad, pulsado, bombo, caja, hi-hat y palmas (todos sintetizados, sin descargar samples).
  - **Mezcla**: volumen, paneo, mute y solo.
- **Parámetros automáticos**: cualquier nombre libre en la fórmula (por ejemplo `a`) crea un deslizador que cambia la música en vivo.
- Ajustes globales: tempo, compás, swing, tónica, escala (mayor, menor, armónica, modos, pentatónicas, blues, tonos enteros, cromática) y octava base.
- Ver cada función graficada sobre la rejilla de la escala, con las notas cuantizadas encima (piano roll) y el cursor de reproducción.
- Editar mientras suena: el cambio entra en el siguiente paso. Si la fórmula queda a medio escribir (con error), sigue sonando su última versión válida.
- Ver cada cuánto se repite todo el conjunto (mcm de los ciclos de las voces).
- Guardar, abrir y borrar composiciones en el navegador; el borrador se guarda solo.
- Importar y exportar la composición como JSON; exportar a **MIDI** (una pista por voz, percusión en el canal 10) y a **WAV** (render offline con los mismos instrumentos).
- 19 funciones de ejemplo y 4 composiciones de ejemplo listas para probar.

## Instalar, correr y probar

Requisitos: Node.js 20.19 o superior (la versión recomendada está en `.nvmrc`) y npm.

```bash
npm install
```

```bash
npm run dev
```

Abre la dirección que muestra la terminal (por defecto `http://localhost:5173`) y pulsa **Reproducir** (o la barra espaciadora). Los navegadores solo permiten sonar después de un clic, por eso el audio arranca con el botón.

| Script                 | Qué hace                                                                  |
| ---------------------- | ------------------------------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo con recarga en caliente.                           |
| `npm run build`        | Revisa los tipos (`tsc -b`) y genera la versión de producción en `dist/`. |
| `npm run preview`      | Sirve la carpeta `dist/` para probar la versión de producción.            |
| `npm run lint`         | ESLint (TypeScript estricto y reglas de React Hooks).                     |
| `npm test`             | Pruebas unitarias con Vitest.                                             |
| `npm run test:watch`   | Pruebas en modo observación.                                              |
| `npm run format`       | Formatea todo con Prettier.                                               |
| `npm run format:check` | Comprueba el formato sin cambiar archivos (lo usa la CI).                 |
| `npm run typecheck`    | Solo revisa los tipos.                                                    |

`dist/` es un sitio estático (usa rutas relativas), así que se puede publicar en cualquier hosting estático: GitHub Pages, Netlify, Vercel, Cloudflare Pages o un servidor propio.

## Crear su propio repositorio

Esta carpeta es autocontenida: no depende de nada fuera de ella. Para convertirla en un repositorio independiente:

1. Copia la carpeta completa a donde quieras (sin `node_modules` ni `dist`, que se regeneran):

   ```bash
   cp -r musica-funciones ~/proyectos/musica-funciones
   ```

2. Inicializa Git y haz el primer commit:

   ```bash
   cd ~/proyectos/musica-funciones
   ```

   ```bash
   git init -b main
   ```

   ```bash
   git add .
   ```

   ```bash
   git commit -m "Primera versión de Música con funciones"
   ```

3. Crea el repositorio remoto. Con la CLI de GitHub:

   ```bash
   gh repo create musica-funciones --public --source . --remote origin
   ```

   O créalo vacío desde la web de GitHub y conéctalo:

   ```bash
   git remote add origin https://github.com/TU_USUARIO/musica-funciones.git
   ```

4. Sube la rama:

   ```bash
   git push -u origin main
   ```

Al quedar en la raíz del repositorio, el flujo de `.github/workflows/ci.yml` se activa solo: en cada push y pull request instala dependencias con `npm ci` y ejecuta lint, formato, pruebas y build.

## Cómo se usa

1. Abre **Abrir → Ejemplos** y carga "Ola pentatónica", o empieza con **Nueva**.
2. Escribe una fórmula en el campo `f(t, x, i, n) =` de una voz. Si tiene un error, aparece debajo en rojo.
3. Pulsa **Reproducir**. El cursor rojo recorre la gráfica; los rectángulos verdes son las notas que suenan y los amarillos, los golpes.
4. Cambia tónica, escala, tempo o swing arriba; abre **Ajustes de la voz** para el dominio, la resolución, el rango y la regla de ritmo.
5. Agrega voces con **Agregar voz** o desde **Agregar desde un ejemplo**.
6. **Guardar** guarda en este navegador; **Exportar JSON** descarga un archivo para respaldar o compartir. **Exportar MIDI** y **Exportar WAV** usan el número de compases indicado (o, si se deja vacío, el ciclo total del proyecto).

La sección **Ayuda** de la app lista todas las funciones disponibles. Resumen:

| Grupo                  | Funciones                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| Trigonométricas        | `sin cos tan asin acos atan atan2 sinh cosh tanh`                                        |
| Potencias y logaritmos | `exp log ln log2 log10 sqrt cbrt pow hypot`                                              |
| Redondeo y rango       | `abs sign floor ceil round trunc fract min max clamp lerp mod step`                      |
| Ondas de periodo 1     | `saw(x)` en [0, 1), `tri(x)` en [0, 1], `square(x[, ciclo])` en {-1, 1}                  |
| Música y azar          | `euclid(n, k, pasos[, rotación])`, `rand(n[, semilla])`, `noise(x[, semilla])`, `fib(n)` |
| Constantes             | `pi` (o `π`), `tau`, `e`, `phi`                                                          |
| Alias en español       | `sen`, `raiz`, `piso`, `techo`, `redondear`                                              |

Operadores: `+ - * / ^`, `mod` o `%` (resto siempre positivo), comparaciones `< <= > >= == !=` (dan 1 o 0), `and or not`, condición `c ? a : b` y multiplicación implícita (`2pi`, `3(t+1)`).

### Ejemplos para probar

| Fórmula                                                       | Tipo y ajustes         | Cómo suena                                         |
| ------------------------------------------------------------- | ---------------------- | -------------------------------------------------- |
| `sin(2*pi*t/8)`                                               | Melodía                | Sube y baja suavemente en 2 compases.              |
| `abs((t mod 4) - 2)`                                          | Melodía                | Arpegio en línea recta, sube y baja cada 4 pulsos. |
| `t mod 8`                                                     | Melodía                | Escala ascendente que vuelve a empezar.            |
| `floor(t) mod 5`                                              | Melodía, ligar         | Notas largas que suben de a una.                   |
| `(3*n) mod 7`                                                 | Melodía, rango directo | Recorre la escala de 3 en 3.                       |
| `sin(t) + sin(1.5*t)`                                         | Melodía                | Dos ondas desfasadas: tarda mucho en repetirse.    |
| `sin(2*pi*x/4) * (1 + i)`                                     | Tramo X = 4            | La melodía se abre en cada vuelta.                 |
| `x^2`                                                         | Tramo X = 4            | Empieza lento y acelera hacia agudos.              |
| `fib(n) mod 7`                                                | Rango directo          | Fibonacci módulo 7 (ciclo de Pisano de 16).        |
| `noise(t/2, 7)`                                               | Melodía                | Improvisación reproducible; cambia la semilla.     |
| `floor(t/4) mod 4 == 1 ? 3 : (floor(t/4) mod 4 == 2 ? 4 : 0)` | Acordes, directo       | I - IV - V - I, un acorde por compás.              |
| `n mod 4 == 0`                                                | Ritmo, booleana        | Bombo en cada pulso.                               |
| `euclid(n, 3, 8)`                                             | Ritmo, corcheas        | Tresillo cubano.                                   |
| `(n mod 3 == 0) or (n mod 4 == 0)`                            | Ritmo                  | Polirritmia 3 contra 4 en una sola voz.            |
| `sin(2*pi*t)`                                                 | Ritmo, umbral 0.5      | Golpes agrupados en cada pulso.                    |
| `tri(t/8)`                                                    | Ritmo, probabilidad    | Densidad que crece y decrece ("lluvia").           |
| `sin(2*pi*t/3)`                                               | Ritmo, cruce por cero  | Un golpe cada 3 pulsos.                            |

## Cómo funciona por dentro

### Del valor a la nota

```mermaid
flowchart LR
  F["Fórmula<br/>sin(2*pi*t/8)"] --> P["Parser seguro<br/>texto → árbol"]
  P --> C["Compilador<br/>árbol → función"]
  C --> S["Muestreo<br/>paso n → t, x, i"]
  S --> Y["Valor y = f(t, x, i, n)"]
  Y -->|melodía / acordes| M["Normalizar a grado<br/>y → u ∈ [0,1] → grado"]
  M --> E["Grado → MIDI<br/>según tónica y escala"]
  E --> L["Ligar notas repetidas<br/>→ nota con duración"]
  Y -->|ritmo| R["Regla de ritmo<br/>¿golpe sí o no?"]
  L --> A["Instrumento<br/>(Web Audio)"]
  R --> A
  A --> O[("Altavoces,<br/>MIDI o WAV")]
```

### Muestreo: dos relojes distintos

La función no se evalúa de forma continua: se lee solo en los instantes de una rejilla. Con `r` pasos por pulso, el paso `n` ocurre en el pulso `t = n / r`. Con semicorcheas (`r = 4`) se lee en `t = 0, 0.25, 0.5, ...`. Esto ya **cuantiza en el tiempo**: no hace falta redondear nada.

Esa es la "tasa de control" (unas pocas lecturas por pulso, para decidir qué nota suena). El sonido en sí se genera a 44 100 o 48 000 muestras por segundo con osciladores de la Web Audio API: son dos escalas de tiempo diferentes.

Internamente el reloj avanza en una rejilla de **24 ticks por pulso**, que es el mínimo común múltiplo de 1, 2, 3, 4, 6 y 8. Así una voz en tresillos y otra en semicorcheas caen exactamente en su sitio y no se desfasan.

### Dominio: cíclica o tramo en loop

- **Cíclica (periódica)**: `f(t + P) = f(t)`. Se evalúa con `t` creciendo sin reiniciarse. Si declaras el periodo `P` (o se detecta), `x = t mod P` e `i = floor(t / P)`: los números se mantienen pequeños aunque la música dure horas.
- **Tramo `[0, X)` en loop**: se repite el trozo inicial de la función.

  ```
  i = floor(t / X)     número de vuelta (0, 1, 2...)
  x = t - i·X          tiempo local dentro del tramo
  ```

  Con repeticiones finitas `R`, la voz calla cuando `i ≥ R`. En el primer paso de cada vuelta la nota se vuelve a atacar aunque coincida con la anterior, para que se note el reinicio.

Exponer `t`, `x`, `i` y `n` a la vez es lo que permite fórmulas como `sin(2*pi*x/4) * (1 + i)`: la forma se repite en cada tramo, pero cambia con el número de vuelta.

### Periodicidad y ciclo total

La app **detecta el periodo** de cada voz muestreando hasta 128 pulsos en la rejilla de pasos y buscando el menor desplazamiento `p` que deja la secuencia igual (`y[k] = y[k + p]` para todos los `k` de la muestra, que contiene al menos dos ciclos). Se hace sobre los valores que de verdad suenan, así que `sin(2*pi*t/8) + 0.4*sin(2*pi*t/3)` da 24 pulsos (el mcm de 8 y 3) y `noise(t)` no tiene periodo.

Con los ciclos de las voces audibles se calcula el **ciclo total** del proyecto como su mínimo común múltiplo. Dos voces de periodos 3 y 4 pulsos se repiten juntas cada `mcm(3, 4) = 12` pulsos: la polirritmia 3:4 clásica. Ese ciclo es la duración por defecto al exportar.

### Mapeo a escalas

Una escala es una lista de semitonos desde la tónica: mayor `0 2 4 5 7 9 11`, pentatónica menor `0 3 5 7 10`, etc. Un **grado** es una posición dentro de la escala. Para una escala de `k` notas:

```
octava = floor(grado / k)
midi   = tónica + 12·octava + escala[grado mod k]       (mod siempre positivo)
frecuencia = 440 · 2^((midi − 69) / 12)
```

Así los grados negativos o mayores que `k` bajan o suben de octava sin casos especiales, y **toda nota cae dentro de la escala**: con la pentatónica es imposible sonar desafinado.

Para pasar del valor `y` al grado hay tres modos:

```
automático / manual:  u = clamp((y − y_min) / (y_max − y_min), 0, 1)
                      grado = grado_min + round(u · (grado_max − grado_min))
directo:              grado = round(y)
```

En modo automático `y_min` e `y_max` salen de muestrear un ciclo (o las primeras vueltas del tramo), ignorando `NaN` e infinitos. El modo directo es más predecible para fórmulas pensadas como música, por ejemplo `t mod 7` o `(3*n) mod 7`. Los valores no finitos (como `1/0` o `sqrt(-1)`) se convierten en silencio.

**Acordes**: el valor da un grado `g` y suena la tríada `g, g+2, g+4` de la escala. Una función que vale `0, 3, 4, 0` produce I - IV - V - I sin saber teoría.

**Ligaduras**: si dos pasos seguidos dan la misma nota, se unen en una nota larga (hasta un compás). Con funciones suaves suena mucho más musical que repetir golpes.

### Ritmo frente a melodía

En una voz de melodía importa **cuánto** vale la función (la altura). En una voz de ritmo importa **cuándo** pasa algo: cada paso se convierte en golpe o silencio según una regla.

| Regla            | Golpe en el paso `n` si...    | Resultado típico                                          |
| ---------------- | ----------------------------- | --------------------------------------------------------- |
| Booleana         | `f(n) ≠ 0`                    | Fórmulas lógicas: `n mod 4 == 0`, `euclid(n, 3, 8)`.      |
| Umbral           | `f(n) > θ`                    | Ráfagas mientras la curva está "arriba".                  |
| Cruce por cero   | `f(n−1) ≤ 0 < f(n)`           | Un golpe por ciclo: el periodo de la función es el ritmo. |
| Cambio de entero | `floor(f(n)) ≠ floor(f(n−1))` | Más golpes donde la curva sube más rápido.                |
| Probabilidad     | `rand(n, semilla) < f(n)`     | Ritmos generativos con densidad variable y reproducibles. |

La intensidad del golpe sale de `|f(n)|`. El ritmo euclidiano `E(k, n)` reparte `k` golpes en `n` pasos lo más uniformemente posible y genera muchos ritmos tradicionales (Toussaint, 2005); aquí es una función cerrada: `floor(m·k/n) ≠ floor((m−1)·k/n)`.

### Determinismo

Todo es determinista: `rand` y `noise` usan un hash con semilla, nunca `Math.random()`. Por eso guardar una composición es guardar solo sus fórmulas y ajustes: al abrirla se reconstruye exactamente la misma música, y el motor en vivo, el MIDI y el WAV producen las mismas notas.

### El planificador ("dos relojes")

El temporizador de JavaScript no es preciso (puede retrasarse decenas de milisegundos), pero el reloj de audio sí. El motor usa el patrón conocido como _"a tale of two clocks"_:

```mermaid
sequenceDiagram
  participant JS as Temporizador JS (cada 25 ms)
  participant SEQ as Secuenciador (lógica pura)
  participant WA as Reloj de audio (Web Audio)
  loop mientras suena
    JS->>JS: ¿qué ticks caen en los próximos 120 ms?
    JS->>SEQ: stepEvent(voz, n) para cada voz con paso en ese tick
    SEQ-->>JS: nota (MIDIs, duración) o golpe, o nada
    JS->>WA: programar osciladores en el instante exacto
  end
  WA-->>WA: suena con precisión de muestra
```

Dentro del bucle no se compila ni se renderiza nada: las fórmulas se compilan al escribirlas. La gráfica dibuja el cursor en su propia capa con `requestAnimationFrame`, consultando qué pulso está sonando según el reloj de audio.

## Arquitectura

```mermaid
flowchart TB
  subgraph UI["Interfaz (React)"]
    APP[App: estado del proyecto]
    VC[VoiceCard: fórmula, ajustes, mezcla]
    FG[FunctionGraph: Canvas + cursor]
    TR[Transport: tempo, escala, reproducir]
    PM[ProjectMenu: guardar, abrir, exportar]
  end
  subgraph EXPR["expr: expresiones"]
    LEX[lexer] --> PAR[parser Pratt] --> CMP[compilador a closures]
    FN[lista blanca de funciones]
  end
  subgraph MUSIC["music: teoría y secuenciador (puro)"]
    SC[escalas y grados]
    SEQ[muestreo, mapeo, ritmo,<br/>periodo, ciclo, render de notas]
  end
  subgraph AUDIO["audio: Web Audio"]
    ENG[AudioEngine: planificador en vivo]
    INS[instrumentos sintetizados]
    REN[render offline]
  end
  subgraph OUT["export y storage"]
    MIDI[escritor MIDI]
    WAV[codificador WAV]
    ST[repositorio localStorage + JSON]
  end
  APP --> VC & TR & PM
  VC --> FG
  APP -->|voces| SEQ
  SEQ --> CMP
  CMP --> FN
  SEQ --> SC
  APP -->|snapshot| ENG
  ENG --> SEQ
  ENG --> INS
  PM --> REN --> INS
  REN --> WAV
  PM --> MIDI
  MIDI --> SEQ
  PM --> ST
  FG --> SEQ
```

Las capas solo dependen hacia abajo: `expr` no sabe de música, `music` no sabe de audio ni de React, y `audio` y `export` consumen las notas que produce `music`. Toda la lógica musical es pura (sin estado ni efectos), lo que permite probarla sin navegador y garantiza que lo que suena, lo que se ve en la gráfica y lo que se exporta coincidan.

## Modelo de datos

```mermaid
classDiagram
  class Project {
    version: 1
    id: string
    name: string
    bpm: number
    beatsPerBar: number
    swing: number (0 a 0.5)
    root: number (0 = Do ... 11 = Si)
    baseOctave: number
    scale: ScaleId
    exportBars: number | null
    updatedAt: number
  }
  class Voice {
    id: string
    name: string
    expression: string
    role: melody | chords | rhythm
    instrument: InstrumentId
    domain: periodic | segment
    period: number | null
    segmentEnd: number
    repeats: number | null
    stepsPerBeat: 1 | 2 | 3 | 4 | 6 | 8
    rangeMode: auto | manual | direct
    yMin, yMax: number
    degreeMin, degreeMax: number
    octave: number
    tie: boolean
    rhythmRule: RhythmRule
    threshold: number
    seed: number
    volume, pan: number
    muted, solo: boolean
  }
  class Param {
    value: number
    min: number
    max: number
  }
  class ResolvedVoice {
    fn: función compilada | null
    error: mensaje y posición | null
    period: number | null
    yMin, yMax: number
    cycleBeats: number | null
  }
  Project "1" *-- "0..16" Voice
  Voice "1" *-- "0..8" Param : params
  Voice <.. ResolvedVoice : se calcula al editar
```

- Se guarda solo el **texto** de la fórmula y sus ajustes; la música se reconstruye de forma determinista. `ResolvedVoice` nunca se guarda: es la caché de compilación, periodo y rango.
- Todo lo que se lee (almacenamiento local o JSON importado) pasa por `sanitizeProject`, que valida tipos, recorta valores fuera de rango y rellena lo que falte. Un archivo corrupto o malicioso no puede romper la app.
- El campo `version` permite migrar el formato en el futuro.

## Decisiones técnicas

| Pieza        | Elección                                          | Por qué (y diferencia con la investigación)                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Base         | Vite + React 19 + TypeScript estricto             | Arranque instantáneo, build estático sin servidor y tipos estrictos (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).                                                                                                                                                                                                                                                                                                                                                              |
| Expresiones  | **Parser propio** (Pratt) que compila a closures  | La investigación proponía math.js o un parser propio. Se eligió el propio porque: pesa unos pocos KB frente a varios cientos; los mensajes de error están en español con posición y sugerencias; la sintaxis es exactamente la que necesita la música (`mod` positivo, `==` tolerante a redondeo, booleanos como 1/0, multiplicación implícita, alias en español); y la superficie de ataque es mínima: solo existen los nodos y funciones de una lista blanca. Nunca se usa `eval` ni `new Function`. |
| Audio        | **Web Audio API directa** con planificador propio | La investigación proponía Tone.js o un scheduler propio. Con el propio no hay dependencias de audio, el mismo código de instrumentos sirve para el `AudioContext` en vivo y para el `OfflineAudioContext` del WAV, y la lógica de qué suena queda separada y testeable.                                                                                                                                                                                                                                |
| Instrumentos | Síntesis (osciladores, FM, ruido filtrado)        | Sin descargar samples: carga inmediata y funciona sin conexión. Los samples quedan para una fase siguiente.                                                                                                                                                                                                                                                                                                                                                                                            |
| MIDI y WAV   | Escritores propios (~100 líneas cada uno)         | Formatos simples; sin dependencias y con pruebas byte a byte.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Gráfica      | Canvas 2D en dos capas                            | La capa estática solo se redibuja al cambiar la voz o la página; el cursor se pinta aparte en cada fotograma sin re-renderizar React.                                                                                                                                                                                                                                                                                                                                                                  |
| Persistencia | `localStorage` con validación                     | Una composición ocupa pocos KB de JSON, así que IndexedDB no aporta nada todavía. El repositorio recibe el almacenamiento por parámetro, lo que permite probarlo en memoria.                                                                                                                                                                                                                                                                                                                           |
| Pruebas      | Vitest en entorno Node                            | Toda la lógica pura (expresiones, escalas, muestreo, ritmo, periodicidad, MIDI, WAV, validación) se prueba sin navegador.                                                                                                                                                                                                                                                                                                                                                                              |

## Estructura del código

```
musica-funciones/
├── .github/workflows/ci.yml   CI: install, lint, formato, test, build
├── docs/investigacion.md      Documento de investigación original
├── index.html
├── src/
│   ├── expr/                  Lenguaje de fórmulas (sin dependencias)
│   │   ├── lexer.ts           Texto → tokens
│   │   ├── parser.ts          Tokens → árbol (Pratt), límites de tamaño y anidamiento
│   │   ├── compile.ts         Árbol → función, parámetros libres, errores con sugerencias
│   │   ├── functions.ts       Lista blanca de funciones, constantes y variables
│   │   └── random.ts          Hash y ruido deterministas con semilla
│   ├── music/                 Teoría musical y secuenciador (lógica pura)
│   │   ├── scales.ts          Escalas, grado → MIDI, MIDI → frecuencia y nombre
│   │   ├── sequencer.ts       Muestreo, dominio, mapeo, ritmo, ligaduras, periodo, ciclo, render
│   │   └── resolveState.ts    Caché de voces resueltas y última versión válida
│   ├── audio/                 Web Audio
│   │   ├── instruments.ts     Instrumentos sintetizados y canales de mezcla
│   │   ├── engine.ts          Planificador en vivo con lookahead
│   │   └── render.ts          Render offline a WAV
│   ├── export/                midi.ts, wav.ts, projectMidi.ts
│   ├── model/                 Tipos, valores por defecto, validación, reducer y ejemplos
│   ├── storage/               Repositorio de composiciones y JSON
│   ├── ui/                    Componentes React
│   ├── App.tsx
│   └── main.tsx
└── *.test.ts                  Junto a cada capa
```

## Diseño y fundamentos

El diseño parte de una regla: **el contenido manda**. Lo importante es componer y escuchar, así que no hay decoración sin función (ni brillos, ni sombras de color, ni degradados, ni fondos animados). Cada decisión visual responde a un principio de UI/UX o de visualización de datos:

| Decisión                                                                                                                                                                  | Principio                           | Por qué                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transporte y voces arriba; archivo, exportación y ayuda al final                                                                                                          | Jerarquía visual                    | Lo que se usa todo el tiempo (reproducir, escribir fórmulas) está primero; lo ocasional, después.                                                          |
| Cada voz es un panel con borde propio; cabecera, fórmula y gráfica juntas                                                                                                 | Gestalt: región común y proximidad  | Los controles de una voz se leen como un grupo y no se confunden con los de la vecina.                                                                     |
| Objetivos táctiles de 44 px o más; botón Reproducir de 48 px y a todo el ancho en móvil                                                                                   | Ley de Fitts, WCAG 2.5.5            | La acción más frecuente es la más grande y fácil de alcanzar, también con el pulgar.                                                                       |
| Ajustes avanzados de cada voz y ayuda plegados (`details`)                                                                                                                | Ley de Hick, divulgación progresiva | Menos opciones a la vista al empezar; lo avanzado sigue a un clic.                                                                                         |
| Un solo sistema de botones: primario (relleno de acento), secundario (superficie) y peligro (texto rojo)                                                                  | Consistencia                        | El mismo aspecto siempre significa lo mismo.                                                                                                               |
| El acento azul solo marca la acción primaria y los estados activos (mute, solo); el rojo solo marca error o peligro                                                       | Color con significado               | El color comunica estado y no decora. Ninguna información depende solo del color: el error lleva texto y los interruptores, `aria-pressed`.                |
| Reproducir cambia a Detener con estilo secundario; errores de la fórmula en línea, justo debajo del campo; estados hover, active, focus y disabled en todos los controles | Affordance y feedback inmediato     | Siempre se ve qué hace un control, en qué estado está y qué falló, sin buscarlo en otra parte.                                                             |
| Rejilla de 8 px y escala tipográfica modular de razón 1.25                                                                                                                | Ritmo vertical y escala modular     | Espaciados y tamaños salen de una progresión, no de valores sueltos, y la página se lee ordenada.                                                          |
| Paleta Okabe-Ito para las voces                                                                                                                                           | Paleta categórica accesible         | Se diseñó para distinguirse con daltonismo. Las pruebas simulan deuteranopía (Machado y otros, 2009) y exigen una separación mínima entre todos los pares. |
| Gráficas: rejilla tenue, línea de tónica algo más marcada, trazo sólido de 2 px, sin efectos                                                                              | Baja tinta (Tufte)                  | La curva es el dato; la rejilla orienta sin competir con ella.                                                                                             |
| Ritmos dibujados como función escalonada y golpes como columnas                                                                                                           | Integridad de los datos             | Un ritmo solo se evalúa en cada paso: dibujar valores intermedios inventaría información.                                                                  |
| Cursor de 1 px neutro y un punto del color de la voz en el valor actual                                                                                                   | Feedback sin ruido                  | Muestra dónde está la reproducción y qué valor suena, sin animaciones de adorno.                                                                           |
| Contraste: texto 4.5:1 o más; colores de voz 3:1 o más sobre la gráfica y la superficie                                                                                   | WCAG 1.4.3 y 1.4.11                 | Verificado en `src/ui/theme.test.ts` con las mismas fórmulas de WCAG.                                                                                      |
| Foco visible con contorno de 2 px; `prefers-reduced-motion` anula transiciones; `prefers-contrast: more` refuerza bordes y texto secundario                               | Accesibilidad                       | Se puede usar con teclado y respeta las preferencias del sistema.                                                                                          |
| Estado vacío con explicación y dos acciones (ejemplo o en blanco)                                                                                                         | Estados vacíos útiles               | Una pantalla vacía enseña qué hacer en lugar de quedarse en blanco.                                                                                        |
| Tema oscuro único                                                                                                                                                         | Contexto de uso                     | Es lo habitual en software de audio y deja que los colores de las voces destaquen; la paleta está validada sobre estas superficies.                        |

### Tokens

Todos los valores están en `:root` de `src/styles.css`:

| Grupo                   | Tokens                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Superficies             | `--bg`, `--surface`, `--surface-2`, `--surface-3`, `--border`, `--border-strong` (elevación por luminosidad, sin sombras) |
| Texto                   | `--text`, `--text-muted`, `--text-on-accent`                                                                              |
| Significado             | `--accent`, `--accent-hover`, `--accent-active`, `--danger`, `--danger-bg`, `--focus-ring`                                |
| Gráficas                | `--graph-bg`, `--graph-grid`, `--graph-grid-strong`, `--graph-reference`, `--graph-cursor`                                |
| Espaciado (8 px)        | `--space-1` (4) a `--space-6` (48)                                                                                        |
| Tipografía (razón 1.25) | `--fs-sm`, `--fs-md`, `--fs-lg`, `--fs-xl`, `--lh-tight`, `--lh-body`, `--font-sans`, `--font-mono`                       |
| Forma e interacción     | `--radius-sm`, `--radius-md`, `--target` (44 px), `--target-lg` (48 px), `--t-fast`                                       |
| Voz                     | `--voice`: cada tarjeta lo fija con su color de `src/ui/theme.ts`                                                         |

El canvas de las gráficas lee los tokens de color con `getComputedStyle`, así que cambiar un token cambia también las gráficas.

## Calidad, seguridad y accesibilidad

- **Pruebas**: más de 80 casos cubren precedencia de operadores, errores y casos de seguridad del parser, escalas y grados, mapeo de rango, dominios y repeticiones, detección de periodo, ciclo total, ligaduras, acordes, las cinco reglas de ritmo, swing, render de notas, MIDI, WAV, validación de datos importados, almacenamiento y que todos los ejemplos compilen.
- **Seguridad de las fórmulas**: solo se aceptan números, nombres, operadores, paréntesis y comas; cualquier otro carácter (`.`, `;`, `[`, comillas, `=>`) es un error de sintaxis. Las llamadas solo pueden ir a la lista blanca. Hay límites de 500 caracteres, 60 niveles de anidamiento y 8 parámetros, y `fib` está acotada. Los proyectos importados se validan campo por campo.
- **Accesibilidad**: todos los controles tienen etiqueta, los errores se anuncian con `aria-live`, los botones de mute y solo exponen `aria-pressed`, cada gráfica tiene una descripción textual, el foco es visible, la barra espaciadora controla la reproducción y se respetan los temas claro y oscuro del sistema.
- **Responsive**: la interfaz se reorganiza en una columna en pantallas estrechas sin desplazamiento horizontal.

## Hoja de ruta

Hecho en esta versión (MVP de la investigación más parte de la fase 2): varias voces de melodía, acordes y ritmo; escalas y tónica; rango automático, manual y directo; ligaduras; dominios periódico y tramo con `t`, `x`, `i`, `n`; detección de periodo y ciclo total; 11 instrumentos sintetizados; gráfica con rejilla de escala, notas y cursor; edición en vivo; deslizadores automáticos de parámetros; cinco reglas de ritmo; guardar, abrir, importar y exportar JSON; exportar MIDI y WAV; ejemplos.

Siguientes pasos:

- **Expresividad**
  - Voces de modulación: una función que controla el volumen, la duración, el filtro, el paneo o la probabilidad de otra voz.
  - Cambios en vivo aplicados en el siguiente compás (además del siguiente paso) para transiciones limpias.
  - Arrastrar la curva en la gráfica para cambiar fase o amplitud.
  - "Congelar" una voz en un patrón de notas editable a mano.
  - Librería de funciones propias con nombre y etiquetas.
- **Sonido**
  - Instrumentos con samples (piano, cuerdas, kits de batería) con carga diferida.
  - Efectos por voz (reverb, delay, filtro) y presets de instrumento editables.
- **Matemática**
  - Funciones con estado y recurrencias (`y_n = g(y_{n−1})`, mapa logístico) con semilla y reinicio por vuelta.
  - Modo tasa de audio (bytebeat/floatbeat) en un AudioWorklet, compilando el árbol ya validado.
  - Escalas personalizadas y microtonales (EDO-n: `f = f0 · 2^(k/n)`).
- **Composición y uso**
  - Arreglo por secciones (A, B, C) y cadenas de patrones.
  - Web MIDI: salida a sintetizadores externos o a un DAW, y entrada para fijar la tónica.
  - Compartir por enlace (proyecto comprimido en la URL).
  - PWA instalable con teclado matemático para el móvil.
  - Editor con resaltado y autocompletado (CodeMirror).
  - Deshacer y rehacer.

## Investigación y referencias

El diseño completo (concepto, fundamentos, arquitectura, riesgos y plan por fases) está en [docs/investigacion.md](docs/investigacion.md), con sus referencias: ritmos euclidianos de Toussaint, Strudel, Sonic Pi, bytebeat, Desmos Audio Trace y el artículo "A tale of two clocks" sobre planificación de audio en la web.

## Licencia

[MIT](LICENSE).
