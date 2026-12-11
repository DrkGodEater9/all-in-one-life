import { ExpressionError } from './errors';

export type TokenType = 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'eof';

export interface Token {
  type: TokenType;
  /** Texto original del token (para operadores e identificadores). */
  text: string;
  /** Valor numérico si `type === 'number'`. */
  value: number;
  /** Posición (índice de carácter, base 0) donde empieza el token. */
  pos: number;
}

/** Operadores de dos caracteres, revisados antes que los de uno. */
const TWO_CHAR_OPS = ['<=', '>=', '==', '!=', '&&', '||', '**'];
const ONE_CHAR_OPS = '+-*/%^<>!?:';

const isDigit = (c: string) => c >= '0' && c <= '9';
const isIdentStart = (c: string) => /[A-Za-z_]/.test(c);
const isIdentPart = (c: string) => /[A-Za-z0-9_]/.test(c);

/**
 * Convierte el texto de una fórmula en una lista de tokens.
 * Solo reconoce números, identificadores, operadores aritméticos/lógicos, paréntesis y comas;
 * cualquier otro carácter produce un error con su posición.
 */
export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src.charAt(i);
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      i++;
      continue;
    }
    if (isDigit(c) || (c === '.' && isDigit(src.charAt(i + 1)))) {
      const start = i;
      while (isDigit(src.charAt(i))) i++;
      if (src.charAt(i) === '.') {
        i++;
        while (isDigit(src.charAt(i))) i++;
      }
      // Notación científica: 1e3, 2.5E-2. Solo si después de la "e" viene un dígito.
      if (src.charAt(i) === 'e' || src.charAt(i) === 'E') {
        const sign = src.charAt(i + 1) === '+' || src.charAt(i + 1) === '-' ? 1 : 0;
        if (isDigit(src.charAt(i + 1 + sign))) {
          i += 1 + sign;
          while (isDigit(src.charAt(i))) i++;
        }
      }
      const text = src.slice(start, i);
      tokens.push({ type: 'number', text, value: Number(text), pos: start });
      continue;
    }
    if (isIdentStart(c)) {
      const start = i;
      while (i < src.length && isIdentPart(src.charAt(i))) i++;
      const text = src.slice(start, i);
      tokens.push({ type: 'ident', text, value: 0, pos: start });
      continue;
    }
    if (c === 'π') {
      tokens.push({ type: 'ident', text: 'pi', value: 0, pos: i });
      i++;
      continue;
    }
    if (c === '(' || c === ')' || c === ',') {
      const type = c === '(' ? 'lparen' : c === ')' ? 'rparen' : 'comma';
      tokens.push({ type, text: c, value: 0, pos: i });
      i++;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (TWO_CHAR_OPS.includes(two)) {
      tokens.push({ type: 'op', text: two, value: 0, pos: i });
      i += 2;
      continue;
    }
    if (ONE_CHAR_OPS.includes(c)) {
      tokens.push({ type: 'op', text: c, value: 0, pos: i });
      i++;
      continue;
    }
    if (c === '=') {
      throw new ExpressionError("Usa '==' para comparar; un solo '=' no está permitido", i);
    }
    throw new ExpressionError(`Carácter no permitido '${c}'`, i);
  }
  tokens.push({ type: 'eof', text: '', value: 0, pos: src.length });
  return tokens;
}
