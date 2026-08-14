const SIZE = 15;
const CENTER = 7;

const TW = [
  [0, 0], [0, 7], [0, 14],
  [7, 0], [7, 14],
  [14, 0], [14, 7], [14, 14],
];
const DW = [
  [1, 1], [2, 2], [3, 3], [4, 4],
  [1, 13], [2, 12], [3, 11], [4, 10],
  [13, 1], [12, 2], [11, 3], [10, 4],
  [13, 13], [12, 12], [11, 11], [10, 10],
  [7, 7],
];
const TL = [
  [1, 5], [1, 9],
  [5, 1], [5, 5], [5, 9], [5, 13],
  [9, 1], [9, 5], [9, 9], [9, 13],
  [13, 5], [13, 9],
];
const DL = [
  [0, 3], [0, 11],
  [2, 6], [2, 8],
  [3, 0], [3, 7], [3, 14],
  [6, 2], [6, 6], [6, 8], [6, 12],
  [7, 3], [7, 11],
  [8, 2], [8, 6], [8, 8], [8, 12],
  [11, 0], [11, 7], [11, 14],
  [12, 6], [12, 8],
  [14, 3], [14, 11],
];

const PREMIUM = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
for (const [r, c] of TW) PREMIUM[r][c] = "TW";
for (const [r, c] of DW) PREMIUM[r][c] = "DW";
for (const [r, c] of TL) PREMIUM[r][c] = "TL";
for (const [r, c] of DL) PREMIUM[r][c] = "DL";

function createEmptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

function inBounds(row, col) {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

function isBoardEmpty(board) {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (board[r][c]) return false;
    }
  }
  return true;
}

function neighborsOccupied(board, row, col) {
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  return dirs.some(([dr, dc]) => inBounds(row + dr, col + dc) && board[row + dr][col + dc]);
}

function extractRun(board, row, col, dr, dc) {
  if (!board[row][col]) return [];
  let r = row;
  let c = col;
  while (inBounds(r - dr, c - dc) && board[r - dr][c - dc]) {
    r -= dr;
    c -= dc;
  }
  const cells = [];
  while (inBounds(r, c) && board[r][c]) {
    cells.push({ row: r, col: c, ...board[r][c], premium: PREMIUM[r][c] });
    r += dr;
    c += dc;
  }
  return cells;
}

module.exports = {
  SIZE,
  CENTER,
  PREMIUM,
  createEmptyBoard,
  inBounds,
  isBoardEmpty,
  neighborsOccupied,
  extractRun,
};
