/**
 * Calculadora "Modelo 7"
 * Lógica de estado + operaciones aritméticas + historial (cinta).
 *
 * La expresión completa (todos los números y operadores ya confirmados)
 * se acumula en `state.exprTokens` y se muestra en la línea superior del
 * display, arriba del número que se está tocando en ese momento.
 */

const outputEl = document.getElementById('output');
const expressionEl = document.getElementById('expression');
const tapeEl = document.getElementById('tape');
const tapeEmptyEl = document.getElementById('tapeEmpty');
const keys = document.querySelectorAll('.key');

const OPERATORS = ['+', '−', '×', '÷'];
const isOperator = (token) => OPERATORS.includes(token);

const state = {
  current: '0',      // número que se está escribiendo / mostrando
  overwrite: true,     // si el próximo dígito reemplaza la pantalla
  exprTokens: [],        // ["12", "+", "8", "×"] -> expresión ya confirmada
  history: []              // cinta de operaciones (máx 4 visibles)
};

const MAX_DIGITS = 12;

function formatNumber(value) {
  if (value === 'Error') return value;
  const num = Number(value);
  if (Number.isNaN(num)) return '0';

  if (Math.abs(num) >= 1e12 || (Math.abs(num) < 1e-9 && num !== 0)) {
    return num.toExponential(4);
  }

  const rounded = Math.round(num * 1e9) / 1e9;
  return rounded.toLocaleString('es-ES', { maximumFractionDigits: 9 });
}

function buildExpressionTokens() {
  // Devuelve los tokens confirmados + el número actual "en vivo" si
  // el usuario ya empezó a escribirlo (para que se vea apenas se toca).
  const tokens = state.exprTokens.map((t) => (isOperator(t) ? t : formatNumber(t)));
  if (tokens.length && !state.overwrite) {
    tokens.push(formatNumber(state.current));
  }
  return tokens;
}

function updateDisplay() {
  outputEl.textContent = formatNumber(state.current);

  const tokens = buildExpressionTokens();
  expressionEl.textContent = tokens.length ? tokens.join(' ') : '\u00A0';

  highlightOperator();
}

function highlightOperator() {
  const last = state.exprTokens[state.exprTokens.length - 1];
  const activeOp = state.overwrite && isOperator(last) ? last : null;
  document.querySelectorAll('.key--op').forEach((btn) => {
    btn.classList.toggle('is-selected', btn.dataset.value === activeOp);
  });
}

function inputDigit(digit) {
  if (state.current === 'Error') resetAll();

  if (state.overwrite) {
    state.current = digit;
    state.overwrite = false;
  } else if (state.current.replace('-', '').length < MAX_DIGITS) {
    state.current = state.current === '0' ? digit : state.current + digit;
  }
  updateDisplay();
}

function inputDecimal() {
  if (state.current === 'Error') resetAll();

  if (state.overwrite) {
    state.current = '0.';
    state.overwrite = false;
    updateDisplay();
    return;
  }
  if (!state.current.includes('.')) {
    state.current += '.';
    updateDisplay();
  }
}

function backspace() {
  if (state.overwrite || state.current === 'Error') return;
  state.current = state.current.length > 1 ? state.current.slice(0, -1) : '0';
  updateDisplay();
}

function toggleSign() {
  if (state.current === '0' || state.current === 'Error') return;
  state.current = state.current.startsWith('-')
    ? state.current.slice(1)
    : '-' + state.current;
  updateDisplay();
}

function percent() {
  if (state.current === 'Error') return;
  state.current = String(Number(state.current) / 100);
  state.overwrite = true;
  updateDisplay();
}

function compute(a, b, op) {
  switch (op) {
    case '+': return a + b;
    case '−': return a - b;
    case '×': return a * b;
    case '÷': return b === 0 ? NaN : a / b;
    default: return b;
  }
}

function setOperator(op) {
  if (state.current === 'Error') resetAll();

  const tokens = state.exprTokens;
  const last = tokens[tokens.length - 1];

  if (state.overwrite && tokens.length && isOperator(last)) {
    // El usuario tocó otro operador sin escribir un número nuevo: lo reemplaza.
    tokens[tokens.length - 1] = op;
  } else {
    tokens.push(state.current);
    tokens.push(op);
    state.overwrite = true;
  }
  updateDisplay();
}

function equals() {
  const tokens = [...state.exprTokens];
  if (!tokens.length) return;

  if (!state.overwrite) {
    tokens.push(state.current);
  } else if (isOperator(tokens[tokens.length - 1])) {
    tokens.pop(); // operador colgado sin número siguiente: se descarta
  }
  if (!tokens.length) return;

  let result = Number(tokens[0]);
  for (let i = 1; i < tokens.length; i += 2) {
    result = compute(result, Number(tokens[i + 1]), tokens[i]);
  }

  const expressionText = `${tokens.map((t) => (isOperator(t) ? t : formatNumber(t))).join(' ')} =`;

  if (Number.isNaN(result)) {
    state.current = 'Error';
  } else {
    state.current = String(result);
    addToTape(expressionText, formatNumber(result));
  }

  state.exprTokens = [];
  state.overwrite = true;
  updateDisplay();
}

function addToTape(expressionText, resultText) {
  state.history.unshift({ expressionText, resultText });
  state.history = state.history.slice(0, 20);
  renderTape();
}

function renderTape() {
  tapeEl.innerHTML = '';
  if (state.history.length === 0) {
    tapeEl.appendChild(tapeEmptyEl);
    return;
  }
  state.history.forEach((entry) => {
    const row = document.createElement('p');
    row.className = 'tape__row';
    row.textContent = `${entry.expressionText} ${entry.resultText}`;
    tapeEl.appendChild(row);
  });
}

function resetAll() {
  state.current = '0';
  state.exprTokens = [];
  state.overwrite = true;
  updateDisplay();
}

// --- Eventos de click en el teclado ---
keys.forEach((key) => {
  key.addEventListener('click', () => {
    const { action, value } = key.dataset;
    switch (action) {
      case 'digit': inputDigit(value); break;
      case 'decimal': inputDecimal(); break;
      case 'operator': setOperator(value); break;
      case 'equals': equals(); break;
      case 'clear': resetAll(); break;
      case 'backspace': backspace(); break;
      case 'percent': percent(); break;
      default: break;
    }
  });
});

// --- Soporte de teclado físico ---
window.addEventListener('keydown', (e) => {
  if (e.key >= '0' && e.key <= '9') return inputDigit(e.key);
  if (e.key === '.') return inputDecimal();
  if (e.key === 'Backspace') return backspace();
  if (e.key === 'Escape') return resetAll();
  if (e.key === '%') return percent();
  if (e.key === 'Enter' || e.key === '=') return equals();

  const opMap = { '+': '+', '-': '−', '*': '×', '/': '÷' };
  if (opMap[e.key]) return setOperator(opMap[e.key]);
});

updateDisplay();