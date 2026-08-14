import { createDictionary } from "./engine/dictionary.js";
import { Game } from "./engine/game.js";
import { pickBotAction } from "./engine/bot.js";

const TURN_MS = 90_000;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BOT_NAMES = ["Léa", "Hugo", "Chloé", "Noah", "Inès", "Louis"];

function makeId() {
  return crypto.randomUUID();
}

function makeCode() {
  let code = "";
  for (let i = 0; i < 5; i += 1) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}

function peerName(code) {
  return `scrabblefr-${code}`;
}

function openPeer(id) {
  return new Promise((resolve, reject) => {
    const PeerCtor = window.Peer;
    if (!PeerCtor) {
      reject(new Error("PeerJS indisponible"));
      return;
    }
    const peer = id ? new PeerCtor(id) : new PeerCtor();
    let done = false;
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      if (done) return;
      try { peer.destroy(); } catch { /* ignore */ }
      finish(reject, new Error("Connexion au relais trop longue."));
    }, 5000);
    peer.on("open", () => finish(resolve, peer));
    peer.on("error", (err) => {
      if (done) return;
      try { peer.destroy(); } catch { /* ignore */ }
      finish(reject, err);
    });
  });
}

class RoomNet {
  constructor() {
    this.listeners = {};
    this.role = null;
    this.dict = null;
    this.room = null;
    this.peer = null;
    this.conn = null;
    this.conns = new Map();
    this.playerId = null;
    this.ready = this.load();
  }

  on(event, fn) {
    this.listeners[event] = fn;
  }

  fire(event, data) {
    this.listeners[event]?.(data);
  }

  async load() {
    this.dict = await createDictionary();
    return this.dict.size;
  }

  async emit(event, payload = {}) {
    try {
      if (!this.role) {
        if (event === "createRoom") return await this.createRoom(payload);
        if (event === "joinRoom" || event === "rejoin") return await this.joinRoom(payload);
        return;
      }
      if (this.role === "host") {
        this.handle(event, payload, this.playerId);
        return;
      }
      if (this.conn?.open) this.conn.send({ event, payload });
      else this.fire("errorMessage", "Connexion à l'hôte perdue. L'onglet de l'hôte doit rester ouvert.");
    } catch (err) {
      this.fire("errorMessage", err?.message || "Erreur inattendue.");
    }
  }

  roomView(playerId) {
    const room = this.room;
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

  emitState() {
    if (!this.room) return;
    this.fire("state", this.roomView(this.playerId));
    for (const [playerId, conn] of this.conns) {
      if (conn.open) conn.send({ event: "state", payload: this.roomView(playerId) });
    }
  }

  clearTimers() {
    if (!this.room) return;
    if (this.room.turnTimer) clearTimeout(this.room.turnTimer);
    if (this.room.botTimer) clearTimeout(this.room.botTimer);
    this.room.turnTimer = null;
    this.room.botTimer = null;
  }

  afterTurn() {
    this.clearTimers();
    if (!this.room.game || this.room.game.over) {
      this.room.phase = this.room.game?.over ? "over" : this.room.phase;
      this.emitState();
      return;
    }
    const current = this.room.game.currentPlayer();
    this.room.turnEndsAt = Date.now() + TURN_MS;
    this.emitState();
    if (current.isBot) {
      this.room.botTimer = setTimeout(() => this.playBot(), 850);
    } else {
      const id = current.id;
      this.room.turnTimer = setTimeout(() => {
        if (!this.room?.game || this.room.game.over) return;
        if (this.room.game.currentPlayer().id !== id) return;
        this.room.game.pass(id, true);
        this.afterTurn();
      }, TURN_MS);
    }
  }

  playBot() {
    if (!this.room?.game || this.room.game.over) return;
    const current = this.room.game.currentPlayer();
    if (!current.isBot) return;
    const action = pickBotAction(this.room.game);
    if (action.type === "place") this.room.game.place(current.id, action.placements);
    else if (action.type === "exchange") this.room.game.exchange(current.id, action.tileIds);
    else this.room.game.pass(current.id);
    this.afterTurn();
  }

  botName() {
    const used = new Set(this.room.players.map((p) => p.name));
    return BOT_NAMES.find((n) => !used.has(n)) || `Robot ${this.room.players.length + 1}`;
  }

  async createRoom({ name, solo = false }) {
    await this.ready;
    this.beginHost(name);
    this.fire("joined", { playerId: this.playerId, code: this.room.code });
    this.emitState();
    if (!solo) this.connectRelay();
  }

  beginHost(name) {
    this.role = "host";
    this.playerId = makeId();
    this.room = {
      code: makeCode(),
      hostId: this.playerId,
      phase: "lobby",
      players: [{
        id: this.playerId,
        name: String(name || "").trim().slice(0, 16) || "Joueur",
        isBot: false,
        connected: true,
      }],
      chat: [],
      game: null,
      turnEndsAt: null,
      turnTimer: null,
      botTimer: null,
    };
  }

  async connectRelay() {
    try {
      const peer = await openPeer(peerName(this.room.code));
      this.peer = peer;
      peer.on("connection", (conn) => this.accept(conn));
    } catch {
      this.fire("errorMessage", "Relais en ligne indisponible. Vous pouvez jouer contre l'ordi dans cet onglet.");
    }
  }

  accept(conn) {
    conn.on("open", () => {
      conn.on("data", (msg) => {
        if (!msg || typeof msg !== "object") return;
        if (msg.event === "hello") {
          this.hello(conn, msg.payload || {});
          return;
        }
        const playerId = [...this.conns.entries()].find(([, c]) => c === conn)?.[0];
        if (playerId) this.handle(msg.event, msg.payload || {}, playerId);
      });
      conn.on("close", () => this.dropConn(conn));
    });
  }

  hello(conn, { name, playerId }) {
    if (playerId) {
      const existing = this.room.players.find((p) => p.id === playerId && !p.isBot);
      if (existing) {
        existing.connected = true;
        this.conns.set(playerId, conn);
        conn.send({ event: "joined", payload: { playerId, code: this.room.code } });
        this.emitState();
        return;
      }
    }
    if (this.room.phase !== "lobby") {
      conn.send({ event: "errorMessage", payload: "La partie a déjà commencé." });
      return;
    }
    if (this.room.players.length >= 4) {
      conn.send({ event: "errorMessage", payload: "Cette salle est complète." });
      return;
    }
    const player = {
      id: makeId(),
      name: String(name || "").trim().slice(0, 16) || "Joueur",
      isBot: false,
      connected: true,
    };
    this.room.players.push(player);
    this.conns.set(player.id, conn);
    conn.send({ event: "joined", payload: { playerId: player.id, code: this.room.code } });
    this.emitState();
  }

  dropConn(conn) {
    let playerId = null;
    for (const [id, c] of this.conns) {
      if (c === conn) playerId = id;
    }
    if (!playerId) return;
    this.conns.delete(playerId);
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return;
    player.connected = false;
    if (this.room.phase === "lobby") {
      this.room.players = this.room.players.filter((p) => p.id !== playerId);
    }
    this.emitState();
  }

  async joinRoom({ name, code, playerId }) {
    await this.ready;
    const clean = String(code || "").trim().toUpperCase();
    if (clean.length < 4) {
      this.fire("errorMessage", "Code invalide.");
      return;
    }
    try {
      this.peer = await openPeer();
      this.conn = this.peer.connect(peerName(clean), { reliable: true });
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Partie introuvable.")), 10000);
        this.conn.on("open", () => {
          clearTimeout(timer);
          resolve();
        });
        this.conn.on("error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
      });
    } catch {
      this.fire("errorMessage", "Partie introuvable.");
      return;
    }
    this.role = "guest";
    this.conn.on("data", (msg) => {
      if (!msg || typeof msg !== "object") return;
      if (msg.event === "joined") {
        this.playerId = msg.payload.playerId;
        this.fire("joined", msg.payload);
        return;
      }
      if (msg.event === "state") this.fire("state", msg.payload);
      if (msg.event === "errorMessage") this.fire("errorMessage", msg.payload);
    });
    this.conn.on("close", () => {
      this.fire("errorMessage", "L'hôte s'est déconnecté.");
    });
    this.conn.send({ event: "hello", payload: { name, playerId } });
  }

  handle(event, payload, playerId) {
    if (!this.room) return;
    const isHost = playerId === this.room.hostId;
    const replyError = (message) => {
      if (playerId === this.playerId) this.fire("errorMessage", message);
      else this.conns.get(playerId)?.send({ event: "errorMessage", payload: message });
    };

    if (event === "addBot") {
      if (!isHost || this.room.phase !== "lobby") return;
      if (this.room.players.length >= 4) return replyError("Salle complète.");
      this.room.players.push({
        id: makeId(),
        name: this.botName(),
        isBot: true,
        connected: true,
      });
      this.emitState();
      return;
    }
    if (event === "removeBot") {
      if (!isHost || this.room.phase !== "lobby") return;
      this.room.players = this.room.players.filter((p) => !(p.isBot && p.id === payload.playerId));
      this.emitState();
      return;
    }
    if (event === "startGame") {
      if (!isHost || this.room.phase !== "lobby") return;
      if (this.room.players.length < 2) {
        return replyError("Il faut au moins 2 joueurs (ajoutez un robot si vous êtes seul).");
      }
      this.room.game = new Game(this.room.players, this.dict);
      this.room.phase = "playing";
      this.afterTurn();
      return;
    }
    if (event === "place") {
      if (!this.room.game) return;
      const result = this.room.game.place(playerId, payload.placements || []);
      if (!result.ok) return replyError(result.error);
      this.afterTurn();
      return;
    }
    if (event === "pass") {
      if (!this.room.game) return;
      const result = this.room.game.pass(playerId);
      if (!result.ok) return replyError(result.error);
      this.afterTurn();
      return;
    }
    if (event === "exchange") {
      if (!this.room.game) return;
      const result = this.room.game.exchange(playerId, payload.tileIds || []);
      if (!result.ok) return replyError(result.error);
      this.afterTurn();
      return;
    }
    if (event === "chat") {
      const player = this.room.players.find((p) => p.id === playerId);
      const text = String(payload.message || "").trim().slice(0, 160);
      if (!player || !text) return;
      this.room.chat.push({ name: player.name, text, at: Date.now() });
      this.emitState();
    }
  }
}

export const net = new RoomNet();
