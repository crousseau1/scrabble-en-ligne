const { SIZE, CENTER, inBounds, isBoardEmpty, neighborsOccupied, extractRun } = require("./board");
const { analyzePlay } = require("./game");

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

function uniqueRackKeys(rack) {
  const seen = new Set();
  const tiles = [];
  for (const tile of rack) {
    const key = tile.blank ? "?" : tile.letter;
    if (seen.has(key)) continue;
    seen.add(key);
    tiles.push(tile);
  }
  return tiles;
}

function existingPrefix(board, row, col, dr, dc) {
  const letters = [];
  let r = row - dr;
  let c = col - dc;
  while (inBounds(r, c) && board[r][c]) {
    letters.push(board[r][c].letter);
    r -= dr;
    c -= dc;
  }
  return letters.reverse().join("");
}

function perpendicularWord(board, row, col, letter, dr, dc) {
  const pdr = dc;
  const pdc = dr;
  const fake = { letter, blank: false, fresh: true };
  const saved = board[row][col];
  board[row][col] = fake;
  const run = extractRun(board, row, col, pdr, pdc);
  board[row][col] = saved;
  return run.map((cell) => cell.letter).join("");
}

function generateMoves(game) {
  const { board, dict } = game;
  const player = game.currentPlayer();
  const rack = player.rack;
  const first = isBoardEmpty(board);
  const moves = [];
  const started = Date.now();
  const dirs = [
    { dr: 0, dc: 1 },
    { dr: 1, dc: 0 },
  ];
  const timedOut = () => Date.now() - started > 750 && moves.length > 0;

  function commit(placed) {
    if (!placed.length) return;
    const placements = placed.map((p) => ({
      row: p.row,
      col: p.col,
      letter: p.letter,
      blank: p.tile.blank,
    }));
    const result = analyzePlay(board, placements, dict);
    if (!result.ok) return;
    moves.push({
      score: result.score,
      words: result.words,
      placements: placed.map((p) => ({
        row: p.row,
        col: p.col,
        tileId: p.tile.id,
        blankLetter: p.tile.blank ? p.letter : undefined,
      })),
    });
  }

  function visit(row, col, dr, dc, word, remaining, placed, connected) {
    if (timedOut()) return;
    if (!inBounds(row, col)) {
      commit(placed);
      return;
    }
    const cell = board[row][col];
    if (cell) {
      const next = word + cell.letter;
      if (!dict.hasPrefix(next)) return;
      visit(row + dr, col + dc, dr, dc, next, remaining, placed, true);
      return;
    }

    if (placed.length) commit(placed);
    if (!remaining.length || timedOut()) return;

    for (const tile of uniqueRackKeys(remaining)) {
      const letters = tile.blank ? ALPHABET : [tile.letter];
      for (const letter of letters) {
        const next = word + letter;
        if (!dict.hasPrefix(next)) continue;
        const cross = perpendicularWord(board, row, col, letter, dr, dc);
        if (cross.length > 1 && !dict.has(cross)) continue;
        const nextConnected =
          connected ||
          cross.length > 1 ||
          neighborsOccupied(board, row, col) ||
          (first && row === CENTER && col === CENTER);
        const nextRack = remaining.filter((t) => t.id !== tile.id);
        visit(
          row + dr,
          col + dc,
          dr,
          dc,
          next,
          nextRack,
          placed.concat({ row, col, tile, letter }),
          nextConnected,
        );
      }
    }
  }

  for (const { dr, dc } of dirs) {
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        if (board[row][col]) continue;
        if (first && !(row === CENTER && col === CENTER)) continue;
        if (timedOut()) return moves.sort((a, b) => b.score - a.score);
        const prefix = existingPrefix(board, row, col, dr, dc);
        if (prefix && !dict.hasPrefix(prefix)) continue;
        const connected = prefix.length > 0;
        visit(row, col, dr, dc, prefix, rack, [], connected);
      }
    }
  }

  moves.sort((a, b) => b.score - a.score);
  return moves;
}

function pickBotAction(game) {
  const moves = generateMoves(game);
  if (moves.length) return { type: "place", ...moves[0] };
  const player = game.currentPlayer();
  if (game.bag.length >= 7 && player.rack.length) {
    const count = Math.min(player.rack.length, 1 + Math.floor(Math.random() * 3));
    return { type: "exchange", tileIds: player.rack.slice(0, count).map((t) => t.id) };
  }
  return { type: "pass" };
}

module.exports = { generateMoves, pickBotAction };
