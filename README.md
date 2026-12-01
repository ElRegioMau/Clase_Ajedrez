# Club de Ajedrez Cuervos — web

Aplicación estática para registrar una partida física, cargar o editar PGN, analizar la posición con Stockfish en el navegador y descargar la partida. No tiene cuentas, base de datos ni guardado automático.

Se publica mediante GitHub Pages desde la rama main de este repositorio. Para probarla localmente basta servir esta carpeta con un servidor HTTP, por ejemplo:

    python -m http.server 8000

Después abre http://localhost:8000.

## Dependencias de navegador

La página carga chess.js desde jsDelivr e incluye Stockfish.js 16 y su WebAssembly bajo la carpeta vendor. El análisis se ejecuta como Web Worker en el equipo del visitante; no se envían posiciones a un servidor propio. El primer uso necesita conexión para descargar chess.js.

## Licencias

- Código de la página: GPL-3.0-or-later.
- chess.js: BSD-2-Clause — https://github.com/jhlywa/chess.js
- Stockfish.js / Stockfish: GPL-3.0-or-later — https://github.com/nmrugg/stockfish.js. El texto de GPLv3 se incluye en vendor/GPL-3.0.txt.
