const DISTRIBUTION = {
  A: { count: 9, score: 1 },
  B: { count: 2, score: 3 },
  C: { count: 2, score: 3 },
  D: { count: 3, score: 2 },
  E: { count: 15, score: 1 },
  F: { count: 2, score: 4 },
  G: { count: 2, score: 2 },
  H: { count: 2, score: 4 },
  I: { count: 8, score: 1 },
  J: { count: 1, score: 8 },
  K: { count: 1, score: 10 },
  L: { count: 5, score: 1 },
  M: { count: 3, score: 2 },
  N: { count: 6, score: 1 },
  O: { count: 6, score: 1 },
  P: { count: 2, score: 3 },
  Q: { count: 1, score: 8 },
  R: { count: 6, score: 1 },
  S: { count: 6, score: 1 },
  T: { count: 6, score: 1 },
  U: { count: 6, score: 1 },
  V: { count: 2, score: 4 },
  W: { count: 1, score: 10 },
  X: { count: 1, score: 10 },
  Y: { count: 1, score: 10 },
  Z: { count: 1, score: 10 },
  "?": { count: 2, score: 0 },
};

function letterScore(letter, isBlank = false) {
  if (isBlank || letter === "?") return 0;
  const entry = DISTRIBUTION[String(letter).toUpperCase()];
  return entry ? entry.score : 0;
}

function createBag() {
  const bag = [];
  let id = 0;
  for (const [letter, { count }] of Object.entries(DISTRIBUTION)) {
    for (let i = 0; i < count; i += 1) {
      id += 1;
      bag.push({
        id: `t${id}`,
        letter,
        blank: letter === "?",
      });
    }
  }
  return shuffle(bag);
}

function shuffle(array) {
  const copy = array.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function rackValue(rack) {
  return rack.reduce((sum, tile) => sum + letterScore(tile.letter, tile.blank), 0);
}

module.exports = {
  DISTRIBUTION,
  letterScore,
  createBag,
  shuffle,
  rackValue,
};
