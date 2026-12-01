import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.0.0-beta.8/+esm';

const PIECES = { w: { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕', k: '♔' }, b: { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' } };
const FILES = ['a','b','c','d','e','f','g','h'];
// Stockfish.js usa este hash para indicarle al Worker anidado dónde está su WebAssembly.
const STOCKFISH_URL = './vendor/stockfish-16.js#stockfish-nnue-16-single.wasm';
const ids = ['board','game-status','turn-badge','move-list','move-counter','game-title','pgn-file','new-game','flip-board','download-pgn','first-move','previous-move','next-move','last-move','analyze','engine-depth','engine-status','engine-eval','principal-variation','evaluation-fill','evaluation-label','toggle-editor','editor-content','pgn-editor','apply-pgn','copy-pgn','promotion-dialog','view-toggle'];
const dom = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
Object.assign(dom, {
  gameStatus: dom['game-status'], turnBadge: dom['turn-badge'], moveList: dom['move-list'],
  moveCounter: dom['move-counter'], gameTitle: dom['game-title'], pgnFile: dom['pgn-file'],
  newGame: dom['new-game'], flipBoard: dom['flip-board'], downloadPgn: dom['download-pgn'],
  firstMove: dom['first-move'], previousMove: dom['previous-move'], nextMove: dom['next-move'],
  lastMove: dom['last-move'], engineDepth: dom['engine-depth'], engineStatus: dom['engine-status'],
  engineEval: dom['engine-eval'], principalVariation: dom['principal-variation'],
  evaluationFill: dom['evaluation-fill'], evaluationLabel: dom['evaluation-label'],
  toggleEditor: dom['toggle-editor'], editorContent: dom['editor-content'], pgnEditor: dom['pgn-editor'],
  applyPgn: dom['apply-pgn'], copyPgn: dom['copy-pgn'], promotionDialog: dom['promotion-dialog'],
  viewToggle: dom['view-toggle']
});
let game = new Chess(), history = [], cursor = 0, selectedSquare = null, flipped = false, engine = null, lastMove = null;

function resetGame(nextGame = new Chess()) {
  game = nextGame; history = game.history({ verbose: true }); cursor = history.length;
  selectedSquare = null; lastMove = history.at(-1) ?? null; updateEditor(); render(); resetEngineDisplay();
}
function boardAtCursor() {
  const preview = new Chess();
  history.slice(0, cursor).forEach((move) => preview.move(move.san));
  return preview;
}
function squareName(row, col) {
  const files = flipped ? [...FILES].reverse() : FILES;
  const ranks = flipped ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1];
  return files[col] + ranks[row];
}
function render() {
  const view = boardAtCursor();
  dom.board.replaceChildren();
  for (let row = 0; row < 8; row += 1) for (let col = 0; col < 8; col += 1) {
    const square = squareName(row, col), piece = view.get(square);
    const cell = document.createElement('button');
    const isLight = (FILES.indexOf(square[0]) + Number(square[1])) % 2 === 1;
    cell.className = 'square ' + (isLight ? 'light' : 'dark');
    cell.type = 'button'; cell.dataset.square = square; cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', square + (piece ? ', ' + (piece.color === 'w' ? 'blanca ' : 'negra ') + piece.type : ', vacía'));
    if (piece) {
      const pieceGlyph = document.createElement('span');
      pieceGlyph.className = 'piece ' + (piece.color === 'w' ? 'white-piece' : 'black-piece');
      pieceGlyph.textContent = PIECES[piece.color][piece.type];
      pieceGlyph.setAttribute('aria-hidden', 'true');
      cell.append(pieceGlyph);
    }
    if (selectedSquare === square) cell.classList.add('selected');
    if (lastMove && cursor === history.length && (lastMove.from === square || lastMove.to === square)) cell.classList.add('last-move');
    if (row === 7) { cell.classList.add('file-label'); cell.dataset.file = square[0]; }
    if (col === 0) { cell.classList.add('rank-label'); cell.dataset.rank = square[1]; }
    cell.addEventListener('click', () => chooseSquare(square)); dom.board.append(cell);
  }
  renderMoves();
  const isWhite = view.turn() === 'w';
  dom.turnBadge.textContent = isWhite ? 'Blancas' : 'Negras';
  if (view.isCheckmate()) dom.gameStatus.textContent = 'Jaque mate. Ganan las ' + (isWhite ? 'negras.' : 'blancas.');
  else if (view.isDraw()) dom.gameStatus.textContent = 'Partida terminada en tablas.';
  else if (view.isCheck()) dom.gameStatus.textContent = 'Jaque: turno de las ' + (isWhite ? 'blancas.' : 'negras.');
  else dom.gameStatus.textContent = 'Turno de las ' + (isWhite ? 'blancas. ' : 'negras. ') + (cursor < history.length ? 'Estás revisando una jugada anterior.' : 'Selecciona una pieza y después su destino.');
}
function renderMoves() {
  dom.moveList.replaceChildren();
  for (let index = 0; index < history.length; index += 2) {
    const moveNo = Math.floor(index / 2) + 1;
    [0, 1].forEach((offset) => {
      const itemIndex = index + offset;
      if (!history[itemIndex]) return;
      const item = document.createElement('li');
      item.innerHTML = (offset === 0 ? '<span class="move-number">' + moveNo + '.</span>' : '') + history[itemIndex].san;
      if (cursor === itemIndex + 1) item.classList.add('active');
      item.addEventListener('click', () => { cursor = itemIndex + 1; selectedSquare = null; render(); resetEngineDisplay(); });
      dom.moveList.append(item);
    });
  }
  dom.moveCounter.textContent = history.length + (history.length === 1 ? ' jugada' : ' jugadas');
}
async function chooseSquare(square) {
  if (cursor !== history.length) { cursor = history.length; selectedSquare = null; render(); }
  const piece = game.get(square);
  if (!selectedSquare) { if (piece && piece.color === game.turn()) { selectedSquare = square; render(); } return; }
  if (selectedSquare === square) { selectedSquare = null; render(); return; }
  if (piece && piece.color === game.turn()) { selectedSquare = square; render(); return; }
  const origin = game.get(selectedSquare);
  const promotion = origin && origin.type === 'p' && (square[1] === '1' || square[1] === '8') ? await requestPromotion() : 'q';
  if (!promotion) return;
  try {
    const move = game.move({ from: selectedSquare, to: square, promotion });
    if (move) { history = game.history({ verbose: true }); cursor = history.length; lastMove = move; selectedSquare = null; updateEditor(); render(); resetEngineDisplay(); }
  } catch { dom.gameStatus.textContent = 'Ese movimiento no es legal.'; selectedSquare = null; render(); }
}
function requestPromotion() {
  return new Promise((resolve) => { dom.promotionDialog.showModal(); dom.promotionDialog.addEventListener('close', () => resolve(dom.promotionDialog.returnValue || null), { once: true }); });
}
function updateEditor() { dom.pgnEditor.value = game.pgn({ maxWidth: 88, newline: '\n' }); }
function resetEngineDisplay() {
  dom.engineEval.textContent = 'Evaluación: —'; dom.principalVariation.textContent = 'Haz clic en «Analizar posición» para obtener la mejor continuación.';
  dom.evaluationFill.style.height = '50%'; dom.evaluationLabel.textContent = '0.00';
}
function setCursor(value) { cursor = Math.max(0, Math.min(history.length, value)); selectedSquare = null; render(); resetEngineDisplay(); }
function engineMoveToSan(fen, moves) {
  const temp = new Chess(fen), san = [];
  moves.forEach((uci) => { try { const next = temp.move({ from: uci.slice(0,2), to: uci.slice(2,4), promotion: uci[4] || 'q' }); if (next) san.push(next.san); } catch {} });
  return san.join(' ');
}
function ensureEngine() {
  if (engine) return engine;
  dom.engineStatus.textContent = 'Cargando…'; engine = new Worker(STOCKFISH_URL);
  engine.postMessage('uci'); engine.postMessage('isready'); return engine;
}
function analyze() {
  const view = boardAtCursor(), worker = ensureEngine(), depth = Number(dom.engineDepth.value), fen = view.fen();
  dom.engineStatus.textContent = 'Calculando…'; dom.principalVariation.textContent = 'Stockfish está calculando la mejor continuación…';
  worker.onmessage = (event) => {
    const result = String(event.data).match(/^info .*?depth (\d+).*?score (cp|mate) (-?\d+).*? pv (.+)$/);
    if (!result || Number(result[1]) < depth) return;
    const kind = result[2], score = Number(result[3]), pv = result[4];
    const normalized = kind === 'mate' ? (score > 0 ? 99 : -99) : score / 100;
    const display = kind === 'mate' ? '#' + score : (normalized > 0 ? '+' : '') + normalized.toFixed(2);
    dom.engineEval.textContent = 'Evaluación: ' + display; dom.evaluationLabel.textContent = display;
    dom.evaluationFill.style.height = Math.max(6, Math.min(94, 50 + normalized * 7)) + '%';
    dom.principalVariation.textContent = engineMoveToSan(fen, pv.trim().split(/\s+/));
    dom.engineStatus.textContent = 'Profundidad ' + result[1];
  };
  worker.postMessage('stop'); worker.postMessage('position fen ' + fen); worker.postMessage('go depth ' + depth);
}
function newGame() { resetGame(); dom.gameTitle.textContent = 'Nueva partida'; }
function loadPgn(text, title = 'Partida cargada') {
  try { const loaded = new Chess(); loaded.loadPgn(text); resetGame(loaded); dom.gameTitle.textContent = title; dom.gameStatus.textContent = 'PGN cargado correctamente.'; }
  catch (error) { dom.gameStatus.textContent = 'No se pudo leer el PGN: ' + error.message; }
}
dom.pgnFile.addEventListener('change', async (event) => { const file = event.target.files[0]; if (file) loadPgn(await file.text(), file.name.replace(/\.pgn$/i, '')); event.target.value = ''; });
dom.newGame.addEventListener('click', newGame);
dom.flipBoard.addEventListener('click', () => { flipped = !flipped; render(); });
dom.downloadPgn.addEventListener('click', () => {
  const blob = new Blob([game.pgn({ maxWidth: 88, newline: '\n' })], { type: 'application/x-chess-pgn;charset=utf-8' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'partida-cuervos.pgn'; link.click(); URL.revokeObjectURL(link.href);
});
dom.firstMove.addEventListener('click', () => setCursor(0));
dom.previousMove.addEventListener('click', () => setCursor(cursor - 1));
dom.nextMove.addEventListener('click', () => setCursor(cursor + 1));
dom.lastMove.addEventListener('click', () => setCursor(history.length));
dom.analyze.addEventListener('click', analyze);
dom.toggleEditor.addEventListener('click', () => { const hidden = dom.editorContent.hidden; dom.editorContent.hidden = !hidden; dom.toggleEditor.textContent = hidden ? 'Cerrar editor' : 'Abrir editor'; if (hidden) updateEditor(); });
dom.applyPgn.addEventListener('click', () => loadPgn(dom.pgnEditor.value, 'PGN editado'));
dom.copyPgn.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(dom.pgnEditor.value); dom.copyPgn.textContent = 'Copiado'; setTimeout(() => { dom.copyPgn.textContent = 'Copiar'; }, 1200); }
  catch { dom.gameStatus.textContent = 'No se pudo copiar. Selecciona el texto manualmente.'; }
});
dom.viewToggle.addEventListener('click', () => {
  const isMobile = document.body.dataset.layout === 'mobile';
  document.body.dataset.layout = isMobile ? 'desktop' : 'mobile';
  dom.viewToggle.textContent = isMobile ? 'Usar versión móvil' : 'Usar versión PC';
});
render(); updateEditor();
