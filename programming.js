const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { randomUUID } = require("node:crypto");
const express = require("express");

const directory = process.env.VERSO_LIVE_DATA_DIR ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), "Verso Live");
const file = path.join(directory, "programacoes.json");
const media = path.join(directory, "audio");

function read() {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { revision: 0, activeId: "", programs: [], hymns: [] };
  }
}

module.exports = function registerProgramming(app) {
  app.use(["/api/programming", "/api/audio"], (req, res, next) => {
    if (["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) return next();
    res.status(403).json({ error: "Abra o painel neste computador para acessar os roteiros e MP3s locais." });
  });
  app.get("/api/programming", (req, res) => res.json(read()));
  app.put("/api/programming", express.json({ limit: "8mb" }), (req, res) => {
    const current = read();
    const { revision, activeId, programs, hymns } = req.body || {};
    if (revision !== current.revision) {
      return res.status(409).json({ error: "Roteiro atualizado em outra janela. Recarregue o painel." });
    }
    if (!Array.isArray(programs) || !Array.isArray(hymns) || typeof activeId !== "string") {
      return res.status(400).json({ error: "Dados da programação inválidos." });
    }
    const saved = { revision: revision + 1, activeId, programs, hymns };
    fs.mkdirSync(directory, { recursive: true });
    const temporary = file + ".tmp";
    fs.writeFileSync(temporary, JSON.stringify(saved), "utf8");
    fs.renameSync(temporary, file);
    res.json(saved);
  });

  app.post("/api/audio", express.raw({ type: "audio/mpeg", limit: "64mb" }), (req, res) => {
    const bytes = req.body;
    const hasFrame = bytes?.[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    if (!Buffer.isBuffer(bytes) || bytes.length < 4 || (!hasFrame && bytes.toString("ascii", 0, 3) !== "ID3")) {
      return res.status(400).json({ error: "Selecione um arquivo MP3 válido." });
    }
    const id = randomUUID();
    fs.mkdirSync(media, { recursive: true });
    fs.writeFileSync(path.join(media, id + ".mp3"), bytes);
    res.json({ id });
  });
  app.get("/api/audio/:id", (req, res) => {
    if (!/^[a-f0-9-]{36}$/.test(req.params.id)) return res.sendStatus(404);
    res.type("audio/mpeg").sendFile(req.params.id + ".mp3", { root: media });
  });
};
