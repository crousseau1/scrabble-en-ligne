import { net } from "./net.js";

const POINTS = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 10,
  L: 1, M: 2, N: 1, O: 1, P: 3, Q: 8, R: 1, S: 1, T: 1, U: 1, V: 4,
  W: 10, X: 10, Y: 10, Z: 10, "?": 0,
};

const PREMIUM = (() => {
  const g = Array.from({ length: 15 }, () => Array(15).fill(null));
  const set = (cells, kind) => cells.forEach(([r, c]) => { g[r][c] = kind; });
  set([[0, 0], [0, 7], [0, 14], [7, 0], [7, 14], [14, 0], [14, 7], [14, 14]], "TW");
  set([
    [1, 1], [2, 2], [3, 3], [4, 4], [1, 13], [2, 12], [3, 11], [4, 10],
    [13, 1], [12, 2], [11, 3], [10, 4], [13, 13], [12, 12], [11, 11], [10, 10], [7, 7],
  ], "DW");
  set([
    [1, 5], [1, 9], [5, 1], [5, 5], [5, 9], [5, 13],
    [9, 1], [9, 5], [9, 9], [9, 13], [13, 5], [13, 9],
  ], "TL");
  set([
    [0, 3], [0, 11], [2, 6], [2, 8], [3, 0], [3, 7], [3, 14],
    [6, 2], [6, 6], [6, 8], [6, 12], [7, 3], [7, 11],
    [8, 2], [8, 6], [8, 8], [8, 12], [11, 0], [11, 7], [11, 14],
    [12, 6], [12, 8], [14, 3], [14, 11],
  ], "DL");
  return g;
})();

const SESSION_KEY = "scrabble.session";

const ui = {
  home: document.getElementById("screen-home"),
  lobby: document.getElementById("screen-lobby"),
  game: document.getElementById("screen-game"),
  name: document.getElementById("name-input"),
  code: document.getElementById("code-input"),
  lobbyCode: document.getElementById("lobby-code"),
  lobbyPlayers: document.getElementById("lobby-players"),
  board: document.getElementById("board"),
  rack: document.getElementById("rack"),
  scoreboard: document.getElementById("scoreboard"),
  history: document.getElementById("history"),
  remaining: document.getElementById("remaining"),
  chatLog: document.getElementById("chat-log"),
  chatInput: document.getElementById("chat-input"),
  turnLabel: document.getElementById("turn-label"),
  timer: document.getElementById("timer"),
  bag: document.getElementById("bag-count"),
  gameCode: document.getElementById("game-code"),
  toast: document.getElementById("toast"),
  rules: document.getElementById("modal-rules"),
  blank: document.getElementById("modal-blank"),
  blankLetters: document.getElementById("blank-letters"),
  end: document.getElementById("modal-end"),
  endRanks: document.getElementById("end-ranks"),
};

let state = null;
let pending = [];
let selectedId = null;
let exchangeMode = false;
let pickedExchange = new Set();
let blankResolver = null;
let timerHandle = null;
let wantSolo = false;
let soloQueued = false;

ui.name.value = localStorage.getItem("scrabble.name") || "";

function show(screen) {
  ui.home.hidden = screen !== "home";
  ui.lobby.hidden = screen !== "lobby";
  ui.game.hidden = screen !== "game";
  if (screen !== "game") ui.end.hidden = true;
}

function toast(message) {
  ui.toast.hidden = false;
  ui.toast.textContent = message;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { ui.toast.hidden = true; }, 3200);
}

function saveSession(playerId, code, name) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ playerId, code, name }));
  localStorage.setItem("scrabble.name", name);
}

function session() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); }
  catch { return null; }
}

function playerName() {
  return ui.name.value.trim().slice(0, 16) || "Joueur";
}

function tileNode(tile, extraClass = "") {
  const el = document.createElement("button");
  el.type = "button";
  el.className = `tile ${extraClass} ${tile.blank ? "blank-face" : ""}`.trim();
  el.dataset.id = tile.id;
  const letter = tile.display || (tile.blank ? "?" : tile.letter);
  el.innerHTML = `<span class="letter">${letter}</span><span class="pts">${tile.blank ? 0 : POINTS[tile.letter] || 0}</span>`;
  return el;
}

function buildBoard() {
  ui.board.innerHTML = "";
  for (let r = 0; r < 15; r += 1) {
    for (let c = 0; c < 15; c += 1) {
      const cell = document.createElement("div");
      const prem = PREMIUM[r][c];
      cell.className = `cell ${prem || ""} ${r === 7 && c === 7 ? "center" : ""}`.trim();
      cell.dataset.row = r;
      cell.dataset.col = c;
      if (prem || (r === 7 && c === 7)) {
        const label = document.createElement("span");
        label.className = "prem";
        label.textContent = r === 7 && c === 7 && !prem ? "★" : ({
          TW: "MOT×3", DW: r === 7 && c === 7 ? "★" : "MOT×2", TL: "LET×3", DL: "LET×2",
        }[prem] || "★");
        cell.appendChild(label);
      }
      cell.addEventListener("click", () => onCell(r, c));
      ui.board.appendChild(cell);
    }
  }
}

function cellEl(row, col) {
  return ui.board.querySelector(`[data-row="${row}"][data-col="${col}"]`);
}

function renderBoard() {
  const locked = state?.game?.board;
  for (let r = 0; r < 15; r += 1) {
    for (let c = 0; c < 15; c += 1) {
      const el = cellEl(r, c);
      const existingTile = el.querySelector(".tile");
      if (existingTile) existingTile.remove();
      const placed = locked?.[r]?.[c];
      const pend = pending.find((p) => p.row === r && p.col === c);
      if (placed) {
        el.appendChild(tileNode({
          id: `b${r}-${c}`,
          letter: placed.letter,
          blank: placed.blank,
          display: placed.letter,
        }));
      } else if (pend) {
        const node = tileNode({
          id: pend.tileId,
          letter: pend.blankLetter || pend.letter,
          blank: pend.blank,
          display: pend.blankLetter || (pend.blank ? "?" : pend.letter),
        }, "pending");
        node.addEventListener("click", (ev) => {
          ev.stopPropagation();
          recallOne(pend.tileId);
        });
        el.appendChild(node);
      }
    }
  }
}

function myRack() {
  const me = state?.game?.players.find((p) => p.isYou);
  return me?.rack || [];
}

function renderRack() {
  const used = new Set(pending.map((p) => p.tileId));
  ui.rack.innerHTML = "";
  ui.rack.classList.toggle("exchange", exchangeMode);
  for (const tile of myRack()) {
    if (used.has(tile.id)) continue;
    const node = tileNode(tile, [
      selectedId === tile.id ? "selected" : "",
      pickedExchange.has(tile.id) ? "picked" : "",
    ].join(" "));
    node.addEventListener("click", () => onRackTile(tile));
    ui.rack.appendChild(node);
  }
}

function renderScores() {
  if (!state?.game) return;
  ui.scoreboard.innerHTML = state.game.players.map((p) => `
    <li class="${p.id === state.game.currentPlayerId ? "current-player" : ""}">
      <span>${p.name}${p.isYou ? " (vous)" : ""}${p.isBot ? " · robot" : ""}${p.connected ? "" : " · hors ligne"}</span>
      <strong>${p.score}</strong>
    </li>
  `).join("");
}

function renderHistory() {
  const items = state?.game?.history || [];
  ui.history.innerHTML = items.slice().reverse().map((h) => {
    if (h.type === "play") {
      return `<li><span>${h.name}</span><span>${h.words.join(", ")} · ${h.score}${h.bingo ? " bingo" : ""}</span></li>`;
    }
    if (h.type === "exchange") return `<li><span>${h.name}</span><span>échange ${h.count}</span></li>`;
    if (h.type === "pass") return `<li><span>${h.name}</span><span>passe</span></li>`;
    if (h.type === "timeout") return `<li><span>${h.name}</span><span>temps écoulé</span></li>`;
    return "";
  }).join("");
}

function renderRemaining() {
  const rem = state?.game?.remaining || {};
  ui.remaining.innerHTML = Object.keys(rem).sort().map((k) => (
    `<span>${k === "?" ? "★" : k}${rem[k]}</span>`
  )).join("");
}

function renderChat() {
  ui.chatLog.innerHTML = (state?.chat || []).map((m) => (
    `<div><strong>${m.name}:</strong> ${escapeHtml(m.text)}</div>`
  )).join("");
  ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

function renderLobby() {
  ui.lobbyCode.textContent = state.code;
  ui.lobbyPlayers.innerHTML = state.players.map((p) => `
    <li>
      <span>${p.name}${p.isYou ? " (vous)" : ""}${p.isHost ? " · hôte" : ""}${p.isBot ? " · robot" : ""}</span>
      ${p.isBot && state.players.find((x) => x.isYou && x.isHost)
        ? `<button class="btn small" data-remove-bot="${p.id}" type="button">Retirer</button>`
        : ""}
    </li>
  `).join("");
  ui.lobbyPlayers.querySelectorAll("[data-remove-bot]").forEach((btn) => {
    btn.addEventListener("click", () => net.emit("removeBot", { playerId: btn.dataset.removeBot }));
  });
  const me = state.players.find((p) => p.isYou);
  document.getElementById("btn-start").disabled = !me?.isHost;
  document.getElementById("btn-add-bot").disabled = !me?.isHost || state.players.length >= 4;
}

function renderTimer() {
  clearInterval(timerHandle);
  if (!state?.turnEndsAt || state.phase !== "playing" || state.game?.over) {
    ui.timer.textContent = "—";
    return;
  }
  const tick = () => {
    const left = Math.max(0, state.turnEndsAt - Date.now());
    const s = Math.ceil(left / 1000);
    ui.timer.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    ui.timer.classList.toggle("warn", s <= 15);
  };
  tick();
  timerHandle = setInterval(tick, 250);
}

function renderAll() {
  if (!state) return show("home");
  if (state.phase === "lobby") {
    show("lobby");
    renderLobby();
    return;
  }
  show("game");
  ui.gameCode.textContent = state.code;
  const current = state.game.players.find((p) => p.id === state.game.currentPlayerId);
  const myTurn = current?.isYou;
  ui.turnLabel.textContent = state.game.over
    ? "Partie terminée"
    : myTurn
      ? "À vous de jouer"
      : `Tour de ${current?.name || "?"}`;
  ui.bag.textContent = `Sac ${state.game.bagCount}`;
  document.getElementById("btn-play").disabled = !myTurn;
  document.getElementById("btn-pass").disabled = !myTurn;
  document.getElementById("btn-exchange").disabled = !myTurn;
  renderBoard();
  renderRack();
  renderScores();
  renderHistory();
  renderRemaining();
  renderChat();
  renderTimer();
  if (state.phase === "over" || state.game.over) showEnd(state.game.rankings);
}

function showEnd(rankings) {
  if (!rankings) return;
  ui.end.hidden = false;
  ui.endRanks.innerHTML = rankings.map((p, i) => (
    `<li>${i + 1}. ${p.name} — ${p.score} pts</li>`
  )).join("");
}

function chooseBlank() {
  return new Promise((resolve) => {
    blankResolver = resolve;
    ui.blank.hidden = false;
    ui.blankLetters.innerHTML = "";
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach((letter) => {
      const btn = document.createElement("button");
      btn.className = "btn small";
      btn.type = "button";
      btn.textContent = letter;
      btn.addEventListener("click", () => {
        ui.blank.hidden = true;
        blankResolver = null;
        resolve(letter);
      });
      ui.blankLetters.appendChild(btn);
    });
  });
}

function onRackTile(tile) {
  if (exchangeMode) {
    if (pickedExchange.has(tile.id)) pickedExchange.delete(tile.id);
    else pickedExchange.add(tile.id);
    renderRack();
    return;
  }
  selectedId = selectedId === tile.id ? null : tile.id;
  renderRack();
}

async function onCell(row, col) {
  if (!state?.game || state.game.over) return;
  const me = state.game.players.find((p) => p.isYou);
  if (state.game.currentPlayerId !== me?.id) return;
  if (state.game.board[row][col]) return;
  if (pending.some((p) => p.row === row && p.col === col)) return;
  if (!selectedId) return;
  const tile = myRack().find((t) => t.id === selectedId);
  if (!tile) return;
  let blankLetter;
  if (tile.blank) {
    blankLetter = await chooseBlank();
    if (!blankLetter) return;
  }
  pending.push({
    row, col,
    tileId: tile.id,
    letter: tile.letter,
    blank: tile.blank,
    blankLetter,
  });
  selectedId = null;
  renderBoard();
  renderRack();
}

function recallOne(tileId) {
  pending = pending.filter((p) => p.tileId !== tileId);
  renderBoard();
  renderRack();
}

function recallAll() {
  pending = [];
  selectedId = null;
  renderBoard();
  renderRack();
}

buildBoard();

function shareUrl(code) {
  const url = new URL(location.href);
  url.search = "";
  url.searchParams.set("code", code);
  return url.toString();
}

document.getElementById("btn-create").addEventListener("click", () => {
  wantSolo = false;
  soloQueued = false;
  net.emit("createRoom", { name: playerName(), solo: false });
});
document.getElementById("btn-solo").addEventListener("click", () => {
  wantSolo = true;
  soloQueued = false;
  net.emit("createRoom", { name: playerName(), solo: true });
});
document.getElementById("btn-join").addEventListener("click", () => {
  wantSolo = false;
  toast("Connexion à la salle…");
  net.emit("joinRoom", { name: playerName(), code: ui.code.value.trim().toUpperCase() });
});
document.getElementById("btn-copy").addEventListener("click", async () => {
  const text = shareUrl(state.code);
  try {
    await navigator.clipboard.writeText(text);
    toast("Lien copié");
  } catch {
    toast(text);
  }
});
document.getElementById("btn-add-bot").addEventListener("click", () => net.emit("addBot"));
document.getElementById("btn-start").addEventListener("click", () => net.emit("startGame"));
document.getElementById("btn-rules").addEventListener("click", () => { ui.rules.hidden = false; });
document.getElementById("btn-close-rules").addEventListener("click", () => { ui.rules.hidden = true; });
document.getElementById("btn-shuffle").addEventListener("click", () => {
  const me = state?.game?.players.find((p) => p.isYou);
  if (!me?.rack) return;
  for (let i = me.rack.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [me.rack[i], me.rack[j]] = [me.rack[j], me.rack[i]];
  }
  renderRack();
});
document.getElementById("btn-recall").addEventListener("click", recallAll);
document.getElementById("btn-pass").addEventListener("click", () => {
  recallAll();
  net.emit("pass");
});
document.getElementById("btn-play").addEventListener("click", () => {
  if (!pending.length) return toast("Posez des lettres d'abord.");
  net.emit("place", { placements: pending });
});
document.getElementById("btn-exchange").addEventListener("click", () => {
  if (!exchangeMode) {
    recallAll();
    exchangeMode = true;
    pickedExchange = new Set();
    toast("Sélectionnez les tuiles, puis recliquez sur Échanger.");
    renderRack();
    return;
  }
  const tileIds = [...pickedExchange];
  exchangeMode = false;
  pickedExchange = new Set();
  if (!tileIds.length) {
    renderRack();
    return;
  }
  net.emit("exchange", { tileIds });
});
document.getElementById("chat-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const message = ui.chatInput.value.trim();
  if (!message) return;
  net.emit("chat", { message });
  ui.chatInput.value = "";
});
document.getElementById("btn-home").addEventListener("click", () => {
  localStorage.removeItem(SESSION_KEY);
  location.reload();
});

net.on("joined", ({ playerId, code }) => {
  saveSession(playerId, code, playerName());
});
net.on("state", (next) => {
  const prevTurn = state?.game?.currentPlayerId;
  const prevHist = state?.game?.history?.length || 0;
  state = next;
  const turnChanged = Boolean(next.game && next.game.currentPlayerId !== prevTurn);
  const played = (next.game?.history?.length || 0) !== prevHist;
  if (turnChanged || played || next.phase !== "playing") {
    pending = [];
    exchangeMode = false;
    pickedExchange = new Set();
    selectedId = null;
  }
  if (wantSolo && next.phase === "lobby") {
    if (!next.players.some((p) => p.isBot)) {
      if (!soloQueued) {
        soloQueued = true;
        net.emit("addBot");
      }
    } else {
      wantSolo = false;
      net.emit("startGame");
    }
  }
  renderAll();
});
net.on("errorMessage", (message) => {
  toast(message);
  if (message === "Partie introuvable.") localStorage.removeItem(SESSION_KEY);
});

["btn-create", "btn-solo", "btn-join"].forEach((id) => {
  document.getElementById(id).disabled = true;
});

net.ready.then((size) => {
  ["btn-create", "btn-solo", "btn-join"].forEach((id) => {
    document.getElementById(id).disabled = false;
  });
  const lede = document.getElementById("lede");
  if (lede) {
    lede.textContent = `Dictionnaire prêt (${size.toLocaleString("fr-FR")} mots). Créez une salle, envoyez le lien, ou jouez contre l'ordi.`;
  }
  const q = new URLSearchParams(location.search).get("code");
  if (q) ui.code.value = q.toUpperCase();
  const existing = session();
  if (existing?.name) ui.name.value = existing.name;
}).catch((err) => {
  const lede = document.getElementById("lede");
  if (lede) lede.textContent = "Impossible de charger le dictionnaire. Rechargez la page.";
  toast(err?.message || "Impossible de charger le dictionnaire.");
  ["btn-create", "btn-solo", "btn-join"].forEach((id) => {
    document.getElementById(id).disabled = false;
  });
});
