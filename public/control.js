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
  let editorId;
  let itemDraft;
  let model = { activeId: "", programs: [], hymns: [] };
  let playing;
  const player = el("player");
  const viewer = el("viewer");
  const active = () => model.programs.find(p => p.id === model.activeId);
  const items = () => active()?.items || [];
  const programById = id => model.programs.find(program => program.id === id);
  const targetProgram = () => el("programEditor").open ? programById(editorId) : active();
  const projectable = item => item?.kind === "bible" || item?.kind === "hymn";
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
    const dialog = document.activeElement?.closest("dialog[open]") || document.querySelector("dialog[open]");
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
      change(draft);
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

  socket.onopen = draw;
  socket.onclose = () => { setStatus("Conexão com o telão perdida. Recarregue o painel."); draw(); };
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
    placeholder.hidden = !!item && (isLive || projectable(item));
    placeholder.textContent = ({ audio: "Faixa de áudio", schedule: "Horário do roteiro" })[item?.kind] || "Nenhum item preparado";
    const state = isLive ? live : { ...preview, theme: themePatch().theme };
    if (state) viewer.contentWindow?.postMessage({ type: "MONITOR_STATE", state }, location.origin);
    el("liveTab").setAttribute("aria-pressed", isLive);
    el("previewTab").setAttribute("aria-pressed", !isLive);
    el("monitorLabel").textContent = (isLive && live?.theme.blackout && "Tela preta") ||
      (isLive && live?.theme.hideText && "Texto oculto") || item?.title || item?.reference || (isLive ? "Sem conteúdo no ar" : "");
    el("preparedLabel").textContent = preview ? "Preparado: " + [preview.time, preview.title].filter(Boolean).join(" · ") : "Nenhum item preparado";
    el("hideText").setAttribute("aria-pressed", !!live?.theme.hideText);
    el("blackout").setAttribute("aria-pressed", !!live?.theme.blackout);
    const connected = !!live && socket.readyState === WebSocket.OPEN;
    el("take").disabled = !connected || !projectable(preview);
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
    renderQueue(el("queue"), active(), editing);
    if (el("programEditor").open) renderQueue(el("editorQueue"), programById(editorId), true);
  }

  function renderQueue(queue, program, canEdit) {
    const list = program?.items || [];
    const inEditor = queue.id === "editorQueue";
    const focus = queue.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null;
    queue.replaceChildren();
    if (!list.length) {
      queue.textContent = program ? "Roteiro vazio." : "Crie uma programação para montar o roteiro.";
    }
    for (const [index, item] of list.entries()) {
      const row = document.createElement("div");
      row.className = "queue-row";
      const entry = inEditor
        ? button(item.title, () => openItemEditor(item, program.id, true), "Editar " + item.title)
        : button(item.title, () => prepare(item), "Preparar " + item.title);
      entry.className = "entry";
      if (!inEditor) entry.setAttribute("aria-pressed", preview?.id === item.id);
      const kind = document.createElement("small");
      kind.textContent = [live?.itemId === item.id && "No ar", item.time,
        ({ bible: item.version, hymn: "Letra", audio: "MP3", schedule: "Horário" })[item.kind]].filter(Boolean).join(" · ");
      entry.append(kind);
      if (item.note) {
        const note = document.createElement("small");
        note.className = "item-note";
        note.textContent = item.note;
        entry.append(note);
      }
      row.append(entry);
      if (canEdit) {
        const tools = document.createElement("div");
        tools.className = "edit-tools";
        if (!inEditor) tools.append(button("Editar", () => openItemEditor(item, program.id, true), "Editar " + item.title));
        for (const [operation, label, name] of [["up", "↑", "Subir"], ["down", "↓", "Descer"], ["repeat", "+", "Repetir"], ["remove", "×", "Remover"]]) {
          const act = button(label, () => run(() => editItem(program.id, item.id, operation)), name + " " + item.title);
          act.disabled = saving || (operation === "up" && index === 0) || (operation === "down" && index === list.length - 1);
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

  async function editItem(programId, itemId, operation) {
    await save(draft => {
      const list = draft.programs.find(program => program.id === programId).items;
      const index = list.findIndex(item => item.id === itemId);
      const selected = list[index];
      if (operation === "repeat") list.splice(index + 1, 0, { ...selected, id: crypto.randomUUID() });
      if (operation === "remove") list.splice(index, 1);
      if (operation === "up" || operation === "down") {
        const destination = index + (operation === "up" ? -1 : 1);
        list.splice(destination, 0, ...list.splice(index, 1));
      }
    });
    if (operation === "remove" && preview?.id === itemId) prepare(items()[0]);
  }

  function openItemEditor(item, programId, existing = false, audioFile = null) {
    itemDraft = { item, programId, existing, audioFile };
    el("itemEditorTitle").textContent = existing ? "Editar item" : item.kind === "schedule" ? "Adicionar horário" : "Adicionar ao roteiro";
    el("saveItem").textContent = existing ? "Salvar item" : "Adicionar ao roteiro";
    el("itemTitle").value = item.title;
    el("itemTime").value = item.time || "";
    el("itemNote").value = item.note || "";
    el("itemTextFields").hidden = !projectable(item);
    el("itemReference").value = item.reference || "";
    el("itemText").value = item.text || "";
    clearError("itemEditor");
    el("itemEditor").showModal();
  }

  const clearError = id => { el(id).querySelector("[data-error]").textContent = ""; };

  el("itemDetails").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const { item, programId, existing, audioFile } = itemDraft;
      const entry = {
        ...item, id: item.id || crypto.randomUUID(),
        title: el("itemTitle").value.trim(),
        time: el("itemTime").value,
        note: el("itemNote").value.trim()
      };
      if (!entry.title) throw new Error("Digite o título do item.");
      if (projectable(item)) {
        entry.reference = el("itemReference").value.trim();
        entry.text = el("itemText").value.trim();
        if (!entry.text) throw new Error("Digite o texto para projeção.");
      }
      el("saveItem").disabled = true;
      try {
        if (audioFile && !item.audioId) {
          const audio = await request("/api/audio", {
            method: "POST", headers: { "Content-Type": "audio/mpeg" }, body: audioFile
          });
          item.audioId = audio.id;
        }
        if (item.audioId) entry.audioId = item.audioId;
        await save(draft => {
          const list = draft.programs.find(program => program.id === programId).items;
          if (existing) list[list.findIndex(row => row.id === item.id)] = entry;
          else list.push(entry);
        });
        el("itemEditor").close();
        if (el("library").open) el("library").close();
        if (audioFile) el("musicForm").reset();
        if (model.activeId === programId && (preview?.id === entry.id || (!existing && !el("programEditor").open))) {
          prepare(entry);
        }
      } finally {
        el("saveItem").disabled = false;
      }
    });
  };

  function selectProgram() {
    editing = false;
    prepare(items()[0]);
  }

  function openLibrary(source = "bible", title) {
    librarySource = source;
    const dialog = el("library");
    dialog.querySelector("[data-error]").textContent = "";
    for (const kind of ["bible", "music"]) el(kind + "Source").hidden = source !== kind;
    dialog.querySelectorAll("[data-source]").forEach(b => b.setAttribute("aria-pressed", b.dataset.source === source));
    el("libraryTitle").textContent = title || { bible: "Bíblia", music: "Músicas" }[source];
    if (source === "music") drawHymns();
    if (source === "bible") el("bibleResults").replaceChildren();
    if (!dialog.open) dialog.showModal();
    el(source === "bible" ? "refInput" : "hymnName").focus();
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
    const program = targetProgram();
    const add = button("Adicionar ao roteiro", () => openItemEditor(item, program.id));
    add.disabled = !program;
    if (!program) add.title = "Crie uma programação para adicionar itens";
    if (!el("programEditor").open) actions.append(button("Preparar", () => { el("library").close(); prepare(item); }));
    actions.append(add);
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
      if (!reference || !part || !text) throw new Error("Preencha o nome, a parte e a letra da música.");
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
    run(() => {
      const program = targetProgram();
      if (!program) throw new Error("Crie uma programação para adicionar faixas.");
      const file = el("mp3").files[0];
      if (!file || !/\.mp3$/i.test(file.name)) throw new Error("Selecione um arquivo MP3.");
      openItemEditor({ kind: "audio", title: file.name.replace(/\.mp3$/i, "").slice(0, 200) }, program.id, false, file);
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
      openProgramEditor(model.activeId);
    });
  };

  function openProgramEditor(id) {
    const program = programById(id);
    if (!program) return;
    editorId = id;
    el("editProgramName").value = program.name;
    el("programTime").value = program.time || "";
    el("programNote").value = program.note || "";
    clearError("programEditor");
    renderQueue(el("editorQueue"), program, true);
    if (el("programManager").open) el("programManager").close();
    el("programEditor").showModal();
  }

  el("managePrograms").onclick = () => {
    const list = el("programList");
    list.replaceChildren(...model.programs.map(program => {
      const entry = button([program.time, program.name].filter(Boolean).join(" · "),
        () => openProgramEditor(program.id), "Editar " + program.name);
      entry.className = "entry";
      return entry;
    }));
    if (!model.programs.length) list.textContent = "Nenhuma programação.";
    el("programManager").showModal();
  };
  el("addContent").onclick = () => openLibrary("bible", "Adicionar conteúdo");
  el("addSchedule").onclick = () => openItemEditor({ kind: "schedule", title: "" }, editorId);
  el("programDetails").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const name = el("editProgramName").value.trim();
      if (!name) throw new Error("Digite o nome da programação.");
      await save(draft => {
        const program = draft.programs.find(entry => entry.id === editorId);
        program.name = name;
        program.time = el("programTime").value;
        program.note = el("programNote").value.trim();
      });
      el("editorTitle").textContent = "Programação salva";
    });
  };
  el("programDetails").oninput = () => { el("editorTitle").textContent = "Editar programação"; };
  el("programEditor").onclose = () => { el("editorTitle").textContent = "Editar programação"; };
  el("deleteProgram").onclick = () => {
    el("deleteDescription").textContent = "O roteiro de “" + programById(editorId).name + "” será removido.";
    clearError("deleteDialog");
    el("deleteDialog").showModal();
  };
  el("confirmDelete").onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const deletingActive = model.activeId === editorId;
      await save(draft => {
        draft.programs = draft.programs.filter(program => program.id !== editorId);
        if (deletingActive) draft.activeId = draft.programs[0]?.id || "";
      });
      el("deleteDialog").close();
      el("programEditor").close();
      if (deletingActive) selectProgram();
      el("managePrograms").click();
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
