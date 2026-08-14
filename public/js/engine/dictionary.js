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

function parseWords(raw) {
  return raw.split(/\r?\n/).map((w) => w.trim().toUpperCase()).filter(Boolean);
}

async function gunzipBuffer(buf) {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

export async function createDictionary() {
  const url = new URL("../../data/words-fr.bin", import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Dictionnaire introuvable (${res.status})`);
  const buf = await res.arrayBuffer();
  let raw;
  try {
    raw = await gunzipBuffer(buf);
  } catch {
    raw = new TextDecoder().decode(buf);
  }
  const words = parseWords(raw);
  if (words.length < 1000) throw new Error("Dictionnaire incomplet");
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
