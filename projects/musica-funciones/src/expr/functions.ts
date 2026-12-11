import { hash01, valueNoise } from './random';

/** Módulo que siempre devuelve un resultado con el signo del divisor: mod(-1, 4) = 3. */
export const mod = (a: number, m: number): number => ((a % m) + m) % m;

const fract = (x: number) => x - Math.floor(x);

const MAX_FIB = 1476; // fib(1477) ya no cabe en un número de 64 bits

function fib(nRaw: number): number {
  const n = Math.floor(nRaw);
  if (n < 0) return NaN;
  if (n > MAX_FIB) return Infinity;
  let a = 0;
  let b = 1;
  for (let k = 0; k < n; k++) {
    const next = a + b;
    a = b;
    b = next;
  }
  return a;
}

/** Ritmo euclidiano E(k, pasos): 1 si el paso n lleva golpe, 0 si no. */
export function euclid(n: number, k: number, steps: number, rotation = 0): number {
  const s = Math.floor(steps);
  if (s <= 0) return 0;
  const m = mod(Math.floor(n) + Math.floor(rotation), s);
  return Math.floor((m * k) / s) !== Math.floor(((m - 1) * k) / s) ? 1 : 0;
}

export interface FunctionDef {
  /** Número mínimo y máximo de argumentos (Infinity = variádica). */
  arity: [number, number];
  fn: (...args: number[]) => number;
  /** Firma y descripción breve para la ayuda en pantalla. */
  signature: string;
  description: string;
}

const def = (
  arity: [number, number],
  signature: string,
  description: string,
  fn: (...args: number[]) => number,
): FunctionDef => ({ arity, fn, signature, description });

/**
 * Lista blanca de funciones disponibles en las fórmulas. Nada fuera de esta lista se puede invocar:
 * no hay acceso a objetos de JavaScript, al DOM ni a la red.
 */
export const FUNCTIONS: Readonly<Record<string, FunctionDef>> = {
  sin: def([1, 1], 'sin(x)', 'Seno (x en radianes)', (x) => Math.sin(x)),
  cos: def([1, 1], 'cos(x)', 'Coseno', (x) => Math.cos(x)),
  tan: def([1, 1], 'tan(x)', 'Tangente', (x) => Math.tan(x)),
  asin: def([1, 1], 'asin(x)', 'Arcoseno', (x) => Math.asin(x)),
  acos: def([1, 1], 'acos(x)', 'Arcocoseno', (x) => Math.acos(x)),
  atan: def([1, 1], 'atan(x)', 'Arcotangente', (x) => Math.atan(x)),
  atan2: def([2, 2], 'atan2(y, x)', 'Ángulo del punto (x, y)', (y, x) => Math.atan2(y, x)),
  sinh: def([1, 1], 'sinh(x)', 'Seno hiperbólico', (x) => Math.sinh(x)),
  cosh: def([1, 1], 'cosh(x)', 'Coseno hiperbólico', (x) => Math.cosh(x)),
  tanh: def([1, 1], 'tanh(x)', 'Tangente hiperbólica (satura en ±1)', (x) => Math.tanh(x)),
  exp: def([1, 1], 'exp(x)', 'e elevado a x', (x) => Math.exp(x)),
  log: def([1, 2], 'log(x[, base])', 'Logaritmo natural o en la base dada', (x, b) =>
    b === undefined ? Math.log(x) : Math.log(x) / Math.log(b),
  ),
  ln: def([1, 1], 'ln(x)', 'Logaritmo natural', (x) => Math.log(x)),
  log2: def([1, 1], 'log2(x)', 'Logaritmo en base 2', (x) => Math.log2(x)),
  log10: def([1, 1], 'log10(x)', 'Logaritmo en base 10', (x) => Math.log10(x)),
  sqrt: def([1, 1], 'sqrt(x)', 'Raíz cuadrada', (x) => Math.sqrt(x)),
  cbrt: def([1, 1], 'cbrt(x)', 'Raíz cúbica', (x) => Math.cbrt(x)),
  pow: def([2, 2], 'pow(a, b)', 'a elevado a b', (a, b) => Math.pow(a, b)),
  abs: def([1, 1], 'abs(x)', 'Valor absoluto', (x) => Math.abs(x)),
  sign: def([1, 1], 'sign(x)', 'Signo: -1, 0 o 1', (x) => Math.sign(x)),
  floor: def([1, 1], 'floor(x)', 'Redondeo hacia abajo', (x) => Math.floor(x)),
  ceil: def([1, 1], 'ceil(x)', 'Redondeo hacia arriba', (x) => Math.ceil(x)),
  round: def([1, 1], 'round(x)', 'Redondeo al entero más cercano', (x) => Math.round(x)),
  trunc: def([1, 1], 'trunc(x)', 'Parte entera', (x) => Math.trunc(x)),
  fract: def([1, 1], 'fract(x)', 'Parte fraccionaria, en [0, 1)', fract),
  min: def([1, Infinity], 'min(a, b, ...)', 'Mínimo', (...xs) => Math.min(...xs)),
  max: def([1, Infinity], 'max(a, b, ...)', 'Máximo', (...xs) => Math.max(...xs)),
  hypot: def([1, Infinity], 'hypot(a, b, ...)', 'Norma euclidiana', (...xs) => Math.hypot(...xs)),
  mod: def([2, 2], 'mod(a, m)', 'Resto siempre positivo (igual que a mod m)', mod),
  clamp: def([3, 3], 'clamp(x, a, b)', 'Limita x al intervalo [a, b]', (x, a, b) =>
    Math.min(Math.max(x, a), b),
  ),
  lerp: def(
    [3, 3],
    'lerp(a, b, u)',
    'Interpola de a a b según u en [0, 1]',
    (a, b, u) => a + (b - a) * u,
  ),
  step: def([1, 2], 'step(x[, borde])', '1 si x >= borde (0 por defecto), si no 0', (x, e = 0) =>
    x >= e ? 1 : 0,
  ),
  saw: def([1, 1], 'saw(x)', 'Diente de sierra de periodo 1, en [0, 1)', fract),
  tri: def(
    [1, 1],
    'tri(x)',
    'Triangular de periodo 1, en [0, 1]',
    (x) => 1 - Math.abs(2 * fract(x) - 1),
  ),
  square: def([1, 2], 'square(x[, ciclo])', 'Cuadrada de periodo 1: 1 o -1', (x, duty = 0.5) =>
    fract(x) < duty ? 1 : -1,
  ),
  euclid: def(
    [3, 4],
    'euclid(n, k, pasos[, rotación])',
    'Ritmo euclidiano: 1 si el paso n lleva golpe',
    euclid,
  ),
  rand: def([1, 2], 'rand(n[, semilla])', 'Aleatorio determinista en [0, 1)', (n, s = 0) =>
    hash01(n, s),
  ),
  noise: def([1, 2], 'noise(x[, semilla])', 'Ruido suave en [-1, 1]', (x, s = 0) =>
    valueNoise(x, s),
  ),
  fib: def([1, 1], 'fib(n)', 'n-ésimo número de Fibonacci', fib),
};

/** Alias en español y nombres alternativos. */
export const FUNCTION_ALIASES: Readonly<Record<string, string>> = {
  sen: 'sin',
  raiz: 'sqrt',
  piso: 'floor',
  techo: 'ceil',
  redondear: 'round',
};

export const CONSTANTS: Readonly<Record<string, number>> = {
  pi: Math.PI,
  tau: 2 * Math.PI,
  e: Math.E,
  phi: (1 + Math.sqrt(5)) / 2,
};

/** Variables que la app rellena en cada paso. */
export const VARIABLES = ['t', 'x', 'i', 'n'] as const;
export type VariableName = (typeof VARIABLES)[number];

export const VARIABLE_HELP: Readonly<Record<VariableName, string>> = {
  t: 'Tiempo global en pulsos (negras): 0, 0.25, 0.5... con semicorcheas',
  x: 'Tiempo local: dentro del tramo [0, X) o dentro del periodo',
  i: 'Número de repetición del tramo (0, 1, 2...)',
  n: 'Índice entero del paso (0, 1, 2...)',
};
