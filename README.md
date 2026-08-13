# Modelo 7 — Calculadora

Calculadora web construida con HTML, CSS y JavaScript puro (sin frameworks ni dependencias de build). El diseño está inspirado en las calculadoras electrónicas de los años 70/80 (línea Braun/Dieter Rams): cuerpo tipo instrumento, botones con efecto de tecla física y una "cinta" que guarda el historial de operaciones, como una máquina sumadora.

## Demo

Abrí `index.html` en el navegador. No requiere servidor ni instalación.

## Funcionalidades

- Operaciones básicas: suma, resta, multiplicación y división.
- Porcentaje, cambio de signo y borrado parcial (⌫).
- Encadenamiento de operaciones (`5 + 3 × 2 =`).
- Historial de las últimas 4 operaciones (cinta superior).
- Soporte completo de teclado físico (números, `+ - * /`, `Enter`, `Backspace`, `Escape`, `%`).
- Manejo de errores (por ejemplo, división por cero).
- Diseño responsive y accesible (foco visible, `aria-live` en el display, `prefers-reduced-motion`).

## Estructura del proyecto

```
calculadora/
├── index.html    # Estructura y marcado semántico
├── style.css     # Estilos, tokens de color y tipografía
├── script.js     # Lógica de estado y operaciones
└── README.md
```

## Cómo funciona (resumen técnico)

La lógica vive en un único objeto de estado (`state`) con el valor actual, el valor anterior, el operador pendiente y un flag `overwrite` que decide si el próximo dígito reemplaza la pantalla o se concatena. Cada tecla dispara una función pura que actualiza ese estado y luego llama a `updateDisplay()`.

## Posibles mejoras futuras

- Persistir el historial en `localStorage`.
- Agregar operaciones científicas (raíz, potencia, memoria M+/M-).
- Tests unitarios para `compute()`.

## Autor

Proyecto de portfolio — sentite libre de adaptar el diseño y el código.
