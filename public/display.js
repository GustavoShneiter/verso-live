if (location.protocol !== "file:") {
  const stage = document.getElementById("stage");
  const content = document.getElementById("content");
  const verse = document.getElementById("verse");
  const reference = document.getElementById("reference");
  const bg = document.getElementById("bg");
  const overlay = document.getElementById("overlay");
  let previous;
  let animation;

  function fit() {
    if (!previous || content.hidden) return;
    const scale = Math.min(stage.clientWidth / 1280, stage.clientHeight / 720);
    const normalSize = (previous.theme.fontSize || 72) * scale;
    const heightLimit = stage.clientHeight * (previous.theme.layout === "lowerthird" ? .4 : .82);
    let size = normalSize;
    reference.style.fontSize = (previous.theme.referenceSize || 26) * scale + "px";
    verse.style.fontSize = size + "px";
    while (content.offsetHeight > heightLimit && size > 5) {
      size *= .88;
      verse.style.fontSize = size + "px";
    }
    verse.style.webkitTextStrokeWidth = previous.theme.stroke ? (previous.theme.strokeWidth ?? 6) * scale + "px" : "0px";
  }

  function render(state) {
    const t = state.theme || {};
    const changed = !previous || state.itemId !== previous.itemId || state.text !== previous.text || state.reference !== previous.reference;
    const masked = t.blackout || t.whiteout;
    stage.dataset.layout = t.layout || "center";
    stage.dataset.mask = t.blackout ? "black" : t.whiteout ? "white" : "none";
    stage.style.color = t.textColor || "#fff";
    stage.style.fontFamily = t.fontFamily || "system-ui, sans-serif";
    bg.style.background = t.bgSolid || "#14161a";
    if (t.bgMode === "gradient") bg.style.backgroundImage = `linear-gradient(180deg, ${t.bgGradientA}, ${t.bgGradientB})`;
    if (t.bgMode === "image" && t.bgImage) bg.style.backgroundImage = `url(${JSON.stringify(t.bgImage)})`;
    overlay.style.opacity = t.overlayStrength ?? 0;
    content.hidden = !!(masked || t.hideText || (!state.text && !state.reference));
    verse.textContent = state.text || "";
    reference.textContent = state.reference || "";
    reference.hidden = !state.reference || t.showReference === false;
    content.style.textAlign = t.textAlign || (t.layout === "split" ? "left" : "center");
    verse.style.lineHeight = t.lineHeight || 1.12;
    verse.style.webkitTextStrokeColor = t.strokeColor || "#000";
    verse.style.textShadow = t.shadow ? "0 8px 22px #0009" : "none";
    previous = { ...state, theme: t };
    fit();
    if (changed || content.hidden) animation?.cancel();
    if (changed && !content.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const motion = t.transition === "slide" ? [{ opacity: 0, translate: "0 12px" }, { opacity: 1, translate: "0 0" }] :
        [{ opacity: 0 }, { opacity: 1 }];
      if (t.transition === "fade" || t.transition === "slide") animation = content.animate(motion, 220);
    }
  }

  new ResizeObserver(fit).observe(stage);
  const monitor = window.parent !== window && new URLSearchParams(location.search).has("monitor");
  if (monitor) {
    window.addEventListener("message", event => {
      if (event.origin === location.origin && event.source === parent && event.data?.type === "MONITOR_STATE") render(event.data.state);
    });
  } else {
    function connect() {
      const socket = new WebSocket(location.origin.replace(/^http/, "ws"));
      socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.type === "LIVE_STATE") render(message.liveState);
      };
      socket.onclose = () => setTimeout(connect, 1500);
    }
    connect();
    document.addEventListener("keydown", event => {
      if (event.key.toLowerCase() !== "f" || event.ctrlKey || event.altKey || event.metaKey) return;
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
    });
  }
}
