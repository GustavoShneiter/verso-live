const ws = new WebSocket(`ws://${location.host}`);

const bg = document.getElementById("bg");
const overlay = document.getElementById("overlay");
const hud = document.getElementById("hud");

const center = document.getElementById("center");
const lower = document.getElementById("lower");
const split = document.getElementById("split");

const slots = {
  center: {
    text: document.getElementById("text_center"),
    ref: document.getElementById("ref_center")
  },
  lowerthird: {
    text: document.getElementById("text_lower"),
    ref: document.getElementById("ref_lower")
  },
  split: {
    text: document.getElementById("text_split"),
    ref: document.getElementById("ref_split"),
    version: document.getElementById("version_split")
  }
};

function showLayout(layout) {
  center.style.display = "none";
  lower.style.display = "none";
  split.style.display = "none";

  if (layout === "lowerthird") lower.style.display = "grid";
  else if (layout === "split") split.style.display = "grid";
  else center.style.display = "grid";
}

function applyBackground(theme) {
  if (theme.blackout) {
    bg.style.background = "#000";
    overlay.style.background = "rgba(0,0,0,0)";
    return;
  }
  if (theme.whiteout) {
    bg.style.background = "#fff";
    overlay.style.background = "rgba(0,0,0,0)";
    return;
  }

  if (theme.bgMode === "solid") {
    bg.style.background = theme.bgSolid || "#0b0f1a";
  } else if (theme.bgMode === "gradient") {
    bg.style.background = `linear-gradient(135deg, ${theme.bgGradientA}, ${theme.bgGradientB})`;
  } else if (theme.bgMode === "image" && theme.bgImage) {
    bg.style.background = `url("${theme.bgImage}") center/cover no-repeat`;
  }

  const strength = typeof theme.overlayStrength === "number" ? theme.overlayStrength : 0.45;
  overlay.style.background = `rgba(0,0,0,${strength})`;
}

function applyTypography(theme) {
  const targets = document.querySelectorAll(".display-text, .display-ref");
  targets.forEach((el) => {
    el.style.fontFamily = theme.fontFamily;
    el.style.color = theme.textColor || "#fff";
    el.style.textAlign = theme.textAlign || "center";
  });

  document.querySelectorAll(".display-text").forEach((el) => {
    el.style.fontSize = `${theme.fontSize || 72}px`;
    el.style.lineHeight = theme.lineHeight || 1.12;

    if (theme.shadow) el.style.textShadow = "0 12px 30px rgba(0,0,0,.65)";
    else el.style.textShadow = "none";

    if (theme.stroke) {
      el.style.webkitTextStroke = `${theme.strokeWidth || 6}px ${theme.strokeColor || "#000"}`;
      el.style.paintOrder = "stroke fill";
    } else {
      el.style.webkitTextStroke = "0px transparent";
    }
  });

  document.querySelectorAll(".display-ref").forEach((el) => {
    el.style.fontSize = `${theme.referenceSize || 26}px`;
    el.style.opacity = theme.showReference ? "0.92" : "0";
    el.style.display = theme.showReference ? "block" : "none";
    if (theme.shadow) el.style.textShadow = "0 10px 22px rgba(0,0,0,.6)";
    else el.style.textShadow = "none";
  });
}

function animateIn(transition) {
  const stage = document.getElementById("stage");
  stage.classList.remove("fade-in", "slide-in");
  if (transition === "fade") stage.classList.add("fade-in");
  if (transition === "slide") stage.classList.add("slide-in");
}

function render(st) {
  const theme = st.theme || {};
  const layout = theme.layout || "center";

  showLayout(layout);
  applyBackground(theme);
  applyTypography(theme);
  animateIn(theme.transition || "fade");

  // HUD opcional
  hud.style.display = "none";

  const refText = `${st.reference || ""}${st.version ? " (" + st.version + ")" : ""}`.trim();

  if (layout === "split") {
    slots.split.text.textContent = st.text || "";
    slots.split.ref.textContent = st.reference || "";
    slots.split.version.textContent = st.version ? `Versão: ${st.version}` : "";
  } else if (layout === "lowerthird") {
    slots.lowerthird.text.textContent = st.text || "";
    slots.lowerthird.ref.textContent = refText;
  } else {
    slots.center.text.textContent = st.text || "";
    slots.center.ref.textContent = refText;
  }
}

ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.type === "LIVE_STATE") render(msg.liveState);
};

// Atalhos no display (opcional, mas útil no telão)
document.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "f") {
    document.documentElement.requestFullscreen?.();
  }
});
