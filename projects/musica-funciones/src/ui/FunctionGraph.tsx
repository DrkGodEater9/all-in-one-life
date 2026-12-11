import { useEffect, useRef, useState } from 'react';
import { degreeToMidi, midiToName } from '../music/scales';
import {
  evaluateStep,
  stepEvent,
  valueToDegree,
  type MusicContext,
  type ResolvedVoice,
} from '../music/sequencer';
import { graphWindowBeats } from './graphLayout';
import { withAlpha } from './theme';

interface Props {
  rv: ResolvedVoice;
  music: MusicContext;
  /** Color de la voz: trazo, notas, brillo y cursor. */
  color: string;
  /** Devuelve el pulso que suena ahora, o null si está detenido. Se consulta en cada fotograma. */
  getBeat: () => number | null;
}

const HEIGHT = 160;
const LEFT = 44; // margen para los nombres de las notas

function cssVar(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

/** Eje Y de la última capa estática dibujada; el cursor lo usa para ubicar el punto luminoso. */
interface YAxis {
  yLo: number;
  yHi: number;
}

const PAD = 10;
const yToPx = (y: number, axis: YAxis) =>
  HEIGHT - PAD - ((y - axis.yLo) / (axis.yHi - axis.yLo)) * (HEIGHT - 2 * PAD);

/**
 * Gráfica estilo osciloscopio: eje X = tiempo en pulsos, eje Y = notas de la escala. Dibuja la
 * curva con brillo neón del color de la voz, las notas cuantizadas encima (piano roll) y un cursor
 * luminoso con un punto que recorre la curva mientras suena. La capa estática solo se redibuja
 * cuando cambia la voz o la página; el cursor va en su propia capa.
 */
export function FunctionGraph({ rv, music, color, getBeat }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(600);
  const [page, setPage] = useState(0);
  const axisRef = useRef<YAxis>({ yLo: -1, yHi: 1 });
  const windowBeats = graphWindowBeats(rv, music.beatsPerBar);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, Math.floor(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Capa estática: rejilla, curva y notas.
  useEffect(() => {
    const canvas = baseRef.current;
    if (!canvas) return;
    const g = setupCanvas(canvas, width);
    if (!g) return;
    axisRef.current = drawStatic(
      g,
      canvas,
      rv,
      music,
      color,
      page * windowBeats,
      windowBeats,
      width,
    );
  }, [rv, music, color, page, windowBeats, width]);

  // Capa del cursor: un bucle de animación que solo pinta una línea.
  useEffect(() => {
    const canvas = cursorRef.current;
    if (!canvas) return;
    const g = setupCanvas(canvas, width);
    if (!g) return;
    let frame = 0;
    let lastPage = -1;
    const core = cssVar(canvas, '--cursor-core', '#ffffff');
    const trail = g.createLinearGradient(0, 0, 36, 0);
    trail.addColorStop(0, withAlpha(color, 0));
    trail.addColorStop(1, withAlpha(color, 0.28));
    const loop = () => {
      const beat = getBeat();
      g.clearRect(0, 0, width, HEIGHT);
      if (beat !== null) {
        const p = Math.floor(beat / windowBeats);
        if (p !== lastPage) {
          lastPage = p;
          setPage(p);
        }
        const x = LEFT + ((beat - p * windowBeats) / windowBeats) * (width - LEFT);
        // Estela suave detrás del cursor, línea con brillo y punto sobre la curva.
        g.save();
        g.translate(x - 36, 0);
        g.fillStyle = trail;
        g.fillRect(0, 0, 36, HEIGHT);
        g.restore();
        g.shadowColor = color;
        g.shadowBlur = 12;
        g.fillStyle = core;
        g.fillRect(x - 1, 0, 2, HEIGHT);
        const y = evaluateStep(rv, beat * rv.voice.stepsPerBeat);
        if (Number.isFinite(y)) {
          g.fillStyle = color;
          g.beginPath();
          g.arc(
            x,
            Math.min(HEIGHT - 4, Math.max(4, yToPx(y, axisRef.current))),
            4.5,
            0,
            Math.PI * 2,
          );
          g.fill();
          g.fillStyle = core;
          g.beginPath();
          g.arc(x, Math.min(HEIGHT - 4, Math.max(4, yToPx(y, axisRef.current))), 2, 0, Math.PI * 2);
          g.fill();
        }
        g.shadowBlur = 0;
      } else if (lastPage !== 0) {
        lastPage = 0;
        setPage(0);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [getBeat, rv, color, windowBeats, width]);

  const from = page * windowBeats;
  const label = rv.fn
    ? `Gráfica de ${rv.voice.expression} entre los pulsos ${from} y ${from + windowBeats}`
    : 'Gráfica vacía: la fórmula tiene un error';

  return (
    <div className="graph" ref={wrapRef}>
      <canvas ref={baseRef} role="img" aria-label={label} />
      <canvas ref={cursorRef} aria-hidden="true" className="graph-cursor" />
    </div>
  );
}

function setupCanvas(canvas: HTMLCanvasElement, width: number): CanvasRenderingContext2D | null {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(HEIGHT * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${HEIGHT}px`;
  const g = canvas.getContext('2d');
  g?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

function drawStatic(
  g: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  rv: ResolvedVoice,
  music: MusicContext,
  color: string,
  from: number,
  span: number,
  width: number,
): YAxis {
  const colors = {
    grid: cssVar(canvas, '--graph-grid', 'rgba(140, 160, 255, 0.08)'),
    gridStrong: cssVar(canvas, '--graph-grid-strong', 'rgba(140, 160, 255, 0.2)'),
    text: cssVar(canvas, '--text-muted', '#a9b0d0'),
  };
  g.clearRect(0, 0, width, HEIGHT);
  g.font = '10px system-ui, sans-serif';
  const { voice } = rv;
  const spb = voice.stepsPerBeat;
  const plotW = width - LEFT;
  const xOf = (beat: number) => LEFT + ((beat - from) / span) * plotW;

  // Valores de la ventana para decidir el eje Y.
  const firstStep = Math.round(from * spb);
  const stepCount = Math.round(span * spb);
  const samples: number[] = [];
  for (let k = 0; k <= 400; k++) samples.push(evaluateStep(rv, (from + (k / 400) * span) * spb));

  let yLo: number;
  let yHi: number;
  if (voice.role !== 'rhythm' && voice.rangeMode !== 'direct') {
    yLo = rv.yMin;
    yHi = rv.yMax;
  } else {
    const finite = samples.filter(Number.isFinite);
    yLo = finite.length ? Math.min(...finite) : -1;
    yHi = finite.length ? Math.max(...finite) : 1;
    if (voice.role === 'rhythm' && voice.rhythmRule === 'threshold') {
      yLo = Math.min(yLo, voice.threshold);
      yHi = Math.max(yHi, voice.threshold);
    }
    if (voice.rangeMode === 'direct' && voice.role !== 'rhythm') {
      yLo = Math.floor(yLo) - 0.5;
      yHi = Math.ceil(yHi) + 0.5;
    }
    if (yHi - yLo < 1e-9) {
      yLo -= 1;
      yHi += 1;
    }
  }
  const axis: YAxis = { yLo, yHi };
  const yOf = (y: number) => yToPx(y, axis);
  const root = music.rootMidi + 12 * voice.octave;

  // Líneas horizontales: una por grado de la escala (melodía) o el umbral (ritmo).
  g.lineWidth = 1;
  if (voice.role !== 'rhythm') {
    const degrees: { degree: number; y: number }[] = [];
    if (voice.rangeMode === 'direct') {
      for (let d = Math.ceil(yLo); d <= Math.floor(yHi); d++) degrees.push({ degree: d, y: d });
    } else {
      const dSpan = Math.max(1, voice.degreeMax - voice.degreeMin);
      for (let d = voice.degreeMin; d <= voice.degreeMax; d++) {
        degrees.push({ degree: d, y: yLo + ((d - voice.degreeMin) / dSpan) * (yHi - yLo) });
      }
    }
    const labelEvery = Math.ceil(degrees.length / 12);
    degrees.forEach(({ degree, y }, k) => {
      const py = yOf(y);
      const isRoot = degreeToMidi(degree, root, music.scaleSteps) % 12 === root % 12;
      g.strokeStyle = isRoot ? withAlpha(color, 0.3) : colors.grid;
      g.beginPath();
      g.moveTo(LEFT, py);
      g.lineTo(width, py);
      g.stroke();
      if (k % labelEvery === 0) {
        g.fillStyle = colors.text;
        g.fillText(midiToName(degreeToMidi(degree, root, music.scaleSteps)), 4, py + 3);
      }
    });
  } else if (voice.rhythmRule === 'threshold') {
    g.strokeStyle = withAlpha(color, 0.55);
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(LEFT, yOf(voice.threshold));
    g.lineTo(width, yOf(voice.threshold));
    g.stroke();
    g.setLineDash([]);
  }

  // Líneas verticales: pulsos, compases e inicio de cada vuelta del tramo.
  for (let b = Math.ceil(from); b <= from + span; b++) {
    const isBar = b % music.beatsPerBar === 0;
    g.strokeStyle = isBar ? colors.gridStrong : colors.grid;
    g.beginPath();
    g.moveTo(xOf(b), 0);
    g.lineTo(xOf(b), HEIGHT);
    g.stroke();
    if (isBar) {
      g.fillStyle = colors.text;
      g.fillText(String(b / music.beatsPerBar + 1), xOf(b) + 3, 10);
    }
  }
  if (voice.domain === 'segment') {
    g.strokeStyle = withAlpha(color, 0.55);
    g.setLineDash([2, 3]);
    for (
      let s = Math.ceil(from / voice.segmentEnd) * voice.segmentEnd;
      s < from + span;
      s += voice.segmentEnd
    ) {
      g.beginPath();
      g.moveTo(xOf(s), 0);
      g.lineTo(xOf(s), HEIGHT);
      g.stroke();
    }
    g.setLineDash([]);
  }

  if (!rv.fn) return axis;

  // Notas cuantizadas o golpes, calculados exactamente como suenan.
  const stepW = plotW / stepCount;
  for (let k = 0; k < stepCount; k++) {
    const n = firstStep + k;
    const ev = stepEvent(rv, music, n);
    if (!ev) continue;
    const x = xOf(n / spb);
    if (ev.kind === 'hit') {
      g.shadowColor = color;
      g.shadowBlur = 10;
      g.fillStyle = withAlpha(color, 0.35 + 0.65 * ev.velocity);
      g.fillRect(x + 1, HEIGHT - 14, Math.max(2, stepW - 2), 12);
      g.shadowBlur = 0;
      continue;
    }
    // La nota se dibuja en la línea de su grado, no en el valor exacto de la curva.
    const degree = valueToDegree(evaluateStep(rv, n), voice, rv.yMin, rv.yMax);
    const level =
      voice.rangeMode === 'direct'
        ? degree
        : yLo +
          ((degree - voice.degreeMin) / Math.max(1, voice.degreeMax - voice.degreeMin)) *
            (yHi - yLo);
    const w = Math.max(3, ev.steps * stepW - 2);
    g.fillStyle = withAlpha(color, 0.28);
    g.fillRect(x + 1, yOf(level) - 3, w, 6);
    g.strokeStyle = withAlpha(color, 0.8);
    g.lineWidth = 1;
    g.strokeRect(x + 1.5, yOf(level) - 2.5, w - 1, 5);
  }

  // Curva continua: dos pasadas, un halo ancho con brillo y un núcleo fino casi blanco (neón).
  g.beginPath();
  let drawing = false;
  samples.forEach((y, k) => {
    if (!Number.isFinite(y)) {
      drawing = false;
      return;
    }
    const px = LEFT + (k / 400) * plotW;
    const py = Math.min(HEIGHT + 20, Math.max(-20, yOf(y)));
    if (drawing) g.lineTo(px, py);
    else g.moveTo(px, py);
    drawing = true;
  });
  g.lineJoin = 'round';
  g.shadowColor = color;
  g.shadowBlur = 14;
  g.strokeStyle = color;
  g.lineWidth = 2.5;
  g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  g.lineWidth = 1;
  g.stroke();
  return axis;
}
