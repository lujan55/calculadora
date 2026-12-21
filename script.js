/**
 * Modelo 7 — calculadora científica.
 *
 * Arquitectura:
 *  1. La entrada del usuario se guarda como una lista de tokens
 *     (números, operadores, paréntesis, funciones, constantes, postfijos).
 *  2. Para calcular, los tokens se convierten a notación polaca inversa
 *     con el algoritmo shunting-yard (respeta precedencia y asociatividad)
 *     y después se evalúa la pila. Nada de eval().
 *  3. El resultado se previsualiza en vivo mientras se escribe.
 *  4. Historial, memoria, tema, modo y unidad angular persisten en localStorage.
 */

/* ------------------------------------------------------------------ */
/* Referencias al DOM                                                  */
/* ------------------------------------------------------------------ */

const $ = (sel) => document.querySelector(sel);
const els = {
  expr: $('#expr'),
  result: $('#result'),
  preview: $('#preview'),
  display: $('.display'),
  angleChip: $('#angleChip'),
  angleKey: $('#angleKey'),
  memChip: $('#memChip'),
  sciWrap: $('#sciWrap'),
  segmented: $('.segmented'),
  history: $('#history'),
  historyList: $('#historyList'),
  historyEmpty: $('#historyEmpty'),
  historyToggle: $('#historyToggle'),
  scrim: $('#scrim'),
  toast: $('#toast'),
};

/* ------------------------------------------------------------------ */
/* Estado                                                              */
/* ------------------------------------------------------------------ */

const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(`m7:${key}`);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(`m7:${key}`, JSON.stringify(value)); } catch { /* modo privado */ }
  },
};

const state = {
  tokens: [],                       // expresión en curso
  ans: 0,                           // último resultado
  justEvaluated: false,             // se acaba de apretar "="
  lastExpr: '',                     // texto de la última cuenta resuelta
  memory: store.get('memory', null),
  angle: store.get('angle', 'deg'),
  mode: store.get('mode', 'basic'),
  theme: store.get('theme', 'aurora'),
  history: store.get('history', []),
};

const MAX_DIGITS = 15;
const MAX_HISTORY = 40;

/* ------------------------------------------------------------------ */
/* Helpers de tokens                                                   */
/* ------------------------------------------------------------------ */

const last = () => state.tokens[state.tokens.length - 1];
const isValueEnd = (tk) => !!tk && ['num', 'rp', 'post', 'const'].includes(tk.t);
const endsWithValue = () => isValueEnd(last());
const openParens = (tokens = state.tokens) =>
  tokens.reduce((n, tk) => n + (tk.t === 'lp' || tk.t === 'func' ? 1 : tk.t === 'rp' ? -1 : 0), 0);

/** Convierte un número a string "tecleable" sin perder precisión visible. */
function toNumStr(n) {
  return String(Number(n.toPrecision(12)));
}

/** Arranca una expresión nueva a partir del último resultado. */
function startFromAns() {
  state.tokens = [{ t: 'num', v: toNumStr(state.ans), locked: true }];
  state.justEvaluated = false;
}

function startFresh() {
  if (state.justEvaluated) {
    state.tokens = [];
    state.justEvaluated = false;
  }
}

/** Si la expresión termina en un valor, inserta "×" implícito: 2π, 3(4), etc. */
function implicitMultiply() {
  if (endsWithValue()) state.tokens.push({ t: 'op', v: '×' });
}

/* ------------------------------------------------------------------ */
/* Acciones de entrada                                                 */
/* ------------------------------------------------------------------ */

function inputDigit(d) {
  startFresh();
  const tk = last();
  if (tk && tk.t === 'num' && !tk.locked) {
    if (tk.v.replace(/[-.]/g, '').length >= MAX_DIGITS) return flash('Máximo de dígitos');
    tk.v = tk.v === '0' ? d : tk.v + d;
  } else {
    implicitMultiply();
    state.tokens.push({ t: 'num', v: d });
  }
}

function inputDecimal() {
  startFresh();
  const tk = last();
  if (tk && tk.t === 'num' && !tk.locked) {
    if (!tk.v.includes('.')) tk.v += '.';
  } else {
    implicitMultiply();
    state.tokens.push({ t: 'num', v: '0.' });
  }
}

function inputOperator(op) {
  if (state.justEvaluated) startFromAns();
  const tk = last();

  if (!tk) {
    if (op === '−') state.tokens.push({ t: 'neg' });
    else state.tokens.push({ t: 'num', v: '0' }, { t: 'op', v: op });
    return;
  }
  if (isValueEnd(tk)) {
    state.tokens.push({ t: 'op', v: op });
  } else if (tk.t === 'op') {
    // "5 × −" → menos unario; cualquier otro caso reemplaza el operador.
    if (op === '−' && ['×', '÷', '^'].includes(tk.v)) state.tokens.push({ t: 'neg' });
    else tk.v = op;
  } else if (tk.t === 'neg') {
    if (op !== '−') {
      state.tokens.pop();
      const prev = last();
      if (prev && prev.t === 'op') prev.v = op;
    }
  } else if ((tk.t === 'lp' || tk.t === 'func') && op === '−') {
    state.tokens.push({ t: 'neg' });
  }
}

function negate() {
  if (state.justEvaluated) startFromAns();
  const tokens = state.tokens;
  const i = tokens.length - 1;
  const tk = tokens[i];
  if (!tk) return tokens.push({ t: 'neg' });
  if (tk.t === 'num' || tk.t === 'const') {
    if (tokens[i - 1] && tokens[i - 1].t === 'neg') tokens.splice(i - 1, 1);
    else tokens.splice(i, 0, { t: 'neg' });
  } else if (tk.t === 'neg') {
    tokens.pop();
  } else if (!isValueEnd(tk)) {
    tokens.push({ t: 'neg' });
  }
}

function inputLParen() {
  startFresh();
  implicitMultiply();
  state.tokens.push({ t: 'lp' });
}

function inputRParen() {
  if (state.justEvaluated) return;
  if (openParens() > 0 && endsWithValue()) state.tokens.push({ t: 'rp' });
}

function inputFunc(name) {
  startFresh();
  implicitMultiply();
  state.tokens.push({ t: 'func', v: name });
}

function inputConst(name) {
  startFresh();
  implicitMultiply();
  state.tokens.push({ t: 'const', v: name });
}

function inputPostfix(p) {
  if (state.justEvaluated) startFromAns();
  if (endsWithValue()) state.tokens.push({ t: 'post', v: p });
}

function insertNumber(n) {
  startFresh();
  implicitMultiply();
  state.tokens.push({ t: 'num', v: toNumStr(n), locked: true });
}

function backspace() {
  if (state.justEvaluated) {
    startFromAns();
    state.tokens[0].locked = false;
  }
  const tk = last();
  if (!tk) return;
  if (tk.t === 'num' && !tk.locked && tk.v.length > 1) {
    tk.v = tk.v.slice(0, -1);
    if (tk.v === '-' || tk.v === '') state.tokens.pop();
  } else {
    state.tokens.pop();
  }
}

function clearAll() {
  state.tokens = [];
  state.justEvaluated = false;
  state.lastExpr = '';
}

/* ------------------------------------------------------------------ */
/* Evaluación: shunting-yard + RPN                                     */
/* ------------------------------------------------------------------ */

class CalcError extends Error {}

const PREC = { '+': 1, '−': 1, '×': 2, '÷': 2, neg: 3, '^': 4 };
const RIGHT_ASSOC = new Set(['^', 'neg']);
const CONSTS = { π: Math.PI, e: Math.E };

const toRad = (x) => (state.angle === 'deg' ? (x * Math.PI) / 180 : x);
const snap = (x) => (Math.abs(x) < 1e-12 ? 0 : x);

const FUNCS = {
  sin: (x) => snap(Math.sin(toRad(x))),
  cos: (x) => snap(Math.cos(toRad(x))),
  tan: (x) => {
    if (state.angle === 'deg' && Math.abs((x - 90) % 180) === 0) throw new CalcError('tan indefinida');
    return snap(Math.tan(toRad(x)));
  },
  ln: (x) => {
    if (x <= 0) throw new CalcError('ln de un número ≤ 0');
    return Math.log(x);
  },
  log: (x) => {
    if (x <= 0) throw new CalcError('log de un número ≤ 0');
    return Math.log10(x);
  },
  sqrt: (x) => {
    if (x < 0) throw new CalcError('Raíz de un negativo');
    return Math.sqrt(x);
  },
};

function factorial(n) {
  if (!Number.isInteger(n) || n < 0) throw new CalcError('x! solo para enteros ≥ 0');
  if (n > 170) throw new CalcError('Número demasiado grande');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

const POSTFIX = {
  '!': factorial,
  '%': (x) => x / 100,
  '²': (x) => x * x,
  '⁻¹': (x) => {
    if (x === 0) throw new CalcError('División por cero');
    return 1 / x;
  },
};

function applyBinary(op, a, b) {
  switch (op) {
    case '+': return a + b;
    case '−': return a - b;
    case '×': return a * b;
    case '÷':
      if (b === 0) throw new CalcError('División por cero');
      return a / b;
    case '^': return Math.pow(a, b);
    default: throw new CalcError('Operador desconocido');
  }
}

/** Saca del final lo que todavía no forma una expresión completa. */
function completeTokens(tokens) {
  const out = tokens.slice();
  while (out.length && ['op', 'neg', 'lp', 'func'].includes(out[out.length - 1].t)) out.pop();
  const missing = openParens(out);
  for (let i = 0; i < missing; i++) out.push({ t: 'rp' });
  return out;
}

function toRPN(tokens) {
  const output = [];
  const stack = [];
  for (const tk of tokens) {
    switch (tk.t) {
      case 'num':
        output.push({ t: 'val', v: Number(tk.v) });
        break;
      case 'const':
        output.push({ t: 'val', v: CONSTS[tk.v] });
        break;
      case 'post':
        output.push(tk); // los postfijos ligan más fuerte que todo
        break;
      case 'func':
      case 'lp':
        stack.push(tk);
        break;
      case 'neg':
        stack.push(tk);
        break;
      case 'op': {
        const p = PREC[tk.v];
        while (stack.length) {
          const top = stack[stack.length - 1];
          if (top.t !== 'op' && top.t !== 'neg') break;
          const tp = PREC[top.t === 'neg' ? 'neg' : top.v];
          if (tp > p || (tp === p && !RIGHT_ASSOC.has(tk.v))) output.push(stack.pop());
          else break;
        }
        stack.push(tk);
        break;
      }
      case 'rp': {
        while (stack.length && stack[stack.length - 1].t !== 'lp' && stack[stack.length - 1].t !== 'func') {
          output.push(stack.pop());
        }
        if (!stack.length) throw new CalcError('Paréntesis sin abrir');
        const opener = stack.pop();
        if (opener.t === 'func') output.push(opener);
        break;
      }
      default:
        break;
    }
  }
  while (stack.length) {
    const tk = stack.pop();
    if (tk.t === 'lp' || tk.t === 'func') throw new CalcError('Paréntesis sin cerrar');
    output.push(tk);
  }
  return output;
}

function evalRPN(rpn) {
  const st = [];
  const pop = () => {
    if (!st.length) throw new CalcError('Expresión incompleta');
    return st.pop();
  };
  for (const tk of rpn) {
    if (tk.t === 'val') st.push(tk.v);
    else if (tk.t === 'neg') st.push(-pop());
    else if (tk.t === 'post') st.push(POSTFIX[tk.v](pop()));
    else if (tk.t === 'func') st.push(FUNCS[tk.v](pop()));
    else if (tk.t === 'op') {
      const b = pop();
      const a = pop();
      st.push(applyBinary(tk.v, a, b));
    }
  }
  if (st.length !== 1) throw new CalcError('Expresión incompleta');
  const r = st[0];
  if (!Number.isFinite(r)) throw new CalcError('Resultado fuera de rango');
  return r;
}

const evaluate = (tokens) => evalRPN(toRPN(tokens));

/* ------------------------------------------------------------------ */
/* Formato (es-AR: punto de miles, coma decimal)                       */
/* ------------------------------------------------------------------ */

const intFmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

function formatTyping(v) {
  if (/e/i.test(v)) return formatResult(Number(v));
  const neg = v.startsWith('-');
  const [int, dec] = v.replace('-', '').split('.');
  const intStr = intFmt.format(Number(int || '0'));
  return `${neg ? '−' : ''}${intStr}${dec !== undefined ? `,${dec}` : ''}`;
}

function formatResult(n) {
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) {
    const [mant, exp] = n.toExponential(6).split('e');
    const m = mant.replace(/\.?0+$/, '').replace('.', ',');
    return `${m}e${Number(exp)}`.replace(/-/g, '−');
  }
  const clean = Number(n.toPrecision(12));
  return clean.toLocaleString('es-AR', { maximumFractionDigits: 10 }).replace('-', '−');
}

const FUNC_LABEL = { sqrt: '√', sin: 'sin', cos: 'cos', tan: 'tan', ln: 'ln', log: 'log' };

function tokenToHTML(tk) {
  switch (tk.t) {
    case 'num': return `<span class="tk-num">${formatTyping(tk.v)}</span>`;
    case 'op': return `<span class="tk-op">${tk.v}</span>`;
    case 'neg': return '<span class="tk-neg">−</span>';
    case 'lp': return '<span class="tk-paren">(</span>';
    case 'rp': return '<span class="tk-paren">)</span>';
    case 'func': return `<span class="tk-fn">${FUNC_LABEL[tk.v]}</span><span class="tk-paren">(</span>`;
    case 'const': return `<span class="tk-const">${tk.v}</span>`;
    case 'post': return `<span class="tk-post">${tk.v}</span>`;
    default: return '';
  }
}

function tokensToText(tokens) {
  return tokens
    .map((tk) => {
      switch (tk.t) {
        case 'num': return formatTyping(tk.v);
        case 'op': return ` ${tk.v} `;
        case 'neg': return '−';
        case 'lp': return '(';
        case 'rp': return ')';
        case 'func': return `${FUNC_LABEL[tk.v]}(`;
        default: return tk.v;
      }
    })
    .join('')
    .trim();
}

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */

function fitText(el, text) {
  const len = text.length;
  const size = len <= 9 ? 52 : len <= 12 ? 42 : len <= 16 ? 34 : len <= 22 ? 26 : 22;
  el.style.setProperty('--size', `${size}px`);
}

function render() {
  if (state.justEvaluated) {
    els.expr.textContent = `${state.lastExpr} =`;
    const txt = formatResult(state.ans);
    els.result.textContent = txt;
    fitText(els.result, txt);
    els.preview.innerHTML = '&nbsp;';
  } else {
    els.expr.innerHTML = '&nbsp;';
    if (!state.tokens.length) {
      els.result.textContent = '0';
      fitText(els.result, '0');
    } else {
      const ghost = '<span class="tk-ghost">)</span>'.repeat(Math.max(openParens(), 0));
      els.result.innerHTML = state.tokens.map(tokenToHTML).join('') + ghost;
      fitText(els.result, els.result.textContent);
    }
    renderPreview();
  }
  els.result.scrollLeft = els.result.scrollWidth;
  els.result.classList.toggle('is-ans', state.justEvaluated);
}

function renderPreview() {
  const isTrivial = state.tokens.length <= 1 && (!last() || last().t === 'num');
  if (isTrivial) {
    els.preview.innerHTML = '&nbsp;';
    return;
  }
  try {
    const value = evaluate(completeTokens(state.tokens));
    els.preview.textContent = `= ${formatResult(value)}`;
  } catch {
    els.preview.innerHTML = '&nbsp;';
  }
}

/* ------------------------------------------------------------------ */
/* Igual, historial y memoria                                          */
/* ------------------------------------------------------------------ */

function equals() {
  if (state.justEvaluated || !state.tokens.length) return;
  const complete = completeTokens(state.tokens);
  if (!complete.length) return;
  try {
    const value = evaluate(complete);
    state.lastExpr = tokensToText(complete);
    state.ans = value;
    state.justEvaluated = true;
    state.tokens = [];
    addHistory(state.lastExpr, value);
    render();
    els.result.classList.remove('pop');
    void els.result.offsetWidth; // reinicia la animación
    els.result.classList.add('pop');
  } catch (err) {
    els.preview.textContent = err instanceof CalcError ? err.message : 'Error';
    els.preview.classList.add('is-error');
    els.display.classList.remove('shake');
    void els.display.offsetWidth;
    els.display.classList.add('shake');
    setTimeout(() => els.preview.classList.remove('is-error'), 1600);
  }
}

/** Valor "actual": el resultado o lo que da la expresión en curso. */
function currentValue() {
  if (state.justEvaluated) return state.ans;
  if (!state.tokens.length) return 0;
  return evaluate(completeTokens(state.tokens));
}

function addHistory(expr, value) {
  state.history.unshift({ expr, value, at: Date.now() });
  state.history = state.history.slice(0, MAX_HISTORY);
  store.set('history', state.history);
  renderHistory(true);
}

const timeFmt = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' });

function renderHistory(animateFirst = false) {
  els.historyList.innerHTML = '';
  els.historyEmpty.hidden = state.history.length > 0;
  state.history.forEach((item, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.className = 'history__item';
    if (i === 0 && animateFirst) btn.classList.add('is-new');
    btn.title = 'Usar este resultado';

    const expr = document.createElement('span');
    expr.className = 'history__expr';
    expr.textContent = `${item.expr} =`;

    const res = document.createElement('span');
    res.className = 'history__res';
    res.textContent = formatResult(item.value);

    const time = document.createElement('span');
    time.className = 'history__time';
    time.textContent = timeFmt.format(item.at);

    btn.append(time, expr, res);
    btn.addEventListener('click', () => {
      insertNumber(item.value);
      render();
      closeHistory();
    });
    li.appendChild(btn);
    els.historyList.appendChild(li);
  });
}

function memory(action) {
  try {
    if (action === 'mc') {
      state.memory = null;
      toast('Memoria borrada');
    } else if (action === 'mr') {
      if (state.memory === null) return toast('La memoria está vacía');
      insertNumber(state.memory);
    } else {
      const v = currentValue();
      const sign = action === 'mplus' ? 1 : -1;
      state.memory = (state.memory ?? 0) + sign * v;
      toast(`M = ${formatResult(state.memory)}`);
    }
  } catch {
    toast('Completá la expresión primero');
  }
  store.set('memory', state.memory);
  els.memChip.hidden = state.memory === null;
}

/* ------------------------------------------------------------------ */
/* UI: modo, tema, ángulo, historial, toast                            */
/* ------------------------------------------------------------------ */

function setMode(mode) {
  state.mode = mode;
  store.set('mode', mode);
  els.segmented.dataset.mode = mode;
  els.sciWrap.classList.toggle('is-open', mode === 'sci');
  document.querySelectorAll('.segmented__btn').forEach((b) => {
    const on = b.dataset.mode === mode;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', String(on));
  });
  document.querySelectorAll('.key--sci').forEach((k) => (k.tabIndex = mode === 'sci' ? 0 : -1));
}

function setTheme(theme) {
  state.theme = theme;
  store.set('theme', theme);
  document.body.dataset.theme = theme;
  document.querySelectorAll('.theme-dot').forEach((d) =>
    d.setAttribute('aria-checked', String(d.dataset.themePick === theme)),
  );
}

function setAngle(angle) {
  state.angle = angle;
  store.set('angle', angle);
  els.angleChip.textContent = angle.toUpperCase();
  els.angleKey.textContent = angle === 'deg' ? 'RAD' : 'DEG';
  els.angleKey.setAttribute('aria-label', `Cambiar a ${angle === 'deg' ? 'radianes' : 'grados'}`);
}

function openHistory() {
  els.history.classList.add('is-open');
  els.scrim.hidden = false;
  els.historyToggle.setAttribute('aria-expanded', 'true');
}

function closeHistory() {
  els.history.classList.remove('is-open');
  els.scrim.hidden = true;
  els.historyToggle.setAttribute('aria-expanded', 'false');
}

let toastTimer;
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 1800);
}
const flash = toast;

async function copyResult() {
  let text;
  try {
    text = formatResult(currentValue());
  } catch {
    return toast('Nada para copiar todavía');
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copiado: ${text}`);
  } catch {
    toast('No se pudo copiar');
  }
}

/* ------------------------------------------------------------------ */
/* Despacho de acciones                                                */
/* ------------------------------------------------------------------ */

function dispatch(action, value) {
  switch (action) {
    case 'digit': inputDigit(value); break;
    case 'decimal': inputDecimal(); break;
    case 'op': inputOperator(value); break;
    case 'negate': negate(); break;
    case 'lparen': inputLParen(); break;
    case 'rparen': inputRParen(); break;
    case 'func': inputFunc(value); break;
    case 'const': inputConst(value); break;
    case 'postfix': inputPostfix(value); break;
    case 'backspace': backspace(); break;
    case 'clear': clearAll(); break;
    case 'equals': return equals();
    case 'angle': setAngle(state.angle === 'deg' ? 'rad' : 'deg'); break;
    case 'mc': case 'mr': case 'mplus': case 'mminus': memory(action); break;
    default: return;
  }
  render();
}

document.querySelectorAll('[data-action]').forEach((btn) => {
  btn.addEventListener('click', () => dispatch(btn.dataset.action, btn.dataset.value));
});

// Efecto "ripple" al tocar una tecla
document.querySelectorAll('.key').forEach((key) => {
  key.addEventListener('pointerdown', (e) => {
    const rect = key.getBoundingClientRect();
    const r = document.createElement('span');
    r.className = 'ripple';
    r.style.left = `${e.clientX - rect.left}px`;
    r.style.top = `${e.clientY - rect.top}px`;
    key.appendChild(r);
    r.addEventListener('animationend', () => r.remove());
  });
});

document.querySelectorAll('.segmented__btn').forEach((b) =>
  b.addEventListener('click', () => setMode(b.dataset.mode)),
);
document.querySelectorAll('.theme-dot').forEach((d) =>
  d.addEventListener('click', () => setTheme(d.dataset.themePick)),
);
$('#copyBtn').addEventListener('click', copyResult);
$('#clearHistory').addEventListener('click', () => {
  state.history = [];
  store.set('history', []);
  renderHistory();
  toast('Historial borrado');
});
els.historyToggle.addEventListener('click', () =>
  els.history.classList.contains('is-open') ? closeHistory() : openHistory(),
);
$('#historyClose').addEventListener('click', closeHistory);
els.scrim.addEventListener('click', closeHistory);

/* ------------------------------------------------------------------ */
/* Teclado físico                                                      */
/* ------------------------------------------------------------------ */

const KEYMAP = {
  '+': ['op', '+'], '-': ['op', '−'], '*': ['op', '×'], x: ['op', '×'], '/': ['op', '÷'], '^': ['op', '^'],
  '.': ['decimal'], ',': ['decimal'],
  '(': ['lparen'], ')': ['rparen'],
  '%': ['postfix', '%'], '!': ['postfix', '!'],
  Enter: ['equals'], '=': ['equals'],
  Backspace: ['backspace'], Escape: ['clear'], Delete: ['clear'],
  p: ['const', 'π'], e: ['const', 'e'],
  s: ['func', 'sin'], c: ['func', 'cos'], t: ['func', 'tan'], l: ['func', 'ln'], r: ['func', 'sqrt'],
};

function pressVisual(key) {
  const btn = document.querySelector(`[data-key="${CSS.escape(key)}"]`);
  if (!btn) return;
  btn.classList.add('is-pressed');
  setTimeout(() => btn.classList.remove('is-pressed'), 130);
}

window.addEventListener('keydown', (e) => {
  if (e.target instanceof Element && e.target.closest('input, textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
    if (!window.getSelection().toString()) {
      e.preventDefault();
      copyResult();
    }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'h') return els.history.classList.contains('is-open') ? closeHistory() : openHistory();

  if (e.key >= '0' && e.key <= '9') {
    e.preventDefault();
    pressVisual(e.key);
    return dispatch('digit', e.key);
  }
  const mapped = KEYMAP[e.key];
  if (!mapped) return;
  e.preventDefault();
  const visualKey = { x: '*', ',': '.', '=': 'Enter', Delete: 'Escape' }[e.key] ?? e.key;
  pressVisual(visualKey);
  dispatch(mapped[0], mapped[1]);
});

/* ------------------------------------------------------------------ */
/* Init                                                                */
/* ------------------------------------------------------------------ */

setTheme(state.theme);
setMode(state.mode);
setAngle(state.angle);
els.memChip.hidden = state.memory === null;
renderHistory();
render();
