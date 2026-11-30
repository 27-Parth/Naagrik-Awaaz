// Nagrik Awaaz server: serves the app and a tiny shared complaints API.
// No dependencies. Data is one JSON file in DATA_DIR (a Docker volume).
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = +process.env.PORT || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "complaints.json");
// The React app, built by Vite: public/ in Docker, web/dist/ when run from the source folder.
const PUBLIC = process.env.PUBLIC_DIR || [path.join(__dirname, "public"), path.join(__dirname, "web", "dist")].find(d => fs.existsSync(path.join(d, "index.html"))) || __dirname;
if (PUBLIC === __dirname) console.warn("No built front end found. Run: cd web && npm install && npm run build");
const PAGE = path.join(PUBLIC, "index.html");
const TYPES = { ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".json": "application/json", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
const MAX_BODY = 256 * 1024;
const STATUSES = ["Submitted", "Assigned", "In progress", "Resolved"];
const asr = require("./asr.js");
const ASR_ON = process.env.ASR !== "off" && asr.available();
if (ASR_ON) setImmediate(() => asr.load()); else console.log("Speech server off (no model in ./models). Browsers will use their own voice input.");
const MAX_AUDIO = 16000 * 2 * 31; // 31 s of 16 kHz 16-bit mono
let asrBusy = Promise.resolve();
const tts = require("./tts.js");
const TTS_LANGS = process.env.TTS === "off" ? [] : tts.langsAvailable();
if (TTS_LANGS.length) { console.log("Voices:", TTS_LANGS.join(", ")); setImmediate(() => TTS_LANGS.forEach(l => tts.voice(l).catch(e => console.warn("voice", l, e.message)))); }
const ttsCache = new Map(); // text -> wav, so repeated read-backs are instant
let ttsBusy = Promise.resolve();

fs.mkdirSync(DATA_DIR, { recursive: true });
let items = [];
try { items = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); if (!Array.isArray(items)) items = []; } catch { items = []; }

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(items));
    fs.renameSync(tmp, DB_FILE);
  }, 50);
}

const clients = new Set();
function broadcast(kind, ref) {
  const msg = `data: ${JSON.stringify({ kind, ref, at: Date.now() })}\n\n`;
  for (const res of clients) { try { res.write(msg); } catch {} }
}

function send(res, code, body, type = "application/json; charset=utf-8") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readJSON(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > MAX_BODY) { reject(new Error("too big")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}
const str = (v, n = 500) => (typeof v === "string" ? v.slice(0, n) : "");
const validRef = r => typeof r === "string" && /^[A-Z]{2,6}(-[A-Z]{2})?-\d{6}-\d{4}$/.test(r);

function clean(rec) {
  if (!rec || !validRef(rec.ref)) return null;
  // Keep the client's record shape but cap string sizes and list lengths.
  const out = JSON.parse(JSON.stringify(rec, (k, v) => (typeof v === "string" ? v.slice(0, 1000) : v)));
  if (!STATUSES.includes(out.status)) out.status = "Submitted";
  out.voices = Array.isArray(out.voices) ? out.voices.slice(0, 200) : [];
  out.history = Array.isArray(out.history) ? out.history.slice(0, 50) : [];
  out.reporters = Math.max(1, Math.min(10000, +out.reporters || 1));
  return out;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname.replace(/\/+$/, "") || "/";
  try {
    if (p === "/" || p === "/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "Permissions-Policy": "microphone=(self), geolocation=(self)" });
      return fs.createReadStream(PAGE).pipe(res);
    }
    if (req.method === "GET" && !p.startsWith("/api/") && path.extname(p)) { // built assets, fonts, map images
      const f = path.normalize(path.join(PUBLIC, p));
      if (PUBLIC === __dirname && !p.startsWith("/vendor/")) return send(res, 404, { error: "not found" }); // never serve server files
      if (!f.startsWith(PUBLIC + path.sep) || !TYPES[path.extname(f)] || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, 404, { error: "not found" });
      // Vite puts a content hash in /assets/ file names, so those can be cached for a long time.
      res.writeHead(200, { "Content-Type": TYPES[path.extname(f)], "Cache-Control": p.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=86400", "X-Content-Type-Options": "nosniff" });
      return fs.createReadStream(f).pipe(res);
    }
    if (p === "/api/health") return send(res, 200, { ok: true, complaints: items.length, asr: ASR_ON && asr.load() ? ["hi", "en", "kn"] : [], tts: TTS_LANGS });
    if (p === "/api/tts" && req.method === "POST") {
      const b = await readJSON(req);
      const lang = TTS_LANGS.includes(b.lang) ? b.lang : null, text = str(b.text, 600).trim(), voice = b.voice === "male" ? "male" : "female";
      if (!lang || !text) return send(res, 400, { error: "no voice for that language" });
      const key = `${lang}|${voice}|${text}`;
      let wav = ttsCache.get(key);
      if (!wav) {
        const job = ttsBusy.then(() => tts.synth(text, lang, voice)); ttsBusy = job.catch(() => {});
        wav = await job; ttsCache.set(key, wav); if (ttsCache.size > 200) ttsCache.delete(ttsCache.keys().next().value);
      }
      res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": wav.length, "Cache-Control": "no-store" });
      return res.end(wav);
    }
    if (p === "/api/asr" && req.method === "POST") {
      if (!ASR_ON || !asr.load()) return send(res, 503, { error: "speech server off" });
      const lang = ["hi", "en", "kn"].includes(url.searchParams.get("lang")) ? url.searchParams.get("lang") : "hi";
      const buf = await new Promise((resolve, reject) => { const c = []; let n = 0; req.on("data", d => { n += d.length; if (n > MAX_AUDIO) { reject(new Error("too long")); req.destroy(); } else c.push(d); }); req.on("end", () => resolve(Buffer.concat(c))); req.on("error", reject); });
      if (buf.length < 3200) return send(res, 400, { error: "too short" });
      const pcm = new Int16Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + (buf.length & ~1)));
      // one decode at a time keeps memory flat on a small server
      const job = asrBusy.then(() => asr.transcribe(pcm, lang)); asrBusy = job.catch(() => {});
      return send(res, 200, await job);
    }
    if (p === "/api/complaints" && req.method === "GET") return send(res, 200, items);
    if (p === "/api/complaints" && req.method === "POST") {
      const rec = clean(await readJSON(req));
      if (!rec) return send(res, 400, { error: "bad complaint" });
      const i = items.findIndex(x => x.ref === rec.ref);
      if (i >= 0) return send(res, 200, items[i]); // idempotent: offline retries are safe
      items.unshift(rec); if (items.length > 5000) items.length = 5000;
      save(); broadcast("created", rec.ref);
      return send(res, 201, rec);
    }
    if (p === "/api/seed" && req.method === "POST") {
      const body = await readJSON(req);
      if (items.length) return send(res, 409, { error: "not empty" });
      items = (Array.isArray(body) ? body : []).map(clean).filter(Boolean).slice(0, 500);
      save(); broadcast("reset");
      return send(res, 200, { ok: true, count: items.length });
    }
    if (p === "/api/reset" && req.method === "POST") {
      items = []; save(); broadcast("reset");
      return send(res, 200, { ok: true });
    }
    const m = p.match(/^\/api\/complaints\/([A-Z0-9-]+)(\/voice)?$/);
    if (m) {
      const rec = items.find(x => x.ref === m[1]);
      if (!rec) return send(res, 404, { error: "not found" });
      if (req.method === "GET" && !m[2]) return send(res, 200, rec);
      if (req.method === "POST" && m[2]) { // another citizen adds their voice to the same problem
        const b = await readJSON(req);
        rec.reporters = (rec.reporters || 1) + 1;
        (rec.voices ||= []).push({ language: str(b.language, 40), transcript: str(b.transcript), at: new Date().toISOString() });
        if (rec.voices.length > 200) rec.voices.splice(0, rec.voices.length - 200);
        (rec.history ||= []).push({ status: rec.status, at: new Date().toISOString(), note: "Another citizen reported the same problem" });
        save(); broadcast("voice", rec.ref);
        return send(res, 200, rec);
      }
      if (req.method === "PATCH" && !m[2]) { // authority moves the complaint along
        const b = await readJSON(req);
        if (!STATUSES.includes(b.status)) return send(res, 400, { error: "bad status" });
        rec.status = b.status;
        (rec.history ||= []).push({ status: b.status, at: new Date().toISOString(), note: str(b.note, 300) });
        save(); broadcast("status", rec.ref);
        return send(res, 200, rec);
      }
    }
    if (p === "/api/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      res.write("retry: 3000\n\n");
      clients.add(res);
      const ping = setInterval(() => res.write(": ping\n\n"), 25000);
      req.on("close", () => { clearInterval(ping); clients.delete(res); });
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    send(res, 400, { error: "bad request" });
  }
});
server.listen(PORT, () => console.log(`Nagrik Awaaz on http://localhost:${PORT} (data: ${DB_FILE})`));
process.on("SIGTERM", () => { clearTimeout(saveTimer); try { fs.writeFileSync(DB_FILE, JSON.stringify(items)); } catch {} process.exit(0); });
