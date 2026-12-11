# Música con dibujos

Un lienzo para pintar, como en un programa de dibujo, que **suena**. Una línea vertical (el cabezal) recorre la imagen de izquierda a derecha, como un escáner, y convierte en sonido, en tiempo real, lo que encuentra en cada columna:

- **Altura** en el lienzo: el tono (arriba agudo, abajo grave).
- **Brillo y opacidad** del color: el volumen.
- **Color** (tono del color): el timbre (puro, suave, brillante o ruido).
- **Grosor y densidad**: una línea fina suena como una nota; una mancha alta suena como ruido.

Los recortes del dibujo se guardan en una **librería** de sonidos, ritmos y patrones que se pueden escuchar y estampar como sellos. Hay control de tempo, compases, loop, afinación a una escala musical y exportación a WAV, PNG y JSON. Todo funciona en el navegador: no hay servidor.

La idea viene del sintetizador ANS (1958), del UPIC de Xenakis y de programas como MetaSynth o Virtual ANS. El documento de investigación con el que se diseñó está en [docs/investigacion.md](docs/investigacion.md).

## Contenido

- [Funcionalidades](#funcionalidades)
- [Cómo se usa](#cómo-se-usa)
- [Cómo funciona por dentro](#cómo-funciona-por-dentro)
- [Arquitectura](#arquitectura)
- [Modelo de datos](#modelo-de-datos)
- [Diseño](#diseño)
- [Decisiones técnicas](#decisiones-técnicas)
- [Instalar, correr y probar](#instalar-correr-y-probar)
- [Crear su propio repositorio](#crear-su-propio-repositorio)
- [Hoja de ruta](#hoja-de-ruta)
- [Licencia](#licencia)

## Funcionalidades

| Área              | Qué incluye                                                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dibujo            | Lápiz, pincel de bordes suaves, aerosol, línea, rectángulo, elipse (contorno o relleno), bote de pintura, borrador, cuentagotas, selección y sello.            |
| Color             | Paleta de 16 colores, selector libre, grosor de 1 a 80 px, opacidad (que es el volumen), presión del lápiz óptico.                                             |
| Sonido            | Escáner en tiempo real con un banco de osciladores en un AudioWorklet; se escucha mientras se dibuja, sin esperar a soltar el trazo.                           |
| Reproducción      | Reproducir, pausar, detener, loop activable, tempo (BPM), compases y pulsos por compás, volumen, saltar a un compás.                                           |
| Afinación         | Modo continuo (microtonos, glissandos) o afinado a una escala: pentatónica mayor y menor, mayor, menor, dórica, blues y cromática; tónica y número de octavas. |
| Librería          | Guardar una selección como sonido, ritmo o patrón; escucharla, renombrarla, borrarla y estamparla en cualquier proyecto. Incluye tres elementos de ejemplo.    |
| Proyectos         | Varios proyectos con autoguardado en IndexedDB, deshacer y rehacer (Ctrl+Z, Ctrl+Shift+Z), limpiar lienzo.                                                     |
| Exportar/importar | WAV (audio, 44,1 kHz, 16 bits, estéreo), PNG (la imagen) y JSON (proyecto más librería, autocontenido).                                                        |
| Accesibilidad     | Todo se maneja con teclado (incluido dibujar), etiquetas en todos los controles, anuncios para lectores de pantalla, diseño adaptable a móvil.                 |

## Cómo se usa

1. Pulsa **Reproducir** (o la barra espaciadora). El proyecto de ejemplo ya suena.
2. Elige una herramienta y un color, y pinta. Lo que pintes delante del cabezal se oye en esa misma pasada.
3. Con **Selección** marca un rectángulo y guárdalo en la librería. Con **Usar** lo conviertes en sello y lo estampas con un clic.
4. Exporta el resultado a WAV cuando te guste.

Qué suena cada color:

| Colores                       | Timbre    | Por qué                                                       |
| ----------------------------- | --------- | ------------------------------------------------------------- |
| Azules, cian, grises y blanco | Puro      | Onda senoidal: un solo armónico, tono limpio.                 |
| Verdes                        | Suave     | Onda triangular: armónicos impares que caen rápido (1/n²).    |
| Rojos, rosados y violetas     | Brillante | Diente de sierra: todos los armónicos (1/n), sonido áspero.   |
| Naranjas y amarillos          | Ruido     | Banda de ruido centrada en la altura: ideal para percusiones. |

El negro y lo transparente son silencio. Más brillante y más opaco suena más fuerte.

Atajos de teclado:

| Tecla                           | Acción                                                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Espacio                         | Reproducir o pausar                                                                                             |
| Inicio                          | Detener y volver al principio                                                                                   |
| Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y  | Deshacer / rehacer                                                                                              |
| P, B, A, L, R, O, F, E, I, S, T | Lápiz, pincel, aerosol, línea, rectángulo, elipse, relleno, borrador, cuentagotas, selección, sello             |
| Flechas (en el lienzo)          | Mover el cursor de teclado (con Mayúsculas, más rápido)                                                         |
| Enter (en el lienzo)            | Pintar un punto, rellenar, tomar color o estampar; en línea, formas y selección marca el primer y segundo punto |
| Escape (en el lienzo)           | Cancelar la acción o quitar la selección                                                                        |

## Cómo funciona por dentro

### Sonido digital en dos líneas

Un sonido digital es una lista de números (muestras) entre -1 y 1, típicamente 44 100 o 48 000 por segundo. Por el **teorema de Fourier**, cualquier sonido periódico es una suma de senoides:

```
s(t) = Σ_k  A_k(t) · sin(2π · f_k · t + φ_k)
```

Esa ecuación **es** el escáner: cada fila del lienzo es un término `k` con una frecuencia fija `f_k`, y su amplitud `A_k(t)` es el brillo del píxel que el cabezal está leyendo en el instante `t`. El lienzo es un espectrograma que se pinta a mano y se reproduce (síntesis aditiva).

### Del píxel al sonido

**Tiempo (eje X).** La imagen completa dura un loop. Si el loop dura `T` segundos, el cabezal está en la columna:

```
T = (60 / BPM) · pulsosPorCompás · compases
x(t) = floor((t mod T) / T · columnas)
```

Con 4 compases de 4/4 a 100 BPM, `T = 9,6 s`; con 600 columnas, cada columna dura 16 ms.

**Altura (eje Y) a frecuencia.** Las filas se reparten en escala **logarítmica**, para que cada octava ocupe la misma altura, igual que la percibe el oído (subir una octava es duplicar la frecuencia). Con `p` la altura normalizada (0 abajo, 1 arriba), la tónica `m0` en MIDI y `O` octavas:

```
midi(p) = m0 + 12 · O · p
f(midi) = 440 · 2^((midi - 69) / 12)
```

En **modo afinado**, cada fila se asigna a la nota de la escala más cercana y todas las filas de una misma nota forman una sola banda (un solo oscilador). Dentro de la banda gana la fila más intensa: sumar varias senoides de igual frecuencia con fases distintas produciría cancelaciones. Con la pentatónica casi cualquier garabato suena bien, por eso es el valor por defecto.

**Brillo y opacidad a volumen.** El volumen se percibe en decibeles, no linealmente. La intensidad visual `v = max(R, G, B) / 255 · alfa / 255` se convierte con un rango de 48 dB:

```
A = 10^((v - 1) · 48 / 20)      (v < 1/64 se considera silencio)
```

**Color a timbre.** Se calcula el tono del color (hue) en el círculo cromático y se elige una tabla de onda (ver la tabla de colores de arriba). Los colores poco saturados suenan puros.

**Grosor y densidad a ruido.** Una línea fina enciende pocas filas: suena un tono. Una mancha alta enciende muchas filas contiguas a la vez: una banda ancha de frecuencias, que es exactamente lo que es el ruido. Para que muchas filas activas no saturen, la ganancia total se normaliza con `0,5 / sqrt(activas)` y al final hay un limitador suave (`tanh`).

**Sin clics ni aliasing.**

- Cada oscilador conserva su **fase** entre columnas y su amplitud sigue al objetivo con una **rampa** de unos 6 ms: si la amplitud saltara de golpe se oiría un clic.
- Las ondas ricas (triangular y sierra) se construyen por síntesis aditiva en tablas con 1, 2, 4, 8, 16 o 32 armónicos, y cada banda usa la tabla más rica cuyos armónicos quedan bajo la **frecuencia de Nyquist** (la mitad de la frecuencia de muestreo). Armónicos por encima de Nyquist se oirían como tonos falsos (aliasing).
- El ruido de banda es una senoide modulada en amplitud por ruido blanco filtrado (generador xorshift, determinista y sin reservar memoria).

**Estéreo.** Los graves quedan al centro y los agudos se abren alternando izquierda y derecha, con paneo de potencia constante. Suena amplio sin que el usuario haga nada.

### El reloj de audio manda

El cabezal que se ve no se calcula con temporizadores de JavaScript (se congelan si la pestaña está ocupada). El hilo de audio informa su posición cada ~21 ms junto con el instante del reloj de audio; la interfaz extrapola desde ese reporte con `AudioContext.currentTime` y resta la latencia de salida, para que lo que se ve coincida con lo que se oye.

## Arquitectura

El código está separado por capas. La lógica de mapeo y el motor de audio son código puro (sin navegador), por eso se prueban con Vitest.

```mermaid
flowchart LR
  subgraph UI["Hilo principal (React)"]
    T[Herramientas<br/>ToolPanel] --> P[Lienzo<br/>PaintCanvas<br/>Canvas 2D]
    P -- "ImageData" --> R[Mapeo<br/>imageToRaster<br/>foldToBands]
    B[Afinación<br/>buildBands] --> R
    S[Estudio<br/>useStudio] <--> DB[(IndexedDB<br/>proyectos y librería)]
    P <--> S
    H[Cabezal visual<br/>requestAnimationFrame]
  end
  subgraph AUDIO["Hilo de audio"]
    W[AudioWorklet<br/>ScannerProcessor]
    C[ScannerCore<br/>banco de osciladores]
    W --> C
  end
  R -- "amplitudes y timbres<br/>(transferidos sin copia)" --> W
  C --> OUT[(Altavoces)]
  W -- "posición + reloj" --> H
  R --> X[Exportar WAV<br/>renderImage + encodeWav]
  X -.->|mismo código| C
```

| Carpeta            | Capa           | Contenido                                                                                          |
| ------------------ | -------------- | -------------------------------------------------------------------------------------------------- |
| `src/canvas/`      | Lienzo         | `PaintCanvas` (herramientas, capas, historial), dibujo de rejilla y cabezal, utilidades de imagen. |
| `src/mapping/`     | Mapeo          | Escalas y notas, bandas de frecuencia, píxel a amplitud y timbre, cálculo de tiempos.              |
| `src/audio/`       | Motor de audio | `ScannerCore` (DSP puro), AudioWorklet, protocolo de mensajes, puente `AudioEngine`, render y WAV. |
| `src/editor/`      | Edición        | Relleno por inundación, composición de sellos, historial de deshacer.                              |
| `src/persistence/` | Persistencia   | Repositorio IndexedDB, validación de datos externos, preferencias.                                 |
| `src/domain/`      | Dominio        | Tipos, valores por defecto, paleta.                                                                |
| `src/ui/`          | Interfaz       | `App`, paneles, hooks `useStudio` y `useAudio`.                                                    |

### Flujo del escáner y del audio

```mermaid
sequenceDiagram
  actor U as Usuario
  participant C as PaintCanvas
  participant A as useAudio
  participant E as AudioEngine
  participant W as AudioWorklet (ScannerCore)

  U->>C: pulsa Reproducir
  C->>E: start(): crea AudioContext y carga el worklet
  E->>W: configure(columnas, frecuencias) y image(amplitudes)
  E->>W: play
  loop cada bloque de 128 muestras (~2,7 ms)
    W->>W: columna = posición / duración · columnas
    W->>W: suma osciladores activos con rampas y normaliza
  end
  W-->>E: position(pos, frame) cada 8 bloques
  E-->>C: playhead() extrapolado con currentTime - latencia
  U->>C: pinta un trazo
  C->>A: onChange(ImageData) cada 40 ms mientras dibuja
  A->>A: imageToRaster (celdas de 2x2 px) y foldToBands
  A->>E: setImage
  E->>W: image (ArrayBuffer transferido)
  Note over W: el cambio se oye en cuanto el cabezal llega ahí
```

## Modelo de datos

La **imagen** es la fuente de verdad (PNG con transparencia, 1200 x 480 px). La configuración musical se guarda aparte, así el mismo dibujo puede escucharse con otro tempo o escala.

```mermaid
erDiagram
  PROJECT {
    string id PK
    string name
    blob image "PNG 1200x480 o null"
    number createdAt
    number updatedAt
  }
  SETTINGS {
    number bpm
    number beatsPerBar
    number bars
    boolean loop
    boolean tuned
    string scale
    number rootMidi "tónica y nota más grave"
    number octaves
  }
  LIBRARY_ITEM {
    string id PK
    string name
    string kind "sound | rhythm | pattern"
    number width
    number height
    number originY "altura donde se recortó"
    number lengthBeats
    blob image "PNG del recorte"
    number createdAt
  }
  PROJECT ||--|| SETTINGS : "se escucha con"
  PROJECT }o..o{ LIBRARY_ITEM : "estampa copias de"
```

Representaciones intermedias para el audio:

| Estructura  | Forma                                                  | Para qué                                                           |
| ----------- | ------------------------------------------------------ | ------------------------------------------------------------------ |
| `Raster`    | 600 columnas x 240 filas, `Float32Array` columna-mayor | Amplitud y timbre por celda de 2x2 px (gana el píxel más intenso). |
| `Bands`     | frecuencias por banda y fila a banda                   | Modo continuo (una banda por fila) o afinado (una por nota).       |
| `BandImage` | columnas x bandas                                      | Lo que lee el oscilador; se envía al worklet como ArrayBuffer.     |

El archivo JSON exportado tiene `format: "musica-dibujos"`, la versión, el proyecto y la librería, con las imágenes en data URL PNG. Todo lo que llega de IndexedDB o de un archivo pasa por `persistence/validate.ts`: lo inválido se descarta o se corrige a valores por defecto.

## Diseño

La interfaz usa **claymorphism**: cada panel y cada botón parece una pieza de plastilina inflada. El efecto sale de tres ingredientes que se combinan en cada superficie:

1. **Bordes muy redondeados** (16 a 28 px).
2. **Doble sombra exterior**: una sombra suave desplazada hacia abajo a la derecha y una luz hacia arriba a la izquierda, que despegan la pieza del fondo.
3. **Doble sombra interior** (`box-shadow: inset`): luz arriba y sombra abajo dentro de la pieza, que le dan volumen.

Los botones se **levantan** un poco al pasar el mouse y se **aplastan** al presionarlos (sombra interior y `scale(0.97)`). Los campos de texto, los selectores, las pistas de los sliders y las casillas están **hundidos** en la superficie; las perillas de los sliders y las gotas de la paleta sobresalen.

### Tokens

Todo el estilo sale de variables CSS en `src/styles.css`; los componentes no repiten valores sueltos.

| Grupo      | Tokens                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color      | `--bg`, `--surface`, `--surface-raised`, `--surface-sunken`, `--text`, `--muted`, `--accent`, `--mint`, `--danger` y sus colores de texto `--on-*`, `--focus` |
| Luz        | `--light`, `--shade`, `--inner-light`, `--inner-shade`                                                                                                        |
| Sombras    | `--clay-shadow`, `--clay-shadow-sm`, `--clay-shadow-hover`, `--clay-pressed`, `--clay-inset`                                                                  |
| Forma      | `--radius-xl` (28), `--radius-lg` (22), `--radius-md` (16), `--radius-pill`                                                                                   |
| Espacio    | `--space-1` a `--space-5` (4, 8, 12, 16, 24 px)                                                                                                               |
| Tipografía | `--font` (Nunito, redondeada, servida localmente con `@fontsource-variable/nunito`), `--text-sm`, `--text-md`                                                 |
| Movimiento | `--speed`, `--ease-bounce` (un pequeño rebote, como algo blando)                                                                                              |

Componentes reutilizables: `.clay` (superficie inflada), `.btn` con variantes `.btn-primary`, `.btn-go`, `.btn-danger` y `.btn-small`, `.field` y `.field-inline`, y estilos comunes para entradas, sliders, casillas y gotas de color. El estado activo de un botón se expresa con `aria-pressed`, así el estilo y la accesibilidad salen del mismo atributo.

### Temas

- **Claro pastel**: lavanda con brillos rosa y celeste en el fondo.
- **Oscuro clay**: violeta profundo; las luces se vuelven tenues y las sombras más densas para que el volumen se siga leyendo.

Por defecto sigue `prefers-color-scheme`. El selector Auto, Claro u Oscuro de la cabecera fija `data-theme` en `<html>` y se recuerda en `localStorage`; un script mínimo en `index.html` lo aplica antes de pintar para evitar un parpadeo.

### Decisiones

- **El lienzo no se vuelve pastel.** Conserva su fondo casi negro porque en este instrumento el negro es silencio y lo que se ve tiene que coincidir con lo que suena. La plastilina queda como un marco alrededor, y el cabezal blanco se distingue en ambos temas.
- **Contraste AA verificado.** El claymorphism tiende a quedarse sin contraste (texto gris sobre fondo pastel). Cada par de texto y fondo se midió con la fórmula de WCAG: el texto principal supera 10:1, el texto secundario 5,9:1 y el texto sobre los botones de color 6,7:1 o más, en ambos temas.
- **Foco visible.** Contorno de 3 px en naranja oscuro (tema claro) o amarillo (tema oscuro), separado del elemento para que no se confunda con las sombras.
- **Movimiento reducido.** Con `prefers-reduced-motion: reduce` se quitan transiciones, rebotes y desplazamientos al pasar el mouse.
- **Objetivos táctiles de 44 px** en botones y campos, y en móvil los paneles pasan a una columna con radios algo menores.
- **Distribución.** La librería va debajo del lienzo y las herramientas en una columna lateral; en pantallas angostas todo se apila.

## Decisiones técnicas

| Decisión                                  | Motivo                                                                                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vite + React + TypeScript estricto        | Arranque rápido, sin servidor, tipos estrictos (`strict`, `exactOptionalPropertyTypes`, sin `any`).                                                                                              |
| Lienzo de píxeles (no trazos vectoriales) | Es lo que pide una experiencia tipo programa de dibujo (relleno, aerosol, cuentagotas, colores libres) y es lo que lee un escáner espectral. Coincide con el modo espectral de la investigación. |
| AudioWorklet propio, sin Tone.js          | El escáner espectral es un banco de osciladores; Tone.js aporta instrumentos y secuenciador de notas, que corresponden al modo notas (fase 2). Así el paquete queda en ~86 kB comprimido.        |
| `ScannerCore` como clase pura             | El mismo código corre en el worklet, en la exportación WAV y en las pruebas.                                                                                                                     |
| Exportar WAV sin `OfflineAudioContext`    | Se ejecuta `ScannerCore` directamente: es determinista, no depende de que el navegador cargue el worklet en un contexto offline y suena idéntico a lo que se oye.                                |
| IndexedDB sin librerías                   | Guarda Blobs (PNG) de forma nativa; el envoltorio son ~80 líneas con validación al leer.                                                                                                         |
| Historial por instantáneas de imagen      | Simple y robusto con cualquier herramienta (incluido el relleno). Se limita a 30 pasos porque cada uno ocupa ~2,3 MB.                                                                            |

## Instalar, correr y probar

Requisitos: Node.js 20.19 o superior (la versión recomendada está en `.nvmrc`) y npm.

```bash
npm install
```

```bash
npm run dev
```

Abre la dirección que muestra la terminal (por defecto `http://localhost:5173`). El audio arranca con el primer clic en Reproducir, porque los navegadores exigen un gesto del usuario.

| Script                 | Qué hace                                                        |
| ---------------------- | --------------------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo con recarga en caliente.                 |
| `npm run build`        | Verifica tipos (`tsc -b`) y genera la versión final en `dist/`. |
| `npm run preview`      | Sirve `dist/` para probar la versión final.                     |
| `npm run lint`         | ESLint con reglas estrictas de TypeScript y React.              |
| `npm test`             | Pruebas unitarias con Vitest.                                   |
| `npm run test:watch`   | Pruebas en modo observación.                                    |
| `npm run format`       | Formatea el código con Prettier.                                |
| `npm run format:check` | Comprueba el formato sin modificar archivos.                    |

Las pruebas cubren la lógica sin navegador: conversiones MIDI y escalas, bandas de frecuencia, mapeo de color a timbre y de brillo a amplitud, reducción de la imagen a raster, tiempos y estimación del cabezal, el motor de osciladores (frecuencia correcta, silencio, límites de salida, fundido al pausar, fin sin loop), el codificador WAV, el bote de pintura, el historial y la validación de archivos.

El flujo de integración continua está en `.github/workflows/ci.yml` (instalar, lint, formato, pruebas y build). Funciona cuando esta carpeta es la raíz de su propio repositorio.

## Crear su propio repositorio

Esta carpeta es autocontenida: no depende de nada fuera de ella. Para convertirla en un repositorio independiente:

1. Copia la carpeta a otra ubicación (sin `node_modules` ni `dist`):

```bash
cp -r musica-dibujos ~/proyectos/musica-dibujos
```

2. Entra en la carpeta e inicia el repositorio:

```bash
cd ~/proyectos/musica-dibujos
```

```bash
git init -b main
```

3. Instala dependencias y comprueba que todo pasa:

```bash
npm install && npm run lint && npm test && npm run build
```

4. Haz el primer commit:

```bash
git add . && git commit -m "Primer commit: música con dibujos"
```

5. Crea el repositorio remoto (vacío) en GitHub y súbelo. Con la CLI de GitHub:

```bash
gh repo create musica-dibujos --private --source . --push
```

O, si lo creaste desde la web, enlázalo y sube:

```bash
git remote add origin https://github.com/TU_USUARIO/musica-dibujos.git
```

```bash
git push -u origin main
```

Desde ese momento GitHub Actions ejecuta el CI en cada push y pull request.

## Hoja de ruta

Lo construido corresponde a la fase 0 y al MVP (fase 1) de la investigación, más la librería de patrones y sellos de la fase 2.

**Hecho**

- Lienzo de dibujo con 11 herramientas, paleta, grosor, opacidad y presión.
- Escáner espectral en tiempo real con AudioWorklet, escala logarítmica y modo afinado.
- Tempo, compases, loop, volumen, saltar a compás.
- Proyectos con autoguardado, deshacer y rehacer.
- Librería de sonidos, ritmos y patrones con escucha previa y sellos.
- Exportar WAV, PNG y JSON; importar JSON.

**Fase 2: modo notas y librería avanzada**

- Capas: cada capa con su propio motor (espectral o notas), volumen, silencio, solo y paneo.
- Modo notas con Tone.js: los trazos se convierten en notas MIDI tocadas por instrumentos (piano por muestras, sintes, batería).
- Paleta configurable color a instrumento.
- Editor de ritmos por rejilla de pasos.
- Exportar MIDI con `@tonejs/midi`.
- Mover y escalar la selección; copiar y pegar dentro del lienzo.
- Cuantización temporal opcional de las formas a la rejilla.

**Fase 3: versión completa**

- Varios cabezales, ping-pong y reversa (polirritmia visual).
- Importar imágenes y audio (espectrograma por STFT pintado en el lienzo).
- Efectos por capa (reverb, delay, filtro) y automatización.
- Grabación en vivo con `MediaRecorder`; PWA instalable y sin conexión.
- Optimización con WebAssembly o síntesis por FFT inversa si el perfilado lo pide; SharedArrayBuffer entre la interfaz y el worklet.
- Historial por regiones modificadas (menos memoria que las instantáneas completas).
- Compartir proyectos por enlace.

**Limitaciones conocidas**

- La resolución de audio es de 240 filas; en modo continuo eso son unas 4 filas por semitono con 5 octavas.
- En iOS el modo silencio del teléfono puede silenciar el audio web.
- La exportación WAV se calcula en el hilo principal; con loops muy largos la interfaz puede pausarse un momento.

## Licencia

[MIT](LICENSE)
