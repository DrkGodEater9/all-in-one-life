import { CONSTANTS, FUNCTIONS, FUNCTION_ALIASES, VARIABLES, VARIABLE_HELP } from '../expr';

/** Referencia rápida de la sintaxis: variables, operadores y funciones disponibles. */
export function HelpPanel() {
  return (
    <details className="help panel">
      <summary>Ayuda: cómo escribir funciones</summary>
      <div className="help-body">
        <h3>Variables</h3>
        <dl>
          {VARIABLES.map((v) => (
            <div key={v}>
              <dt>
                <code>{v}</code>
              </dt>
              <dd>{VARIABLE_HELP[v]}</dd>
            </div>
          ))}
        </dl>
        <h3>Operadores</h3>
        <p>
          <code>+ - * / ^</code>, <code>mod</code> o <code>%</code> (resto siempre positivo),
          comparaciones <code>{'< <= > >= == !='}</code> (dan 1 o 0), lógica <code>and or not</code>
          {', '}
          condición <code>c ? a : b</code>. Se admite multiplicación implícita: <code>2pi</code>,{' '}
          <code>3(t+1)</code>.
        </p>
        <h3>Constantes</h3>
        <p>
          {Object.keys(CONSTANTS).map((c, k) => (
            <span key={c}>
              {k > 0 && ', '}
              <code>{c}</code>
            </span>
          ))}
          . Cualquier otro nombre (por ejemplo <code>a</code>) se convierte en un deslizador.
        </p>
        <h3>Funciones</h3>
        <ul className="fn-list">
          {Object.entries(FUNCTIONS).map(([name, def]) => (
            <li key={name}>
              <code>{def.signature}</code> {def.description}
            </li>
          ))}
        </ul>
        <p>
          Alias en español:{' '}
          {Object.entries(FUNCTION_ALIASES)
            .map(([alias, real]) => `${alias} = ${real}`)
            .join(', ')}
          .
        </p>
      </div>
    </details>
  );
}
