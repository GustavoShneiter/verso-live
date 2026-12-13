if (location.protocol !== "file:") startControl();

function startControl() {
  const el = id => document.getElementById(id);
  const socket = new WebSocket(location.origin.replace(/^http/, "ws"));
  let live;
  let preview;
  let mode = "live";
  let editing = false;
  let saving = false;
  let librarySource;
  let model = { activeId: "", programs: [], hymns: [] };
  let playing;
  const player = el("player");
  const viewer = el("viewer");
  const active = () => model.programs.find(p => p.id === model.activeId);
  const items = () => active()?.items || [];
  const setStatus = message => { el("status").textContent = message; };

  async function request(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw new Error(detail.error || (response.status === 413 ? "O arquivo excede 64 MB." : "Falha ao acessar os dados do Verso Live."));
    }
    return response.json();
  }
  const jget = request;

  async function run(action) {
    const dialog = document.querySelector("dialog[open]");
    const error = dialog?.querySelector("[data-error]");
    if (error) error.textContent = "";
    try {
      await action();
    } catch (failure) {
      if (error && dialog.open) error.textContent = failure.message;
      else setStatus(failure.message);
    }
  }

  async function save(change) {
    if (saving) throw new Error("Aguarde o salvamento em andamento.");
    if (!Number.isInteger(model.revision)) throw new Error("Recarregue o painel para abrir as programações.");
    saving = true;
    try {
      const draft = structuredClone(model);
      change(draft, draft.programs.find(p => p.id === draft.activeId));
      model = await request("/api/programming", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft)
      });
    } finally {
      saving = false;
      draw();
    }
  }

  function send(patch) {
    if (socket.readyState !== WebSocket.OPEN) return setStatus("Telão desconectado. Recarregue o painel.");
    socket.send(JSON.stringify({ type: "SET_LIVE_STATE", patch }));
  }

  socket.onopen = () => { el("connection").textContent = "Conectado"; draw(); };
  socket.onclose = () => { el("connection").textContent = "Desconectado"; draw(); };
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.type !== "LIVE_STATE") return;
    if (!live) fillForm(message.liveState);
    live = message.liveState;
    draw();
  };

  function fillForm(st) {
    const t = st.theme;
    el("fontFamily").value = t.fontFamily || "Inter, system-ui, Arial";
    el("lineHeight").value = t.lineHeight || 1.12;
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

  function themePatch() {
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
        fontFamily: el("fontFamily").value,
        lineHeight: Number(el("lineHeight").value)
      }
    };
  }


  function currentVersion() { return el("version").value || "NVI"; }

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

    buildBookLookup(r.books);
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

  el("version").onchange = () => run(async () => {
    await loadBooks();
    await loadChapters();
    await loadVerses();
  });
  el("book").onchange = () => run(async () => {
    await loadChapters();
    await loadVerses();
  });
  el("chapter").onchange = () => run(loadVerses);

  // ---- Referência digitada ----
  function parseRef(raw) {
    const s = norm(raw);
    if (!s) return null;

    // Aceita: "Rm 8:28", "Romanos 2 3-8" e a forma compacta
    // "Romanos 23 8" (= Romanos 2:3-8).
    let m = s.match(/^(.+?)\s+(\d+)(?:\s*:\s*|\s+)(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!m) {
      const compact = s.match(/^(.+?)\s+(\d{2,3})$/);
      if (!compact) return null;
      const digits = compact[2];
      const split = digits.length === 2 ? 1 : 2;
      m = [s, compact[1], digits.slice(0, -split), digits.slice(-split)];
    }

    const bookPart = norm(m[1]);
    const chapter = Number(m[2]);
    const verse = Number(m[3]);
    const verseEnd = m[4] === undefined ? null : Number(m[4]);

    const compactBook = bookPart.replace(/[^a-z0-9]/g, "");
    const bookId = bookNameToId.get(bookPart) || bookNameToId.get(compactBook);

    if (!bookId || !chapter || !verse) return null;
    if (verseEnd && verseEnd < verse) return null;
    return { bookId, chapter, verse, verseEnd, compact: !s.includes(':') && !m[4] && /^.+\s+\d{2,3}\s+\d+$/.test(s) };
  }


  async function searchBible(useSelectors) {
    const ref = useSelectors ? {
      bookId: el("book").value, chapter: el("chapter").value, verse: el("verse").value
    } : parseRef(el("refInput").value);
    if (!ref) throw new Error("Digite uma referência como Romanos 8:28.");
    const version = currentVersion();
    const params = new URLSearchParams({ version, bookId: ref.bookId, chapter: ref.chapter, verseStart: ref.verse });
    if (ref.verseEnd !== null && ref.verseEnd !== undefined) params.set("verseEnd", ref.verseEnd);
    const lookup = () => jget("/api/bible/passage?" + params);
    let result = await lookup();
    if (result.error === "chapter_not_found" && ref.compact && ref.verse >= ref.chapter % 10) {
      params.set("chapter", Math.floor(ref.chapter / 10));
      params.set("verseStart", ref.chapter % 10);
      params.set("verseEnd", ref.verse);
      result = await lookup();
    }
    if (!result.ok) throw new Error("Referência não encontrada nesta versão.");
    return { kind: "bible", title: result.reference, reference: result.reference, version, text: result.text };
  }


  function button(label, action, title = label) {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = label;
    node.title = title;
    node.setAttribute("aria-label", title);
    node.onclick = action;
    return node;
  }

  function drawMonitor() {
    const isLive = mode === "live";
    const item = isLive ? live : preview;
    const placeholder = el("monitorPlaceholder");
    placeholder.hidden = !!item && (isLive || item.kind !== "audio");
    placeholder.textContent = item?.kind === "audio" ? "Faixa de áudio" : "Nenhum item preparado";
    const state = isLive ? live : { ...preview, theme: themePatch().theme };
    if (state) viewer.contentWindow?.postMessage({ type: "MONITOR_STATE", state }, location.origin);
    el("liveTab").setAttribute("aria-pressed", isLive);
    el("previewTab").setAttribute("aria-pressed", !isLive);
    el("monitorLabel").textContent = (isLive && live?.theme.blackout && "Tela preta") ||
      (isLive && live?.theme.hideText && "Texto oculto") || item?.title || item?.reference || (isLive ? "Sem conteúdo no ar" : "");
    el("preparedLabel").textContent = preview ? "Preparado: " + preview.title : "Nenhum item preparado";
    el("hideText").setAttribute("aria-pressed", !!live?.theme.hideText);
    el("blackout").setAttribute("aria-pressed", !!live?.theme.blackout);
    const connected = !!live && socket.readyState === WebSocket.OPEN;
    el("take").disabled = !connected || !preview || preview.kind === "audio";
    el("hideText").disabled = el("blackout").disabled = !connected;
    const track = preview?.kind === "audio" ? preview : null;
    el("audioControls").hidden = !track && !playing;
    el("audioLabel").textContent = playing && !player.paused ? "Reproduzindo: " + playing.title : track?.title || "";
    el("play").disabled = !track;
    el("stop").disabled = !playing;
    const index = items().findIndex(i => i.id === preview?.id);
    el("previous").disabled = index <= 0;
    el("next").disabled = index >= items().length - 1;
  }

  function draw() {
    drawMonitor();
    const select = el("programPicker");
    select.replaceChildren(...model.programs.map(p => new Option(p.name, p.id)));
    select.value = model.activeId;
    if (!model.programs.length) select.add(new Option("Nenhuma programação", ""));
    select.disabled = saving || !model.programs.length;
    el("editQueue").disabled = !items().length;
    el("editQueue").textContent = editing ? "Concluir" : "Editar";
    el("editQueue").setAttribute("aria-pressed", editing);
    const queue = el("queue");
    const focus = queue.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
    queue.replaceChildren();
    if (!items().length) {
      queue.textContent = active() ? "Roteiro vazio. Adicione itens pela biblioteca." : "Crie uma programação para montar o roteiro.";
    }
    for (const [index, item] of items().entries()) {
      const row = document.createElement("div");
      row.className = "queue-row";
      const entry = button(item.title, () => prepare(item), "Preparar " + item.title);
      entry.className = "entry";
      entry.setAttribute("aria-pressed", preview?.id === item.id);
      const kind = document.createElement("small");
      kind.textContent = (live?.itemId === item.id ? "No ar · " : "") +
        ({ bible: item.version, hymn: "Hino", audio: "MP3" }[item.kind] || "");
      entry.append(kind);
      row.append(entry);
      if (editing) {
        const tools = document.createElement("div");
        tools.className = "edit-tools";
        for (const [operation, label, name] of [["up", "↑", "Subir"], ["down", "↓", "Descer"], ["repeat", "+", "Repetir"], ["remove", "×", "Remover"]]) {
          const act = button(label, () => run(() => editItem(index, operation)), name + " " + item.title);
          act.disabled = saving || (operation === "up" && index === 0) || (operation === "down" && index === items().length - 1);
          tools.append(act);
        }
        row.append(tools);
      }
      queue.append(row);
    }
    if (focus) [...queue.querySelectorAll("button")].find(b => !b.disabled && b.getAttribute("aria-label") === focus)?.focus();
  }

  function prepare(item) {
    preview = item;
    mode = "preview";
    draw();
  }

  function step(delta) {
    const index = items().findIndex(i => i.id === preview?.id);
    const item = items()[index + delta];
    if (item) prepare(item);
  }

  function take() {
    if (el("take").disabled) return;
    if (![...el("appearance").querySelectorAll("input")].every(i => i.checkValidity())) {
      return setStatus("Confira os valores em Aparência.");
    }
    setStatus("");
    send({
      title: preview.title, text: preview.text, reference: preview.reference, version: preview.version || "",
      itemId: preview.id || null, ...themePatch()
    });
    mode = "live";
    drawMonitor();
  }

  function mask(key) {
    if (!live) return;
    send({ theme: { [key]: !live.theme[key] } });
    mode = "live";
    drawMonitor();
  }

  async function editItem(index, operation) {
    const selected = items()[index];
    await save((draft, program) => {
      const list = program.items;
      if (operation === "repeat") list.splice(index + 1, 0, { ...selected, id: crypto.randomUUID() });
      if (operation === "remove") list.splice(index, 1);
      if (operation === "up" || operation === "down") {
        const destination = index + (operation === "up" ? -1 : 1);
        list.splice(destination, 0, ...list.splice(index, 1));
      }
    });
    if (operation === "remove" && preview?.id === selected.id) prepare(items()[index] || items().at(-1));
  }

  async function addItem(item) {
    if (!active()) throw new Error("Crie uma programação para adicionar itens ao roteiro.");
    const entry = { ...item, id: crypto.randomUUID() };
    await save((draft, program) => program.items.push(entry));
    el("library").close();
    prepare(entry);
  }

  function selectProgram() {
    editing = false;
    prepare(items()[0]);
  }

  function openLibrary(source = "bible", title) {
    librarySource = source;
    const dialog = el("library");
    dialog.querySelector("[data-error]").textContent = "";
    for (const kind of ["bible", "hymns", "music"]) el(kind + "Source").hidden = source !== kind;
    dialog.querySelectorAll("[data-source]").forEach(b => b.setAttribute("aria-pressed", b.dataset.source === source));
    el("libraryTitle").textContent = title || { bible: "Bíblia", hymns: "Hinos", music: "Músicas" }[source];
    if (source === "hymns") drawHymns();
    if (!dialog.open) dialog.showModal();
    el({ bible: "refInput", hymns: "hymnName", music: "mp3" }[source]).focus();
  }

  function resultRow(item) {
    const row = document.createElement("div");
    row.className = "result";
    const title = document.createElement("strong");
    title.textContent = item.title;
    const text = document.createElement("p");
    text.textContent = item.text;
    const actions = document.createElement("div");
    actions.className = "actions";
    const add = button("Adicionar ao roteiro", () => run(() => addItem(item)));
    add.disabled = !active();
    if (!active()) add.title = "Crie uma programação para adicionar itens";
    actions.append(button("Preparar", () => { el("library").close(); prepare(item); }), add);
    row.append(title, text, actions);
    return row;
  }

  async function showBibleResult(bySelectors) {
    const results = el("bibleResults");
    results.replaceChildren();
    const item = await searchBible(bySelectors);
    if (el("library").open && librarySource === "bible") results.replaceChildren(resultRow(item));
  }

  function drawHymns() {
    el("hymnResults").replaceChildren(...model.hymns.map(resultRow));
  }

  el("hymnForm").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const reference = el("hymnName").value.trim();
      const part = el("hymnPart").value.trim();
      const text = el("lyrics").value.trim();
      if (!reference || !part || !text) throw new Error("Preencha o nome, a parte e a letra do hino.");
      const item = { kind: "hymn", title: reference + " · " + part, reference, text };
      await save(draft => {
        const index = draft.hymns.findIndex(h => norm(h.title) === norm(item.title));
        if (index < 0) draft.hymns.push(item);
        else draft.hymns[index] = item;
      });
      el("hymnPart").value = el("lyrics").value = "";
      drawHymns();
    });
  };

  el("musicForm").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      if (!active()) throw new Error("Crie uma programação para adicionar faixas.");
      const file = el("mp3").files[0];
      if (!file || !/\.mp3$/i.test(file.name)) throw new Error("Selecione um arquivo MP3.");
      const submit = event.submitter;
      submit.disabled = true;
      el("programPicker").disabled = true;
      try {
        const audio = await request("/api/audio", {
          method: "POST", headers: { "Content-Type": "audio/mpeg" }, body: file
        });
        await addItem({ kind: "audio", title: file.name.replace(/\.mp3$/i, ""), audioId: audio.id });
        el("musicForm").reset();
      } finally {
        submit.disabled = false;
        draw();
      }
    });
  };

  el("play").onclick = () => run(async () => {
    if (preview?.kind !== "audio") return;
    const track = preview;
    player.src = "/api/audio/" + track.audioId;
    playing = track;
    try {
      await player.play();
    } catch {
      if (playing === track) {
        playing = undefined;
        throw new Error("Não foi possível reproduzir esta faixa.");
      }
    } finally {
      drawMonitor();
    }
  });
  el("stop").onclick = () => {
    player.pause();
    player.removeAttribute("src");
    player.load();
    playing = undefined;
    drawMonitor();
  };
  player.onended = () => el("stop").click();

  el("find").onclick = () => openLibrary("bible", "Buscar");
  document.querySelectorAll("[data-source]").forEach(b => { b.onclick = () => openLibrary(b.dataset.source); });
  document.querySelectorAll("[data-close]").forEach(b => { b.onclick = () => b.closest("dialog").close(); });
  el("bibleSearch").onsubmit = event => { event.preventDefault(); run(() => showBibleResult(false)); };
  el("lookupSelectors").onclick = () => run(() => showBibleResult(true));
  el("newProgram").onclick = () => {
    el("createProgram").reset();
    el("programDialog").querySelector("[data-error]").textContent = "";
    el("programDialog").showModal();
  };
  el("createProgram").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const name = el("programName").value.trim();
      if (!name) throw new Error("Digite o nome da programação.");
      await save(draft => {
        draft.activeId = crypto.randomUUID();
        draft.programs.push({ id: draft.activeId, name, items: [] });
      });
      el("programDialog").close();
      selectProgram();
    });
  };
  el("programPicker").onchange = event => {
    const id = event.target.value;
    run(async () => {
      await save(draft => { draft.activeId = id; });
      selectProgram();
    });
  };
  el("editQueue").onclick = () => { editing = !editing; draw(); };
  el("liveTab").onclick = () => { mode = "live"; drawMonitor(); };
  el("previewTab").onclick = () => { mode = "preview"; drawMonitor(); };
  el("previous").onclick = () => step(-1);
  el("next").onclick = () => step(1);
  el("take").onclick = take;
  el("hideText").onclick = () => mask("hideText");
  el("blackout").onclick = () => mask("blackout");
  viewer.onload = drawMonitor;
  el("look").onclick = () => el("appearance").showModal();
  el("appearance").onchange = event => {
    if (event.target.id === "themeFile" && event.target.value) {
      el("bgImage").value = event.target.value;
      el("bgMode").value = "image";
    }
    if (event.target.checkValidity()) {
      mode = "preview";
      drawMonitor();
    }
  };

  document.addEventListener("keydown", event => {
    if (event.ctrlKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (!document.querySelector("dialog[open]")) el("find").click();
    }
    if (document.querySelector("dialog[open]") || event.target.matches("input, textarea, select, [contenteditable]")) return;
    if (event.key === "Enter" && (event.ctrlKey || !event.target.closest("button, a"))) {
      event.preventDefault();
      take();
    } else if (!event.ctrlKey && !event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }
  });

  run(async () => {
    model = await jget("/api/programming");
    preview = items()[0];
    draw();
  });
  run(initBibleUI);
  run(async () => {
    const data = await jget("/api/themes");
    el("themeFile").replaceChildren(new Option("Selecionar imagem", ""), ...data.files.map(f => new Option(f.name, f.url)));
  });
  draw();
}
