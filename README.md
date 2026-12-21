# Modelo 7 — Calculadora científica

Calculadora web en HTML, CSS y JavaScript puro (sin frameworks, sin build, sin `eval()`).
Interfaz de vidrio esmerilado sobre un fondo animado, con tres temas de color,
modo científico desplegable e historial persistente.

**Demo:** https://lujan55.github.io/calculadora/

## Funcionalidades

- **Parser de expresiones propio**: tokenizador + algoritmo *shunting-yard* → notación polaca inversa → evaluación con pila. Respeta precedencia (`2 + 3 × 4 = 14`), asociatividad a derecha de la potencia (`2^3^2 = 512`) y menos unario (`−2² = −4`).
- **Modo científico**: paréntesis, `x²`, `xʸ`, `√`, `sin/cos/tan` (en grados o radianes), `ln`, `log`, `π`, `e`, `x!`, `1/x`.
- **Vista previa en vivo** del resultado mientras escribís, y cierre automático de paréntesis (se muestran "fantasma").
- **Multiplicación implícita**: `2π`, `3(4+1)`.
- **Resaltado de sintaxis** en el display (operadores, funciones y constantes en colores distintos).
- **Memoria** `MC / MR / M+ / M−`.
- **Historial persistente** (localStorage) con hora; tocar una entrada reutiliza el resultado.
- **Temas** Aurora / Sunset / Mint: todo el sistema de color se deriva de dos variables CSS.
- **Errores descriptivos** ("División por cero", "Raíz de un negativo"…) con animación de sacudida.
- **Teclado completo**: números, `+ - * / ^ ( ) % !`, `Enter`, `Backspace`, `Esc`, `Ctrl+C` copia el resultado, `H` abre el historial. Las teclas en pantalla se animan al usar el teclado físico.
- **Formato local es-AR** (punto de miles, coma decimal) y redondeo a 12 cifras significativas (`0,1 + 0,2 = 0,3`).
- **Responsive y accesible**: en mobile el historial es un panel deslizable; `aria-live` en el display, foco visible, `prefers-reduced-motion`.

## Estructura

```
calculadora/
├── index.html    # Marcado semántico
├── style.css     # Tokens de diseño, temas, vidrio, animaciones
├── script.js     # Estado, parser, evaluador, historial, memoria
└── README.md
```

## Cómo funciona

1. Cada tecla agrega un token (`num`, `op`, `neg`, `lp`, `rp`, `func`, `const`, `post`) a `state.tokens`, con reglas que evitan expresiones inválidas (no hay dos operadores seguidos, un `)` solo cierra si hay uno abierto, etc.).
2. Para calcular, `completeTokens()` descarta lo que quedó colgado al final y cierra paréntesis.
3. `toRPN()` aplica shunting-yard y `evalRPN()` resuelve la pila. Las funciones lanzan `CalcError` con un mensaje legible cuando el dominio no es válido.
4. `render()` pinta el display a partir del estado; nunca se lee el DOM para calcular.
