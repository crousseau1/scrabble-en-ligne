const path = require("path");
const express = require("express");

const PORT = process.env.PORT || 3000;
const app = express();

app.use(express.static(path.join(__dirname, "..", "public")));
app.get("/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Scrabble prêt sur http://localhost:${PORT}`);
});
