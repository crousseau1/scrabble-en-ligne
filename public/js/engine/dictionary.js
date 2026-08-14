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

export async function createDictionary() {
  const res = await fetch("data/words-fr.txt.gz");
  if (!res.ok) throw new Error("Dictionnaire introuvable");
  const stream = res.body.pipeThrough(new DecompressionStream("gzip"));
  const raw = await new Response(stream).text();
  const words = raw.split(/\r?\n/).map((w) => w.trim().toUpperCase()).filter(Boolean);
  const set = new Set(words);
  const trie = buildTrie(words);

  return {
    size: set.size,
    has(word) {
      return set.has(String(word).toUpperCase());
    },
    hasPrefix(prefix) {
      let node = trie;
      for (const ch of String(prefix).toUpperCase()) {
        node = node[ch];
        if (!node) return false;
      }
      return true;
    },
  };
}
