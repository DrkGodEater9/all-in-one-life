/** Error de sintaxis o de validación de una fórmula, con la posición donde ocurrió. */
export class ExpressionError extends Error {
  readonly position: number;

  constructor(message: string, position: number) {
    super(message);
    this.name = 'ExpressionError';
    this.position = position;
  }
}
