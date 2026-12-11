import { ExpressionError } from './errors';
import { tokenize, type Token } from './lexer';

export type BinaryOp =
  '+' | '-' | '*' | '/' | 'mod' | '^' | '<' | '<=' | '>' | '>=' | '==' | '!=' | 'and' | 'or';

export type UnaryOp = '-' | '+' | 'not';

export type Node =
  | { type: 'num'; value: number }
  | { type: 'sym'; name: string; pos: number }
  | { type: 'unary'; op: UnaryOp; arg: Node }
  | { type: 'binary'; op: BinaryOp; left: Node; right: Node }
  | { type: 'cond'; test: Node; then: Node; otherwise: Node }
  | { type: 'call'; name: string; args: Node[]; pos: number };

export const MAX_EXPRESSION_LENGTH = 500;
const MAX_DEPTH = 60;

/** Precedencias de los operadores binarios (mayor número = se agrupa antes). */
const BINARY_PRECEDENCE: Record<string, { op: BinaryOp; prec: number; right?: boolean }> = {
  or: { op: 'or', prec: 1 },
  '||': { op: 'or', prec: 1 },
  and: { op: 'and', prec: 2 },
  '&&': { op: 'and', prec: 2 },
  '==': { op: '==', prec: 3 },
  '!=': { op: '!=', prec: 3 },
  '<': { op: '<', prec: 4 },
  '<=': { op: '<=', prec: 4 },
  '>': { op: '>', prec: 4 },
  '>=': { op: '>=', prec: 4 },
  '+': { op: '+', prec: 5 },
  '-': { op: '-', prec: 5 },
  '*': { op: '*', prec: 6 },
  '/': { op: '/', prec: 6 },
  '%': { op: 'mod', prec: 6 },
  mod: { op: 'mod', prec: 6 },
  '^': { op: '^', prec: 8, right: true },
  '**': { op: '^', prec: 8, right: true },
};

const UNARY_PREC = 7;
const KEYWORDS = new Set(['and', 'or', 'not', 'mod']);

/**
 * Parser descendente de precedencias (Pratt). Convierte el texto en un árbol (AST)
 * sin ejecutar nada: el árbol luego se valida y se compila con una lista blanca de funciones.
 */
class Parser {
  private readonly tokens: Token[];
  private index = 0;
  private depth = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): Node {
    if (this.peek().type === 'eof') throw new ExpressionError('La fórmula está vacía', 0);
    const node = this.expression(0);
    const tok = this.peek();
    if (tok.type !== 'eof') {
      if (tok.type === 'rparen') throw new ExpressionError("Sobra un ')'", tok.pos);
      throw new ExpressionError(`No se esperaba '${tok.text}' aquí`, tok.pos);
    }
    return node;
  }

  private peek(): Token {
    // El último token siempre es 'eof', así que el índice nunca se sale de la lista.
    return this.tokens[Math.min(this.index, this.tokens.length - 1)] as Token;
  }

  private next(): Token {
    const tok = this.peek();
    this.index++;
    return tok;
  }

  private expression(minPrec: number): Node {
    if (++this.depth > MAX_DEPTH) {
      throw new ExpressionError('La fórmula está demasiado anidada', this.peek().pos);
    }
    let left = this.prefix();
    for (;;) {
      const tok = this.peek();
      // Ternario: cond ? a : b (la precedencia más baja, asociativo a la derecha).
      if (tok.type === 'op' && tok.text === '?') {
        if (minPrec > 0) break;
        this.next();
        const then = this.expression(0);
        const colon = this.next();
        if (colon.type !== 'op' || colon.text !== ':') {
          throw new ExpressionError("Falta ':' en la condición 'a ? b : c'", colon.pos);
        }
        const otherwise = this.expression(0);
        left = { type: 'cond', test: left, then, otherwise };
        continue;
      }
      const key =
        tok.type === 'op' || (tok.type === 'ident' && KEYWORDS.has(tok.text)) ? tok.text : null;
      const info = key ? BINARY_PRECEDENCE[key] : undefined;
      if (info) {
        if (info.prec <= minPrec) break;
        this.next();
        // Asociatividad: los operadores por la derecha (^) vuelven a aceptar su misma precedencia.
        const right = this.expression(info.right ? info.prec - 1 : info.prec);
        left = { type: 'binary', op: info.op, left, right };
        continue;
      }
      // Multiplicación implícita: 2t, 3(t+1), (t+1)(t-1), 2pi.
      if (
        (tok.type === 'ident' && !KEYWORDS.has(tok.text)) ||
        tok.type === 'lparen' ||
        tok.type === 'number'
      ) {
        const prec = 6;
        if (prec <= minPrec) break;
        if (tok.type === 'number') {
          throw new ExpressionError(`Falta un operador antes de '${tok.text}'`, tok.pos);
        }
        const right = this.expression(prec);
        left = { type: 'binary', op: '*', left, right };
        continue;
      }
      break;
    }
    this.depth--;
    return left;
  }

  private prefix(): Node {
    const tok = this.next();
    switch (tok.type) {
      case 'number':
        return { type: 'num', value: tok.value };
      case 'lparen': {
        const inner = this.expression(0);
        const close = this.next();
        if (close.type !== 'rparen') {
          throw new ExpressionError("Falta cerrar un paréntesis ')'", close.pos);
        }
        return inner;
      }
      case 'op': {
        if (tok.text === '-' || tok.text === '+') {
          return { type: 'unary', op: tok.text, arg: this.expression(UNARY_PREC) };
        }
        if (tok.text === '!') return { type: 'unary', op: 'not', arg: this.expression(UNARY_PREC) };
        throw new ExpressionError(`Falta un valor antes de '${tok.text}'`, tok.pos);
      }
      case 'ident': {
        if (tok.text === 'not') {
          return { type: 'unary', op: 'not', arg: this.expression(UNARY_PREC) };
        }
        if (KEYWORDS.has(tok.text)) {
          throw new ExpressionError(`Falta un valor antes de '${tok.text}'`, tok.pos);
        }
        if (this.peek().type === 'lparen') {
          this.next();
          const args: Node[] = [];
          if (this.peek().type !== 'rparen') {
            for (;;) {
              args.push(this.expression(0));
              const sep = this.peek();
              if (sep.type === 'comma') {
                this.next();
                continue;
              }
              break;
            }
          }
          const close = this.next();
          if (close.type !== 'rparen') {
            throw new ExpressionError(`Falta cerrar el paréntesis de '${tok.text}('`, close.pos);
          }
          return { type: 'call', name: tok.text, args, pos: tok.pos };
        }
        return { type: 'sym', name: tok.text, pos: tok.pos };
      }
      case 'rparen':
        throw new ExpressionError("Paréntesis ')' sin abrir o vacío", tok.pos);
      case 'comma':
        throw new ExpressionError('Coma fuera de una llamada a función', tok.pos);
      case 'eof':
        throw new ExpressionError('La fórmula termina de forma incompleta', tok.pos);
    }
  }
}

/** Analiza el texto de una fórmula y devuelve su árbol sintáctico. Lanza `ExpressionError`. */
export function parse(src: string): Node {
  if (src.length > MAX_EXPRESSION_LENGTH) {
    throw new ExpressionError(
      `La fórmula es demasiado larga (máximo ${MAX_EXPRESSION_LENGTH} caracteres)`,
      MAX_EXPRESSION_LENGTH,
    );
  }
  return new Parser(tokenize(src)).parse();
}
