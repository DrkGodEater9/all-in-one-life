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

interface Props {
  rv: ResolvedVoice;
  music: MusicContext;
  /** Devuelve el pulso que suena ahora, o null si está detenido. Se consulta en cada fotograma. */
  getBeat: () => number | null;
}

const HEIGHT = 160;
const LEFT = 44; // margen para los nombres de las notas

function cssVar(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

/**
 * Gráfica de la función sobre una rejilla musical: eje X = tiempo en pulsos, eje Y = notas de la
 * escala. Dibuja la curva continua, las notas cuantizadas encima (piano roll) y un cursor que
 * avanza mientras suena. La capa estática solo se redibuja cuando cambia la voz o la página.
 */
export function FunctionGraph({ rv, music, getBeat }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(600);
  const [page, setPage] = useState(0);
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
    drawStatic(g, canvas, rv, music, page * windowBeats, windowBeats, width);
  }, [rv, music, page, windowBeats, width]);

  // Capa del cursor: un bucle de animación que solo pinta una línea.
  useEffect(() => {
    const canvas = cursorRef.current;
    if (!canvas) return;
    const g = setupCanvas(canvas, width);
    if (!g) return;
    let frame = 0;
    let lastPage = -1;
    const accent = cssVar(canvas, '--cursor', '#ff4d6d');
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
        g.fillStyle = accent;
        g.fillRect(x - 1, 0, 2, HEIGHT);
      } else if (lastPage !== 0) {
        lastPage = 0;
        setPage(0);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [getBeat, windowBeats, width]);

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
  from: number,
  span: number,
  width: number,
) {
  const colors = {
    grid: cssVar(canvas, '--grid', '#2a2f3a'),
    gridStrong: cssVar(canvas, '--grid-strong', '#3b4252'),
    text: cssVar(canvas, '--muted', '#8a93a6'),
    curve: cssVar(canvas, '--curve', '#7c5cff'),
    note: cssVar(canvas, '--note', '#2ec4b6'),
    hit: cssVar(canvas, '--hit', '#ffb703'),
  };
  g.clearRect(0, 0, width, HEIGHT);
  g.font = '10px system-ui, sans-serif';
  const { voice } = rv;
  const spb = voice.stepsPerBeat;
  const plotW = width - LEFT;
  const xOf = (beat: number) => LEFT + ((beat - from) / span) * plotW;
  const pad = 10;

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
  const yOf = (y: number) => HEIGHT - pad - ((y - yLo) / (yHi - yLo)) * (HEIGHT - 2 * pad);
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
      g.strokeStyle = isRoot ? colors.gridStrong : colors.grid;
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
    g.strokeStyle = colors.hit;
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
    g.strokeStyle = colors.hit;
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

  if (!rv.fn) return;

  // Notas cuantizadas o golpes, calculados exactamente como suenan.
  const stepW = plotW / stepCount;
  for (let k = 0; k < stepCount; k++) {
    const n = firstStep + k;
    const ev = stepEvent(rv, music, n);
    if (!ev) continue;
    const x = xOf(n / spb);
    if (ev.kind === 'hit') {
      g.fillStyle = colors.hit;
      g.globalAlpha = 0.35 + 0.65 * ev.velocity;
      g.fillRect(x + 1, HEIGHT - 14, Math.max(2, stepW - 2), 12);
      g.globalAlpha = 1;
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
    g.fillStyle = colors.note;
    g.globalAlpha = 0.85;
    g.fillRect(x + 1, yOf(level) - 3, Math.max(3, ev.steps * stepW - 2), 6);
    g.globalAlpha = 1;
  }

  // Curva continua de la función.
  g.strokeStyle = colors.curve;
  g.lineWidth = 2;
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
  g.stroke();
}
