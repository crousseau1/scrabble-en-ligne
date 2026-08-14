const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function loadWords() {
  const gz = path.join(__dirname, "..", "data", "words-fr.txt.gz");
  const txt = path.join(__dirname, "..", "data", "words-fr.txt");
  let raw;
  if (fs.existsSync(gz)) {
    raw = zlib.gunzipSync(fs.readFileSync(gz)).toString("utf8");
  } else if (fs.existsSync(txt)) {
    raw = fs.readFileSync(txt, "utf8");
  } else {
    throw new Error("Dictionnaire introuvable. Lancez npm run prepare-dict");
  }
  return raw.split(/\r?\n/).map((w) => w.trim().toUpperCase()).filter(Boolean);
}

function buildTrie(words) {
  const root = {};
  for (const word of words) {
    let node = root;
    for (const ch of word) {
      node = node[ch] || (node[ch] = {});
    }
    node.$ = true;
  }
  return root;
}

function createDictionary() {
  const words = loadWords();
  const set = new Set(words);
  const trie = buildTrie(words);

  function has(word) {
    return set.has(String(word).toUpperCase());
  }

  function hasPrefix(prefix) {
    let node = trie;
    for (const ch of String(prefix).toUpperCase()) {
      node = node[ch];
      if (!node) return false;
    }
    return true;
  }

  return {
    size: set.size,
    has,
    hasPrefix,
    trie,
  };
}

module.exports = { createDictionary };
