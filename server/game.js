const { createBag, shuffle, letterScore, rackValue, DISTRIBUTION } = require("./letters");
const {
  SIZE,
  CENTER,
  PREMIUM,
  createEmptyBoard,
  inBounds,
  isBoardEmpty,
  neighborsOccupied,
  extractRun,
} = require("./board");

let tileSeq = 1000;

function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function letterCounts(bag) {
  const counts = {};
  for (const letter of Object.keys(DISTRIBUTION)) counts[letter] = 0;
  for (const tile of bag) {
    const key = tile.blank ? "?" : tile.letter;
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function scoreWord(cells) {
  let letters = 0;
  let wordMul = 1;
  for (const cell of cells) {
    let s = letterScore(cell.letter, cell.blank);
    if (cell.fresh) {
      if (cell.premium === "DL") s *= 2;
      if (cell.premium === "TL") s *= 3;
      if (cell.premium === "DW") wordMul *= 2;
      if (cell.premium === "TW") wordMul *= 3;
    }
    letters += s;
  }
  return letters * wordMul;
}

function analyzePlay(board, placements, dict) {
  if (!placements.length) return { ok: false, error: "Posez au moins une lettre." };

  const seenPos = new Set();
  for (const p of placements) {
    if (!inBounds(p.row, p.col)) return { ok: false, error: "Case hors plateau." };
    if (board[p.row][p.col]) return { ok: false, error: "Cette case est déjà occupée." };
    const key = `${p.row},${p.col}`;
    if (seenPos.has(key)) return { ok: false, error: "Deux tuiles sur la même case." };
    seenPos.add(key);
    if (!/^[A-Z]$/.test(p.letter)) return { ok: false, error: "Lettre invalide." };
  }

  const rows = new Set(placements.map((p) => p.row));
  const cols = new Set(placements.map((p) => p.col));
  if (rows.size > 1 && cols.size > 1) {
    return { ok: false, error: "Les lettres doivent être sur une même ligne ou colonne." };
  }

  const horizontal = rows.size === 1;
  const dr = horizontal ? 0 : 1;
  const dc = horizontal ? 1 : 0;

  const sim = cloneBoard(board);
  for (const p of placements) {
    sim[p.row][p.col] = {
      letter: p.letter,
      blank: Boolean(p.blank),
      fresh: true,
    };
  }

  const sorted = placements.slice().sort((a, b) => (horizontal ? a.col - b.col : a.row - b.row));
  const minR = sorted[0].row;
  const minC = sorted[0].col;
  const maxR = sorted[sorted.length - 1].row;
  const maxC = sorted[sorted.length - 1].col;
  for (let r = minR, c = minC; r <= maxR && c <= maxC; r += dr, c += dc) {
    if (!sim[r][c]) return { ok: false, error: "Le mot ne peut pas avoir de trou." };
  }

  const mainCells = extractRun(sim, sorted[0].row, sorted[0].col, dr, dc);
  const formed = [];
  if (mainCells.length >= 2) {
    formed.push({
      word: mainCells.map((c) => c.letter).join(""),
      cells: mainCells,
    });
  }

  const pdr = horizontal ? 1 : 0;
  const pdc = horizontal ? 0 : 1;
  for (const p of placements) {
    const cross = extractRun(sim, p.row, p.col, pdr, pdc);
    if (cross.length >= 2) {
      formed.push({
        word: cross.map((c) => c.letter).join(""),
        cells: cross,
      });
    }
  }

  const first = isBoardEmpty(board);
  if (first) {
    if (!placements.some((p) => p.row === CENTER && p.col === CENTER)) {
      return { ok: false, error: "Le premier mot doit passer par la case centrale." };
    }
    if (mainCells.length < 2) {
      return { ok: false, error: "Le premier mot doit faire au moins 2 lettres." };
    }
  } else {
    const connected =
      placements.some((p) => neighborsOccupied(board, p.row, p.col)) ||
      mainCells.some((cell) => !cell.fresh);
    if (!connected) {
      return { ok: false, error: "Le mot doit toucher une lettre déjà posée." };
    }
    if (!formed.length) {
      return { ok: false, error: "Aucun mot d'au moins 2 lettres n'est formé." };
    }
  }

  for (const item of formed) {
    if (!dict.has(item.word)) {
      return { ok: false, error: `Le mot « ${item.word} » n'est pas valide.` };
    }
  }

  let score = formed.reduce((sum, item) => sum + scoreWord(item.cells), 0);
  const bingo = placements.length === 7;
  if (bingo) score += 50;

  return {
    ok: true,
    score,
    bingo,
    words: formed.map((item) => item.word),
    board: sim,
  };
}

class Game {
  constructor(players, dict) {
    this.dict = dict;
    this.board = createEmptyBoard();
    this.bag = createBag();
    this.players = players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: Boolean(p.isBot),
      score: 0,
      rack: [],
      connected: true,
    }));
    this.current = Math.floor(Math.random() * this.players.length);
    this.consecutivePasses = 0;
    this.history = [];
    this.over = false;
    this.rankings = null;
    for (const player of this.players) this.draw(player, 7);
  }

  player(id) {
    return this.players.find((p) => p.id === id);
  }

  currentPlayer() {
    return this.players[this.current];
  }

  draw(player, n) {
    const take = Math.min(n, this.bag.length);
    const tiles = this.bag.splice(0, take);
    player.rack.push(...tiles);
    return tiles;
  }

  assertTurn(playerId) {
    if (this.over) return "La partie est terminée.";
    if (this.currentPlayer().id !== playerId) return "Ce n'est pas votre tour.";
    return null;
  }

  place(playerId, placements) {
    const err = this.assertTurn(playerId);
    if (err) return { ok: false, error: err };
    const player = this.player(playerId);
    const used = new Set();
    const resolved = [];

    for (const p of placements) {
      const tile = player.rack.find((t) => t.id === p.tileId);
      if (!tile || used.has(tile.id)) {
        return { ok: false, error: "Tuile absente du chevalet." };
      }
      used.add(tile.id);
      if (tile.blank) {
        const letter = String(p.blankLetter || "").toUpperCase();
        if (!/^[A-Z]$/.test(letter)) {
          return { ok: false, error: "Choisissez une lettre pour le joker." };
        }
        resolved.push({
          row: p.row,
          col: p.col,
          letter,
          blank: true,
          tileId: tile.id,
        });
      } else {
        resolved.push({
          row: p.row,
          col: p.col,
          letter: tile.letter,
          blank: false,
          tileId: tile.id,
        });
      }
    }

    const result = analyzePlay(this.board, resolved, this.dict);
    if (!result.ok) return result;

    for (const cell of result.board.flat()) {
      if (cell) delete cell.fresh;
    }
    this.board = result.board;
    player.rack = player.rack.filter((t) => !used.has(t.id));
    this.draw(player, used.size);
    player.score += result.score;
    this.consecutivePasses = 0;
    this.history.push({
      type: "play",
      playerId,
      name: player.name,
      words: result.words,
      score: result.score,
      bingo: result.bingo,
    });

    if (player.rack.length === 0 && this.bag.length === 0) {
      this.finish(player);
    } else {
      this.nextTurn();
    }
    return { ok: true, score: result.score, words: result.words, bingo: result.bingo };
  }

  pass(playerId, auto = false) {
    const err = this.assertTurn(playerId);
    if (err) return { ok: false, error: err };
    const player = this.player(playerId);
    this.consecutivePasses += 1;
    this.history.push({
      type: auto ? "timeout" : "pass",
      playerId,
      name: player.name,
    });
    if (this.consecutivePasses >= this.players.length * 2) {
      this.finish(null);
    } else {
      this.nextTurn();
    }
    return { ok: true };
  }

  exchange(playerId, tileIds) {
    const err = this.assertTurn(playerId);
    if (err) return { ok: false, error: err };
    if (this.bag.length < 7) {
      return { ok: false, error: "Échange impossible : il reste moins de 7 tuiles dans le sac." };
    }
    const player = this.player(playerId);
    const unique = [...new Set(tileIds)];
    if (!unique.length) return { ok: false, error: "Sélectionnez des tuiles à échanger." };
    const giving = [];
    for (const id of unique) {
      const tile = player.rack.find((t) => t.id === id);
      if (!tile) return { ok: false, error: "Tuile absente du chevalet." };
      giving.push(tile);
    }
    player.rack = player.rack.filter((t) => !unique.includes(t.id));
    this.draw(player, giving.length);
    this.bag.push(...giving);
    this.bag = shuffle(this.bag);
    this.consecutivePasses = 0;
    this.history.push({
      type: "exchange",
      playerId,
      name: player.name,
      count: giving.length,
    });
    this.nextTurn();
    return { ok: true };
  }

  nextTurn() {
    this.current = (this.current + 1) % this.players.length;
  }

  finish(winner) {
    this.over = true;
    if (winner) {
      for (const other of this.players) {
        if (other.id === winner.id) continue;
        const value = rackValue(other.rack);
        other.score -= value;
        winner.score += value;
      }
    } else {
      for (const player of this.players) {
        player.score -= rackValue(player.rack);
      }
    }
    this.rankings = this.players
      .map((p) => ({ id: p.id, name: p.name, score: p.score, isBot: p.isBot }))
      .sort((a, b) => b.score - a.score);
    this.history.push({ type: "end", rankings: this.rankings });
  }

  publicState(viewerId) {
    const unseen = [...this.bag];
    for (const p of this.players) {
      if (p.id !== viewerId) unseen.push(...p.rack);
    }
    return {
      board: this.board,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        rackCount: p.rack.length,
        isBot: p.isBot,
        connected: p.connected,
        isYou: p.id === viewerId,
        rack: p.id === viewerId ? p.rack : undefined,
      })),
      currentPlayerId: this.currentPlayer().id,
      bagCount: this.bag.length,
      remaining: letterCounts(unseen),
      history: this.history.slice(-12),
      over: this.over,
      rankings: this.rankings,
    };
  }
}

function newTileId() {
  tileSeq += 1;
  return `n${tileSeq}`;
}

module.exports = {
  Game,
  analyzePlay,
  cloneBoard,
  newTileId,
};
