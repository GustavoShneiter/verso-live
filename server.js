const express = require("express");
const path = require("path");
const http = require("http");
const WebSocket = require("ws");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
require("./programming")(app);

app.get("/api/themes", (req, res) => {
  try {
    const themesDir = path.join(__dirname, "public", "assets", "themes");
    if (!fs.existsSync(themesDir)) {
      return res.json({ ok: true, files: [] });
    }

    const allowed = new Set([".jpg", ".jpeg", ".png", ".webp"]);
    const files = fs.readdirSync(themesDir)
      .filter(name => allowed.has(path.extname(name).toLowerCase()))
      .map(name => ({
        name,
        url: `/assets/themes/${name}`
      }));

    res.json({ ok: true, files });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e) });
  }
});

// Serve a interface em /public
app.use(express.static(path.join(__dirname, "public")));

// --------------------
// 1) ESTADO AO VIVO (TV)
// --------------------
let liveState = {
  reference: "",
  version: "",
  text: "",
  theme: {
    layout: "center", // center | lowerthird | split
    bgMode: "solid", // solid | gradient | image
    bgSolid: "#14161a",
    bgGradientA: "#0b0f1a",
    bgGradientB: "#1b2a4a",
    bgImage: "",
    overlayStrength: 0,
    fontFamily: "Inter, system-ui, Arial",
    fontSize: 72,
    lineHeight: 1.12,
    textAlign: "center",
    textColor: "#ffffff",
    shadow: false,
    stroke: false,
    strokeWidth: 6,
    strokeColor: "#000000",
    showReference: true,
    referenceSize: 26,
    transition: "fade",
    blackout: false,
    whiteout: false,
    hideText: false
  }
};

function broadcast(obj) {
  const payload = JSON.stringify(obj);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  });
}

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "LIVE_STATE", liveState }));

  ws.on("message", (msg) => {
    let data;
    try {
      data = JSON.parse(msg.toString());
    } catch {
      return;
    }

    if (data?.type === "SET_LIVE_STATE" && data.patch && typeof data.patch === "object") {
      const theme = { ...liveState.theme, ...data.patch.theme };
      liveState = { ...liveState, ...data.patch, theme };
      broadcast({ type: "LIVE_STATE", liveState });
    }

    if (data?.type === "PING") {
      ws.send(JSON.stringify({ type: "PONG", t: Date.now() }));
    }
  });
});

// --------------------
// 2) BÍBLIA MULTI-VERSÕES (carrega JSON em data/versions)
// Formato esperado:
// [
//   { "abbrev": "gn", "chapters": [ ["v1","v2"...], ... ] },
//   ...
// ]
// --------------------
let bibleVersions = {}; // { "NVI": {id, books}, ... }

function loadAllVersions() {
  const dir = path.join(__dirname, "data", "versions");
  bibleVersions = {};

  try {
    if (!fs.existsSync(dir)) {
      console.log("⚠️ Pasta não existe:", dir);
      return;
    }

    const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".json"));

    for (const file of files) {
      const full = path.join(dir, file);
      const raw = fs.readFileSync(full, "utf-8");
      const booksArray = JSON.parse(raw);

      // id baseado no nome do arquivo (AA.json -> AA)
      const id = path.basename(file, ".json").toUpperCase();

      // validação mínima
      if (!Array.isArray(booksArray)) {
        console.log(`⚠️ Ignorando ${file} (não é array)`);
        continue;
      }

      bibleVersions[id] = { id, books: booksArray };
    }

    console.log("✅ Versões carregadas:", Object.keys(bibleVersions).join(", ") || "(nenhuma)");
  } catch (e) {
    console.log("⚠️ Erro carregando versões:", e.message);
  }
}

loadAllVersions();

function getBible(version) {
  const v = typeof version === "string" ? version.toUpperCase() : "";
  if (v && bibleVersions[v]) return bibleVersions[v];
  // fallback: se não passou versão ou não existe, pega a primeira disponível
  const first = Object.keys(bibleVersions)[0];
  return first ? bibleVersions[first] : null;
}

// Mapa de abreviações -> nomes (se não tiver, mostra abreviação em maiúsculo)
const BOOK_NAME = {
  gn: "Gênesis", ex: "Êxodo", lv: "Levítico", nm: "Números", dt: "Deuteronômio",
  js: "Josué", jz: "Juízes", rt: "Rute", "1sm": "1 Samuel", "2sm": "2 Samuel",
  "1rs": "1 Reis", "2rs": "2 Reis", "1cr": "1 Crônicas", "2cr": "2 Crônicas",
  ed: "Esdras", ne: "Neemias", et: "Ester", jo: "Jó", sl: "Salmos", pv: "Provérbios",
  ec: "Eclesiastes", ct: "Cânticos", is: "Isaías", jr: "Jeremias", lm: "Lamentações",
  ez: "Ezequiel", dn: "Daniel", os: "Oseias", jl: "Joel", am: "Amós", ob: "Obadias",
  jn: "Jonas", mq: "Miqueias", na: "Naum", hc: "Habacuque", sf: "Sofonias",
  ag: "Ageu", zc: "Zacarias", ml: "Malaquias",
  mt: "Mateus", mc: "Marcos", lc: "Lucas", joa: "João", at: "Atos",
  rm: "Romanos", "1co": "1 Coríntios", "2co": "2 Coríntios", gl: "Gálatas",
  ef: "Efésios", fp: "Filipenses", cl: "Colossenses", "1ts": "1 Tessalonicenses",
  "2ts": "2 Tessalonicenses", "1tm": "1 Timóteo", "2tm": "2 Timóteo",
  tt: "Tito", fm: "Filemom", hb: "Hebreus", tg: "Tiago", "1pe": "1 Pedro",
  "2pe": "2 Pedro", "1jo": "1 João", "2jo": "2 João", "3jo": "3 João",
  jd: "Judas", ap: "Apocalipse"
};

function bookDisplayName(abbrev) {
  const a = String(abbrev || "").toLowerCase();
  return BOOK_NAME[a] || a.toUpperCase();
}

// --------------------
// 3) ENDPOINTS DA BÍBLIA
// --------------------
app.get("/api/bible/versions", (req, res) => {
  res.json({
    ok: true,
    versions: Object.keys(bibleVersions).map((id) => ({ id, name: id }))
  });
});

app.get("/api/bible/books", (req, res) => {
  const bible = getBible(req.query.version);
  if (!bible) return res.json({ ok: false, error: "no_versions_loaded" });

  res.json({
    ok: true,
    books: bible.books.map((b) => ({
      id: b.abbrev,
      name: bookDisplayName(b.abbrev)
    }))
  });
});

app.get("/api/bible/chapters", (req, res) => {
  const bible = getBible(req.query.version);
  if (!bible) return res.json({ ok: false, error: "no_versions_loaded" });

  const { bookId } = req.query;
  const book = bible.books.find((b) => String(b.abbrev).toLowerCase() === String(bookId).toLowerCase());
  if (!book) return res.json({ ok: false, error: "book_not_found" });

  res.json({ ok: true, chapters: book.chapters.map((_, i) => i + 1) });
});

app.get("/api/bible/verses", (req, res) => {
  const bible = getBible(req.query.version);
  if (!bible) return res.json({ ok: false, error: "no_versions_loaded" });

  const { bookId, chapter } = req.query;
  const book = bible.books.find((b) => String(b.abbrev).toLowerCase() === String(bookId).toLowerCase());
  if (!book) return res.json({ ok: false, error: "book_not_found" });

  const ch = book.chapters[Number(chapter) - 1];
  if (!ch) return res.json({ ok: false, error: "chapter_not_found" });

  res.json({ ok: true, verses: ch.map((_, i) => i + 1) });
});

app.get("/api/bible/passage", (req, res) => {
  const bible = getBible(req.query.version);
  if (!bible) return res.json({ ok: false, error: "no_versions_loaded" });

  const { bookId, chapter, verseStart, verseEnd } = req.query;

  const book = bible.books.find((b) => String(b.abbrev).toLowerCase() === String(bookId).toLowerCase());
  if (!book) return res.json({ ok: false, error: "book_not_found" });

  const ch = book.chapters[Number(chapter) - 1];
  if (!ch) return res.json({ ok: false, error: "chapter_not_found" });

  const vs = Number(verseStart);
  const ve = verseEnd ? Number(verseEnd) : vs;

  if (!Number.isInteger(vs) || !Number.isInteger(ve) || vs < 1 || ve < vs || ve > ch.length) {
    return res.json({ ok: false, error: "verse_not_found" });
  }

  res.json({
    ok: true,
    text: ch.slice(vs - 1, ve).join(" "),
    reference: `${bookDisplayName(book.abbrev)} ${chapter}:${verseStart}${verseEnd ? "-" + verseEnd : ""}`
  });
});

// --------------------
// 4) START
// --------------------
const port = Number(process.env.VERSO_LIVE_PORT || 3000);
server.listen(port, "0.0.0.0", () => {
  console.log("Verso Live rodando:");
  console.log(`Controle: http://localhost:${port}/control.html`);
  console.log(`Display : http://localhost:${port}/display.html`);


});
