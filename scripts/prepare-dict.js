const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const DATA = path.join(__dirname, "..", "data");
const ACCENTS = {
  À: "A", Á: "A", Â: "A", Ã: "A", Ä: "A", Å: "A",
  È: "E", É: "E", Ê: "E", Ë: "E",
  Ì: "I", Í: "I", Î: "I", Ï: "I",
  Ò: "O", Ó: "O", Ô: "O", Õ: "O", Ö: "O",
  Ù: "U", Ú: "U", Û: "U", Ü: "U",
  Ý: "Y", Ÿ: "Y",
  Ç: "C", Ñ: "N",
};

const TWO_LETTERS = `
AA AH AI AN AS AU AY BI BU CA CE CI DA DE DO DU EA EF EH EL EM EN ES ET EU EX
FA FI GO HA HE HI HO ID IF IL IN JE KA KO LA LE LI LU MA ME MI MU NA NE NI NO NU
OC OH ON OR OS OU PI PO PU QI RA RE RI RU SA SE SI SU TA TE TI TU UN US UT VA VE
VU WA WE XI YE ZA ZO
`.trim().split(/\s+/);

function strip(word) {
  return word
    .toUpperCase()
    .replace(/Œ/g, "OE")
    .replace(/Æ/g, "AE")
    .replace(/./g, (ch) => ACCENTS[ch] || ch)
    .replace(/[^A-Z]/g, "");
}

function ingest(file, words) {
  const full = path.join(DATA, file);
  if (!fs.existsSync(full)) return;
  const text = fs.readFileSync(full, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const word = strip(line.trim());
    if (word.length >= 2 && word.length <= 15) words.add(word);
  }
}

const words = new Set(TWO_LETTERS);
ingest("gutenberg-raw.txt", words);
ingest("francais-raw.txt", words);

const sorted = [...words].sort();
const outTxt = path.join(DATA, "words-fr.txt");
const outGz = path.join(DATA, "words-fr.txt.gz");
fs.writeFileSync(outTxt, `${sorted.join("\n")}\n`);
fs.writeFileSync(outGz, zlib.gzipSync(fs.readFileSync(outTxt), { level: 9 }));
console.log(`Dictionnaire : ${sorted.length} mots`);
console.log(`Texte : ${outTxt}`);
console.log(`Gzip  : ${outGz} (${fs.statSync(outGz).length} octets)`);
