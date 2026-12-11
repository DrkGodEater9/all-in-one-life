import { describe, expect, it } from 'vitest';
import { compileExpression, euclid, hash01, valueNoise } from '.';

function evalExpr(src: string, scope: Record<string, number> = {}): number {
  const r = compileExpression(src);
  if (!r.ok) throw new Error(r.message);
  return r.fn(scope);
}

function errorOf(src: string) {
  const r = compileExpression(src);
  if (r.ok) throw new Error(`Se esperaba un error para "${src}"`);
  return r;
}

describe('compileExpression: aritmética y precedencia', () => {
  it.each([
    ['1 + 2 * 3', 7],
    ['(1 + 2) * 3', 9],
    ['2 ^ 3 ^ 2', 512], // potencia asociativa por la derecha
    ['-2 ^ 2', -4], // el menos unario se aplica después de la potencia
    ['2 ^ -1', 0.5],
    ['10 - 4 - 3', 3],
    ['7 mod 3', 1],
    ['-1 mod 4', 3], // módulo siempre positivo
    ['-1 % 4', 3],
    ['2pi', 2 * Math.PI], // multiplicación implícita
    ['3(1 + 1)', 6],
    ['(1 + 1)(2 + 1)', 6],
    ['1e3 + .5', 1000.5],
    ['π', Math.PI],
  ])('%s = %d', (src, expected) => {
    expect(evalExpr(src)).toBeCloseTo(expected, 10);
  });

  it('comparaciones y lógica devuelven 1 o 0', () => {
    expect(evalExpr('3 > 2')).toBe(1);
    expect(evalExpr('3 < 2')).toBe(0);
    expect(evalExpr('0.1 + 0.2 == 0.3')).toBe(1);
    expect(evalExpr('1 and 0')).toBe(0);
    expect(evalExpr('1 or 0')).toBe(1);
    expect(evalExpr('not 0')).toBe(1);
    expect(evalExpr('!1')).toBe(0);
    expect(evalExpr('(n mod 3 == 0) or (n mod 4 == 0)', { n: 8 })).toBe(1);
    expect(evalExpr('(n mod 3 == 0) or (n mod 4 == 0)', { n: 5 })).toBe(0);
  });

  it('ternario', () => {
    expect(evalExpr('t > 1 ? 10 : 20', { t: 2 })).toBe(10);
    expect(evalExpr('t > 1 ? 10 : t > 0 ? 5 : 0', { t: 0.5 })).toBe(5);
  });

  it('usa las variables del scope', () => {
    expect(evalExpr('sin(2*pi*t/8)', { t: 2 })).toBeCloseTo(1, 10);
    expect(evalExpr('x + i * 10 + n * 100', { x: 1, i: 2, n: 3 })).toBe(321);
  });

  it('funciones de la lista blanca y alias en español', () => {
    expect(evalExpr('max(1, 5, 3)')).toBe(5);
    expect(evalExpr('clamp(5, 0, 2)')).toBe(2);
    expect(evalExpr('sen(pi/2)')).toBeCloseTo(1, 10);
    expect(evalExpr('fib(10)')).toBe(55);
    expect(evalExpr('tri(0.25)')).toBeCloseTo(0.5, 10);
    expect(evalExpr('saw(1.75)')).toBeCloseTo(0.75, 10);
    expect(evalExpr('square(0.25)')).toBe(1);
    expect(evalExpr('log(8, 2)')).toBeCloseTo(3, 10);
  });
});

describe('compileExpression: parámetros libres', () => {
  it('detecta símbolos libres como parámetros, sin repetir', () => {
    const r = compileExpression('a*sin(t) + b*a');
    expect(r.ok && r.params.sort()).toEqual(['a', 'b']);
  });

  it('no cuenta variables ni constantes como parámetros', () => {
    const r = compileExpression('t + x + i + n + pi + e + tau');
    expect(r.ok && r.params).toEqual([]);
  });

  it('un parámetro sin valor vale 0', () => {
    expect(evalExpr('a + 1')).toBe(1);
    expect(evalExpr('a + 1', { a: 2 })).toBe(3);
  });
});

describe('compileExpression: errores claros y seguridad', () => {
  it('fórmula vacía', () => {
    expect(errorOf('   ').message).toMatch(/vacía/);
  });

  it('paréntesis sin cerrar, con la posición', () => {
    const e = errorOf('sin(t');
    expect(e.message).toMatch(/paréntesis/);
    expect(e.position).toBe(5);
  });

  it('paréntesis de más', () => {
    expect(errorOf('t)').message).toMatch(/Sobra/);
  });

  it('función desconocida con sugerencia', () => {
    expect(errorOf('sinn(t)').message).toMatch(/¿Quisiste decir 'sin'\?/);
  });

  it('número de argumentos incorrecto', () => {
    expect(errorOf('sin(1, 2)').message).toMatch(/recibe 1 argumento/);
  });

  it('función usada sin paréntesis', () => {
    expect(errorOf('sin + 1').message).toMatch(/es una función/);
  });

  it("un solo '=' sugiere '=='", () => {
    expect(errorOf('t = 1').message).toMatch(/==/);
  });

  it('rechaza caracteres que permitirían código JavaScript', () => {
    for (const src of ['alert("x")', 'a.constructor', 't; 1', '[1,2]', '`x`', 'a => 1']) {
      expect(compileExpression(src).ok).toBe(false);
    }
  });

  it('no expone objetos de JavaScript como funciones', () => {
    for (const src of ['constructor(1)', 'eval(1)', 'Function(1)', 'toString(1)']) {
      expect(errorOf(src).message).toMatch(/desconocida/);
    }
  });

  it('limita la longitud y el anidamiento', () => {
    expect(errorOf('1+'.repeat(300) + '1').message).toMatch(/larga/);
    expect(errorOf('('.repeat(100) + '1' + ')'.repeat(100)).message).toMatch(/anidada/);
  });

  it('valores no finitos no rompen: devuelven NaN o Infinity', () => {
    expect(evalExpr('1/0')).toBe(Infinity);
    expect(evalExpr('sqrt(-1)')).toBeNaN();
  });
});

describe('funciones musicales', () => {
  it('euclid(n, 3, 8) es el tresillo x..x..x.', () => {
    const pattern = Array.from({ length: 8 }, (_, n) => euclid(n, 3, 8)).join('');
    expect(pattern).toBe('10010010');
  });

  it('euclid(n, 4, 16) reparte golpes cada 4 pasos', () => {
    const hits = Array.from({ length: 16 }, (_, n) => euclid(n, 4, 16));
    expect(hits.reduce((a, b) => a + b)).toBe(4);
    expect(hits[0]).toBe(1);
    expect(hits[4]).toBe(1);
  });

  it('rand es determinista y está en [0, 1)', () => {
    expect(hash01(5, 2)).toBe(hash01(5, 2));
    expect(hash01(5, 2)).not.toBe(hash01(5, 3));
    for (let n = 0; n < 200; n++) {
      const v = hash01(n, 1);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('noise es continuo y está en [-1, 1]', () => {
    for (let k = 0; k < 400; k++) {
      const x = k / 37;
      const v = valueNoise(x, 4);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
      expect(Math.abs(valueNoise(x + 0.001, 4) - v)).toBeLessThan(0.01);
    }
  });
});
