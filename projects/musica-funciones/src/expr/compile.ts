import { ExpressionError } from './errors';
import { CONSTANTS, FUNCTIONS, FUNCTION_ALIASES, VARIABLES, mod } from './functions';
import { parse, type Node } from './parser';

/** Valores de las variables y parámetros en un instante. Los que falten valen 0. */
export type Scope = Readonly<Record<string, number>>;
export type CompiledFn = (scope: Scope) => number;

export interface CompileSuccess {
  ok: true;
  fn: CompiledFn;
  /** Símbolos libres que no son variables ni constantes: se convierten en deslizadores. */
  params: string[];
}

export interface CompileFailure {
  ok: false;
  message: string;
  position: number;
}

export type CompileResult = CompileSuccess | CompileFailure;

export const MAX_PARAMS = 8;
const RESERVED = new Set<string>([...VARIABLES, ...Object.keys(CONSTANTS)]);

const bool = (v: boolean) => (v ? 1 : 0);
const truthy = (v: number) => v !== 0 && !Number.isNaN(v);

/** Distancia de edición, para sugerir el nombre correcto de una función mal escrita. */
function levenshtein(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, k) => k);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0] as number;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j] as number;
      row[j] = Math.min(
        (row[j] as number) + 1,
        (row[j - 1] as number) + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = tmp;
    }
  }
  return row[b.length] as number;
}

function suggestFunction(name: string): string | null {
  let best: string | null = null;
  let bestDist = 3;
  for (const candidate of Object.keys(FUNCTIONS)) {
    const d = levenshtein(name.toLowerCase(), candidate);
    if (d < bestDist) {
      best = candidate;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Convierte el árbol en una cadena de closures de JavaScript. No se genera ni se evalúa código
 * en texto: cada nodo se traduce a una función que solo llama a operadores y a la lista blanca.
 */
function compileNode(node: Node, params: Set<string>): CompiledFn {
  switch (node.type) {
    case 'num': {
      const v = node.value;
      return () => v;
    }
    case 'sym': {
      const constant = CONSTANTS[node.name];
      if (constant !== undefined) return () => constant;
      if (FUNCTIONS[node.name] || FUNCTION_ALIASES[node.name]) {
        throw new ExpressionError(
          `'${node.name}' es una función: escríbela con paréntesis, por ejemplo ${node.name}(t)`,
          node.pos,
        );
      }
      if (!RESERVED.has(node.name)) params.add(node.name);
      const name = node.name;
      return (s) => s[name] ?? 0;
    }
    case 'unary': {
      const arg = compileNode(node.arg, params);
      if (node.op === '-') return (s) => -arg(s);
      if (node.op === '+') return arg;
      return (s) => bool(!truthy(arg(s)));
    }
    case 'cond': {
      const test = compileNode(node.test, params);
      const then = compileNode(node.then, params);
      const otherwise = compileNode(node.otherwise, params);
      return (s) => (truthy(test(s)) ? then(s) : otherwise(s));
    }
    case 'binary': {
      const l = compileNode(node.left, params);
      const r = compileNode(node.right, params);
      switch (node.op) {
        case '+':
          return (s) => l(s) + r(s);
        case '-':
          return (s) => l(s) - r(s);
        case '*':
          return (s) => l(s) * r(s);
        case '/':
          return (s) => l(s) / r(s);
        case 'mod':
          return (s) => mod(l(s), r(s));
        case '^':
          return (s) => Math.pow(l(s), r(s));
        case '<':
          return (s) => bool(l(s) < r(s));
        case '<=':
          return (s) => bool(l(s) <= r(s));
        case '>':
          return (s) => bool(l(s) > r(s));
        case '>=':
          return (s) => bool(l(s) >= r(s));
        // Comparación de igualdad tolerante a errores de redondeo (0.1 + 0.2 == 0.3).
        case '==':
          return (s) => bool(Math.abs(l(s) - r(s)) < 1e-9);
        case '!=':
          return (s) => bool(Math.abs(l(s) - r(s)) >= 1e-9);
        case 'and':
          return (s) => bool(truthy(l(s)) && truthy(r(s)));
        case 'or':
          return (s) => bool(truthy(l(s)) || truthy(r(s)));
      }
      break;
    }
    case 'call': {
      const realName = FUNCTION_ALIASES[node.name] ?? node.name;
      const def = FUNCTIONS[realName];
      if (!def) {
        if (RESERVED.has(node.name)) {
          throw new ExpressionError(
            `'${node.name}' es una variable, no una función: usa ${node.name}*(...) para multiplicar`,
            node.pos,
          );
        }
        const hint = suggestFunction(node.name);
        throw new ExpressionError(
          `Función desconocida '${node.name}'${hint ? `. ¿Quisiste decir '${hint}'?` : ''}`,
          node.pos,
        );
      }
      const [minArgs, maxArgs] = def.arity;
      if (node.args.length < minArgs || node.args.length > maxArgs) {
        const expected =
          minArgs === maxArgs
            ? `${minArgs}`
            : maxArgs === Infinity
              ? `al menos ${minArgs}`
              : `entre ${minArgs} y ${maxArgs}`;
        throw new ExpressionError(
          `'${realName}' recibe ${expected} argumento(s) y se pasaron ${node.args.length}: ${def.signature}`,
          node.pos,
        );
      }
      const args = node.args.map((a) => compileNode(a, params));
      const fn = def.fn;
      if (args.length === 1) {
        const a0 = args[0] as CompiledFn;
        return (s) => fn(a0(s));
      }
      return (s) => fn(...args.map((a) => a(s)));
    }
  }
  // Inalcanzable: el switch cubre todos los tipos de nodo.
  throw new ExpressionError('Expresión no reconocida', 0);
}

/**
 * Compila una fórmula de forma segura. Nunca usa `eval` ni `new Function`.
 * Devuelve la función lista para evaluar o un mensaje de error con su posición.
 */
export function compileExpression(src: string): CompileResult {
  try {
    const ast = parse(src);
    const params = new Set<string>();
    const fn = compileNode(ast, params);
    if (params.size > MAX_PARAMS) {
      return {
        ok: false,
        message: `Demasiados parámetros libres (${params.size}); el máximo es ${MAX_PARAMS}`,
        position: 0,
      };
    }
    return { ok: true, fn, params: [...params] };
  } catch (err) {
    if (err instanceof ExpressionError) {
      return { ok: false, message: err.message, position: err.position };
    }
    return { ok: false, message: 'Error inesperado al leer la fórmula', position: 0 };
  }
}
