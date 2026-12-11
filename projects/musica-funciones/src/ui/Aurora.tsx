import { useEffect, useRef } from 'react';
import { smoothLevel } from './theme';

interface Props {
  /** Nivel de audio actual en [0, 1]; 0 si no suena nada. */
  getLevel: () => number;
}

const BLOBS = ['violet', 'cyan', 'magenta', 'green', 'blue'] as const;

/**
 * Fondo de aurora: manchas de color hechas con gradientes radiales (ya son difusas, no necesitan
 * `filter: blur`) que se desplazan despacio con animaciones CSS de `transform`.
 *
 * Con música, un bucle de animación escribe solo la variable CSS `--energy` en este elemento;
 * las manchas la usan en `opacity` y `scale`, propiedades que el navegador compone en la GPU sin
 * recalcular el layout. Con `prefers-reduced-motion` el fondo queda quieto y no reacciona.
 */
export function Aurora({ getLevel }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let level = 0;
    let written = -1;
    const loop = () => {
      level = reduce.matches ? 0 : smoothLevel(level, getLevel());
      // Solo se escribe cuando el cambio se nota, para no invalidar estilos en cada fotograma.
      if (Math.abs(level - written) > 0.01) {
        written = level;
        el.style.setProperty('--energy', level.toFixed(3));
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [getLevel]);

  return (
    <div className="aurora" ref={ref} aria-hidden="true">
      {BLOBS.map((name) => (
        <div key={name} className={`aurora-blob aurora-${name}`}>
          <div className="aurora-blob-inner" />
        </div>
      ))}
      <div className="aurora-veil" />
    </div>
  );
}
