const ws = new WebSocket(`ws://${location.host}`);
const el = (id) => document.getElementById(id);

const statusEl = el("status");
const connDot = el("connDot");
const connText = el("connText");

function setStatus(t) { if (statusEl) statusEl.textContent = t; }
function setConn(text, ok) {
  if (connText) connText.textContent = text;
  if (connDot) connDot.classList.toggle("ok", !!ok);
}

let liveState = null;

ws.onopen = () => setConn("Conectado", true);
ws.onclose = () => setConn("Desconectado (recarregue)", false);
ws.onerror = () => setConn("Erro na conexão", false);

ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.type === "LIVE_STATE") {
    liveState = msg.liveState;
    fillForm(liveState);
  }
};

function sendPatch(patch) {
  ws.send(JSON.stringify({ type: "SET_LIVE_STATE", patch }));
}

function fillForm(st) {
  el("reference").value = st.reference || "";
  el("version").value = st.version || "NVI";
  el("text").value = st.text || "";

  const t = st.theme || {};
  el("layout").value = t.layout || "center";
  el("transition").value = t.transition || "fade";
  el("fontSize").value = t.fontSize ?? 72;
  el("referenceSize").value = t.referenceSize ?? 26;
  el("textAlign").value = t.textAlign || "center";
  el("textColor").value = t.textColor || "#ffffff";
  el("stroke").value = String(t.stroke ?? true);
  el("strokeWidth").value = t.strokeWidth ?? 6;
  el("shadow").value = String(t.shadow ?? true);
  el("showReference").value = String(t.showReference ?? true);

  el("bgMode").value = t.bgMode || "image";
  el("overlayStrength").value = t.overlayStrength ?? 0.45;
  el("bgSolid").value = t.bgSolid || "#0b0f1a";
  el("bgGradientA").value = t.bgGradientA || "#0b0f1a";
  el("bgGradientB").value = t.bgGradientB || "#1b2a4a";
  el("bgImage").value = t.bgImage || "";
}

function themePatch(extra = {}) {
  return {
    theme: {
      layout: el("layout").value,
      transition: el("transition").value,
      fontSize: Number(el("fontSize").value),
      referenceSize: Number(el("referenceSize").value),
      textAlign: el("textAlign").value,
      textColor: el("textColor").value,
      stroke: el("stroke").value === "true",
      strokeWidth: Number(el("strokeWidth").value),
      strokeColor: "#000000",
      shadow: el("shadow").value === "true",
      showReference: el("showReference").value === "true",
      bgMode: el("bgMode").value,
      overlayStrength: Number(el("overlayStrength").value),
      bgSolid: el("bgSolid").value,
      bgGradientA: el("bgGradientA").value,
      bgGradientB: el("bgGradientB").value,
      bgImage: el("bgImage").value || "",
      blackout: false,
      whiteout: false,
      ...extra
    }
  };
}

async function jget(url) {
  const r = await fetch(url);
  return r.json();
}

function currentVersion() { return el("version").value || "NVI"; }

let booksCache = [];
let bookNameToId = new Map();

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildBookLookup(books) {
  bookNameToId = new Map();
  for (const b of books) {
    bookNameToId.set(norm(b.name), b.id);
    const compact = norm(b.name).replace(/[^a-z0-9]/g, "");
    if (compact) bookNameToId.set(compact, b.id);
    bookNameToId.set(norm(b.id), b.id);
  }
}

async function loadVersions() {
  const r = await jget("/api/bible/versions");
  if (!r.ok) return;
  const vSel = el("version");
  const current = vSel.value || "NVI";
  vSel.innerHTML = r.versions.map(v => `<option value="${v.id}">${v.name}</option>`).join("");
  vSel.value = current;
}

async function loadBooks() {
  const v = currentVersion();
  const r = await jget(`/api/bible/books?version=${encodeURIComponent(v)}`);
  if (!r.ok) return;

  booksCache = r.books;
  buildBookLookup(booksCache);
  el("book").innerHTML = r.books.map(b => `<option value="${b.id}">${b.name}</option>`).join("");
}

async function loadChapters() {
  const v = currentVersion();
  const bookId = el("book").value;
  const r = await jget(`/api/bible/chapters?version=${encodeURIComponent(v)}&bookId=${encodeURIComponent(bookId)}`);
  if (!r.ok) return;
  el("chapter").innerHTML = r.chapters.map(n => `<option value="${n}">${n}</option>`).join("");
}

async function loadVerses() {
  const v = currentVersion();
  const bookId = el("book").value;
  const chapter = el("chapter").value;
  const r = await jget(`/api/bible/verses?version=${encodeURIComponent(v)}&bookId=${encodeURIComponent(bookId)}&chapter=${encodeURIComponent(chapter)}`);
  if (!r.ok) return;
  el("verse").innerHTML = r.verses.map(n => `<option value="${n}">${n}</option>`).join("");
}

async function initBibleUI() {
  await loadVersions();
  await loadBooks();
  await loadChapters();
  await loadVerses();
}

el("version").addEventListener("change", async () => {
  await loadBooks(); await loadChapters(); await loadVerses();
  setStatus("📚 Versão trocada.");
});

el("book").addEventListener("change", async () => {
  await loadChapters(); await loadVerses();
});

el("chapter").addEventListener("change", loadVerses);

// ---- Referência digitada ----
function parseRef(raw) {
  const s = norm(raw);
  if (!s) return null;

  // Aceita: "Rm 8:28", "Romanos 2 3-8" e a forma compacta
  // "Romanos 23 8" (= Romanos 2:3-8).
  let m = s.match(/^(.+?)\s+(\d+)\s*[:]\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/);
  let compactEnd = null;

  if (!m) {
    m = s.match(/^(.+?)\s+(\d{2,3})\s+(\d+)\s*$/);
    if (m) {
      const compact = m[2];
      // Na forma "23 8", o último dígito é o verso inicial:
      // capítulo 2, verso 3, até o verso 8.
      m = [m[0], m[1], compact.slice(0, -1), compact.slice(-1), m[3]];
      compactEnd = Number(m[4]);
    }
  }

  if (!m) {
    // Também permite a forma habitual sem dois-pontos: "João 3 16".
    m = s.match(/^(.+?)\s+(\d+)\s+(\d+)(?:\s*[-–]\s*(\d+))?\s*$/);
  }

  if (!m) {
    // E a forma compacta de um único endereço: "João 316" (= João 3:16).
    m = s.match(/^(.+?)\s+(\d{2,3})\s*$/);
    if (m) {
      const compact = m[2];
      const verseDigits = compact.length === 2 ? 1 : 2;
      m = [m[0], m[1], compact.slice(0, -verseDigits), compact.slice(-verseDigits), undefined];
    }
  }

  if (!m) return null;

  const bookPart = norm(m[1]);
  const chapter = Number(m[2]);
  const verse = Number(m[3]);
  const verseEnd = compactEnd || (m[4] ? Number(m[4]) : null);

  const compactBook = bookPart.replace(/[^a-z0-9]/g, "");
  const bookId = bookNameToId.get(bookPart) || bookNameToId.get(compactBook);

  if (!bookId || !chapter || !verse) return null;
  if (verseEnd && verseEnd < verse) return null;
  return { bookId, chapter, verse, verseEnd };
}

async function applyRefToSelectors(parsed) {
  el("book").value = parsed.bookId;
  await loadChapters();
  el("chapter").value = String(parsed.chapter);
  await loadVerses();
  el("verse").value = String(parsed.verse);
}

async function fetchAndLiveFromSelectors() {
  const v = currentVersion();
  const bookId = el("book").value;
  const chapter = el("chapter").value;
  const verse = el("verse").value;

  const verseEnd = window.selectedVerseEnd;
  const endParam = verseEnd ? `&verseEnd=${encodeURIComponent(verseEnd)}` : "";
  const r = await jget(`/api/bible/passage?version=${encodeURIComponent(v)}&bookId=${encodeURIComponent(bookId)}&chapter=${encodeURIComponent(chapter)}&verseStart=${encodeURIComponent(verse)}${endParam}`);
  if (!r.ok) return setStatus("⚠️ Não consegui buscar esse verso.");

  el("reference").value = r.reference;
  el("text").value = r.text;

  sendPatch({
    reference: r.reference,
    version: v,
    text: r.text,
    ...themePatch()
  });

  setStatus("📡 Verso buscado e enviado.");
}

let refTimer = null;
el("refInput").addEventListener("input", () => {
  clearTimeout(refTimer);
  refTimer = setTimeout(async () => {
    const p = parseRef(el("refInput").value);
    if (!p) return;
    window.selectedVerseEnd = p.verseEnd || null;
    try {
      await applyRefToSelectors(p);
      setStatus("✅ Referência reconhecida. Pronto.");
    } catch {}
  }, 250);
});

el("refInput").addEventListener("keydown", async (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const p = parseRef(el("refInput").value);
  if (!p) return setStatus("⚠️ Formato inválido. Ex: Rm 8:28");
  await applyRefToSelectors(p);
  window.selectedVerseEnd = p.verseEnd || null;
  await fetch("/api/themes")

  await fetchAndLiveFromSelectors();
});

el("fetchAndLive").addEventListener("click", fetchAndLiveFromSelectors);

el("applyTheme").addEventListener("click", () => {
  sendPatch(themePatch());
  setStatus("🎨 Tema aplicado (sem alterar texto).");
});

// ---- Temas pela pasta (assets/themes) ----
async function loadThemeFiles() {
  const sel = el("themeFile");
  if (!sel) return;

  const r = await jget("/api/themes");
  if (!r.ok) {
    sel.innerHTML = `<option value="">(erro ao carregar)</option>`;
    return;
  }

  const files = r.files || [];
  sel.innerHTML = `<option value="">(selecionar)</option>` +
    files.map(f => `<option value="${f.url}">${f.name}</option>`).join("");
}

el("themeFile").addEventListener("change", () => {
  const v = el("themeFile").value;
  if (!v) return;
  el("bgImage").value = v;
  el("bgMode").value = "image";
  setStatus("🖼 Tema selecionado. Clique em “Aplicar só o tema”.");
});

// init
initBibleUI();
loadThemeFiles();
