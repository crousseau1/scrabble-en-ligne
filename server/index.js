const path = require("path");
const http = require("http");
const crypto = require("crypto");
const express = require("express");
const { Server } = require("socket.io");
const { createDictionary } = require("./dictionary");
const { Game } = require("./game");
const { pickBotAction } = require("./bot");

const PORT = process.env.PORT || 3000;
const TURN_MS = 90_000;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const dict = createDictionary();
const rooms = new Map();

const app = express();
app.use(express.static(path.join(__dirname, "..", "public")));
app.get("/health", (_req, res) => res.json({ ok: true, words: dict.size }));

const server = http.createServer(app);
const io = new Server(server);

function makeCode() {
  let code = "";
  for (let i = 0; i < 5; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return rooms.has(code) ? makeCode() : code;
}

function makeId() {
  return crypto.randomUUID();
}

function roomView(room, playerId) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    maxPlayers: 4,
    chat: room.chat.slice(-40),
    turnEndsAt: room.turnEndsAt,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      connected: p.connected,
      isHost: p.id === room.hostId,
      isYou: p.id === playerId,
    })),
    game: room.game ? room.game.publicState(playerId) : null,
  };
}

function emitRoom(room) {
  for (const player of room.players) {
    if (player.isBot || !player.socketId) continue;
    io.to(player.socketId).emit("state", roomView(room, player.id));
  }
}

function clearTimers(room) {
  if (room.turnTimer) clearTimeout(room.turnTimer);
  if (room.botTimer) clearTimeout(room.botTimer);
  room.turnTimer = null;
  room.botTimer = null;
}

function botName(room) {
  const names = ["Léa", "Hugo", "Chloé", "Noah", "Inès", "Louis"];
  const used = new Set(room.players.map((p) => p.name));
  return names.find((n) => !used.has(n)) || `Robot ${room.players.length + 1}`;
}

function afterTurn(room) {
  clearTimers(room);
  emitRoom(room);
  if (!room.game || room.game.over) {
    room.phase = room.game?.over ? "over" : room.phase;
    emitRoom(room);
    return;
  }
  const current = room.game.currentPlayer();
  room.turnEndsAt = Date.now() + TURN_MS;
  emitRoom(room);
  if (current.isBot) {
    room.botTimer = setTimeout(() => playBot(room), 850);
  } else {
    room.turnTimer = setTimeout(() => {
      if (!room.game || room.game.over) return;
      if (room.game.currentPlayer().id !== current.id) return;
      room.game.pass(current.id, true);
      afterTurn(room);
    }, TURN_MS);
  }
}

function playBot(room) {
  if (!room.game || room.game.over) return;
  const current = room.game.currentPlayer();
  if (!current.isBot) return;
  const action = pickBotAction(room.game);
  if (action.type === "place") {
    room.game.place(current.id, action.placements);
  } else if (action.type === "exchange") {
    room.game.exchange(current.id, action.tileIds);
  } else {
    room.game.pass(current.id);
  }
  afterTurn(room);
}

function getRoomByPlayer(playerId) {
  for (const room of rooms.values()) {
    if (room.players.some((p) => p.id === playerId)) return room;
  }
  return null;
}

io.on("connection", (socket) => {
  socket.on("createRoom", ({ name }) => {
    const playerName = String(name || "").trim().slice(0, 16) || "Joueur";
    const player = {
      id: makeId(),
      name: playerName,
      isBot: false,
      connected: true,
      socketId: socket.id,
    };
    const room = {
      code: makeCode(),
      hostId: player.id,
      phase: "lobby",
      players: [player],
      chat: [],
      game: null,
      turnEndsAt: null,
      turnTimer: null,
      botTimer: null,
    };
    rooms.set(room.code, room);
    socket.join(room.code);
    socket.data.playerId = player.id;
    socket.data.roomCode = room.code;
    socket.emit("joined", { playerId: player.id, code: room.code });
    emitRoom(room);
  });

  socket.on("joinRoom", ({ name, code }) => {
    const room = rooms.get(String(code || "").trim().toUpperCase());
    if (!room) return socket.emit("errorMessage", "Partie introuvable.");
    if (room.phase !== "lobby") return socket.emit("errorMessage", "La partie a déjà commencé.");
    if (room.players.filter((p) => !p.isBot).length >= 4) {
      return socket.emit("errorMessage", "Cette salle est complète.");
    }
    if (room.players.length >= 4) return socket.emit("errorMessage", "Cette salle est complète.");
    const player = {
      id: makeId(),
      name: String(name || "").trim().slice(0, 16) || "Joueur",
      isBot: false,
      connected: true,
      socketId: socket.id,
    };
    room.players.push(player);
    socket.join(room.code);
    socket.data.playerId = player.id;
    socket.data.roomCode = room.code;
    socket.emit("joined", { playerId: player.id, code: room.code });
    emitRoom(room);
  });

  socket.on("rejoin", ({ playerId, code }) => {
    const room = rooms.get(String(code || "").trim().toUpperCase());
    if (!room) return socket.emit("errorMessage", "Partie introuvable.");
    const player = room.players.find((p) => p.id === playerId);
    if (!player || player.isBot) return socket.emit("errorMessage", "Impossible de rejoindre.");
    player.connected = true;
    player.socketId = socket.id;
    socket.join(room.code);
    socket.data.playerId = player.id;
    socket.data.roomCode = room.code;
    socket.emit("joined", { playerId: player.id, code: room.code });
    emitRoom(room);
  });

  socket.on("addBot", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    if (socket.data.playerId !== room.hostId) return;
    if (room.phase !== "lobby") return;
    if (room.players.length >= 4) return socket.emit("errorMessage", "Salle complète.");
    room.players.push({
      id: makeId(),
      name: botName(room),
      isBot: true,
      connected: true,
      socketId: null,
    });
    emitRoom(room);
  });

  socket.on("removeBot", ({ playerId }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== "lobby") return;
    if (socket.data.playerId !== room.hostId) return;
    room.players = room.players.filter((p) => !(p.isBot && p.id === playerId));
    emitRoom(room);
  });

  socket.on("startGame", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    if (socket.data.playerId !== room.hostId) return;
    if (room.phase !== "lobby") return;
    if (room.players.length < 2) {
      return socket.emit("errorMessage", "Il faut au moins 2 joueurs (ajoutez un robot si vous êtes seul).");
    }
    room.game = new Game(room.players, dict);
    room.phase = "playing";
    afterTurn(room);
  });

  socket.on("place", ({ placements }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room?.game) return;
    const result = room.game.place(socket.data.playerId, placements || []);
    if (!result.ok) return socket.emit("errorMessage", result.error);
    afterTurn(room);
  });

  socket.on("pass", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room?.game) return;
    const result = room.game.pass(socket.data.playerId);
    if (!result.ok) return socket.emit("errorMessage", result.error);
    afterTurn(room);
  });

  socket.on("exchange", ({ tileIds }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room?.game) return;
    const result = room.game.exchange(socket.data.playerId, tileIds || []);
    if (!result.ok) return socket.emit("errorMessage", result.error);
    afterTurn(room);
  });

  socket.on("chat", ({ message }) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === socket.data.playerId);
    if (!player) return;
    const text = String(message || "").trim().slice(0, 160);
    if (!text) return;
    room.chat.push({ name: player.name, text, at: Date.now() });
    emitRoom(room);
  });

  socket.on("disconnect", () => {
    const room = getRoomByPlayer(socket.data.playerId);
    if (!room) return;
    const player = room.players.find((p) => p.id === socket.data.playerId);
    if (!player) return;
    player.connected = false;
    player.socketId = null;
    emitRoom(room);
    if (room.phase === "lobby" && !player.isBot) {
      room.players = room.players.filter((p) => p.id !== player.id);
      if (!room.players.some((p) => !p.isBot)) {
        clearTimers(room);
        rooms.delete(room.code);
        return;
      }
      if (room.hostId === player.id) {
        const nextHost = room.players.find((p) => !p.isBot);
        if (nextHost) room.hostId = nextHost.id;
      }
      emitRoom(room);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Scrabble prêt sur http://localhost:${PORT}`);
  console.log(`Dictionnaire : ${dict.size} mots`);
});
