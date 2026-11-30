// Natural Indian voices on the server: AI4Bharat Indic-TTS (FastPitch + HiFi-GAN), converted to ONNX.
// English is an Indian English voice; Hindi and Kannada voices are used when their models are present.
// Runs on CPU with onnxruntime-node. No GPU, no API key.
"use strict";
const fs = require("fs");
const path = require("path");

const DIR = path.join(process.env.ASR_MODELS || path.join(__dirname, "models"), "tts");
const voices = {}; // lang -> { enc, dec, voc, meta } (loaded lazily)
let ort = null;

function langsAvailable() {
  try { return fs.readdirSync(DIR).filter(l => fs.existsSync(path.join(DIR, l, "vocoder.onnx")) && fs.existsSync(path.join(DIR, l, "meta.json"))); }
  catch { return []; }
}
async function voice(lang) {
  if (voices[lang]) return voices[lang];
  ort ||= require("onnxruntime-node");
  const d = path.join(DIR, lang);
  const pick = n => fs.existsSync(path.join(d, n + ".int8.onnx")) ? path.join(d, n + ".int8.onnx") : path.join(d, n + ".onnx");
  const opt = { intraOpNumThreads: +process.env.TTS_THREADS || 2, graphOptimizationLevel: "all", enableCpuMemArena: false };
  voices[lang] = (async () => ({
    meta: JSON.parse(fs.readFileSync(path.join(d, "meta.json"), "utf8")),
    enc: await ort.InferenceSession.create(pick("encoder"), opt),
    dec: await ort.InferenceSession.create(pick("decoder"), opt),
    voc: await ort.InferenceSession.create(path.join(d, "vocoder.onnx"), opt),
  }))().catch(e => { delete voices[lang]; throw e; });
  return voices[lang];
}

/* ---------- text normalisation (matches the model's training cleaner, plus numbers and acronyms) ---------- */
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
function enNum(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
  if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + enNum(n % 100) : "");
  if (n < 100000) return enNum(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? " " + enNum(n % 1000) : "");
  return String(n).split("").map(d => ONES[+d]).join(" ");
}
const ORD = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
function enOrd(n) { const w = enNum(n).split(" "); const last = w.pop(); return [...w, ORD[last] || (last.endsWith("y") ? last.slice(0, -1) + "ieth" : last + "th")].join(" "); }
const LETTERS = {
  en: "ay bee see dee ee ef jee aitch eye jay kay el em en o pee queue are es tee you vee double-you ex why zed".split(" "),
  hi: "ए बी सी डी ई एफ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड".split(" "),
  kn: "ಎ ಬಿ ಸಿ ಡಿ ಇ ಎಫ್ ಜಿ ಎಚ್ ಐ ಜೆ ಕೆ ಎಲ್ ಎಂ ಎನ್ ಒ ಪಿ ಕ್ಯೂ ಆರ್ ಎಸ್ ಟಿ ಯು ವಿ ಡಬ್ಲ್ಯೂ ಎಕ್ಸ್ ವೈ ಜೆಡ್".split(" "),
};
// Hindi and Kannada voices only know their own script, so numbers and common English street words are spelled out.
const NUM = {
  hi: "शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस".split(" "),
  kn: "ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು ಇಪ್ಪತ್ತು ಇಪ್ಪತ್ತೊಂದು ಇಪ್ಪತ್ತೆರಡು ಇಪ್ಪತ್ತಮೂರು ಇಪ್ಪತ್ತನಾಲ್ಕು ಇಪ್ಪತ್ತೈದು ಇಪ್ಪತ್ತಾರು ಇಪ್ಪತ್ತೇಳು ಇಪ್ಪತ್ತೆಂಟು ಇಪ್ಪತ್ತೊಂಬತ್ತು ಮೂವತ್ತು ಮೂವತ್ತೊಂದು".split(" "),
};
const HI_ORD = { 1: "पहली", 2: "दूसरी", 3: "तीसरी", 4: "चौथी", 6: "छठी" };
const nativeNum = (n, lang) => n < NUM[lang].length ? NUM[lang][n] : String(n).split("").map(d => NUM[lang][+d]).join(" ");
const nativeOrd = (n, lang) => lang === "hi" ? (HI_ORD[n] || (n < NUM.hi.length ? NUM.hi[n] + "वीं" : nativeNum(n, lang))) : (n < NUM.kn.length ? NUM.kn[n].replace(/ು$/, "") + "ನೇ" : nativeNum(n, lang));
const LATIN = {
  hi: { main: "मेन", cross: "क्रॉस", block: "ब्लॉक", stage: "स्टेज", phase: "फेज़", sector: "सेक्टर", road: "रोड", layout: "लेआउट", near: "के पास", opposite: "के सामने", behind: "के पीछे", city: "सिटी", nagar: "नगर", bus: "बस", stop: "स्टॉप", metro: "मेट्रो", station: "स्टेशन", park: "पार्क", temple: "मंदिर", school: "स्कूल", market: "बाज़ार", hospital: "अस्पताल", lake: "झील", pm: "बजे", am: "बजे" },
  kn: { main: "ಮೇನ್", cross: "ಕ್ರಾಸ್", block: "ಬ್ಲಾಕ್", stage: "ಸ್ಟೇಜ್", phase: "ಫೇಸ್", sector: "ಸೆಕ್ಟರ್", road: "ರಸ್ತೆ", layout: "ಲೇಔಟ್", near: "ಹತ್ತಿರ", opposite: "ಎದುರು", behind: "ಹಿಂದೆ", city: "ಸಿಟಿ", nagar: "ನಗರ", bus: "ಬಸ್", stop: "ಸ್ಟಾಪ್", metro: "ಮೆಟ್ರೋ", station: "ನಿಲ್ದಾಣ", park: "ಪಾರ್ಕ್", temple: "ದೇವಸ್ಥಾನ", school: "ಶಾಲೆ", market: "ಮಾರುಕಟ್ಟೆ", hospital: "ಆಸ್ಪತ್ರೆ", lake: "ಕೆರೆ", pm: "", am: "" },
};
function normalize(text, lang) {
  let t = String(text || "").normalize("NFC");
  t = t.replace(/(\d{1,2}):(\d{2})/g, "$1 $2");
  if (lang !== "en") t = t.replace(/\b(Near|Opposite|Behind)\s+([^,.।]+)/gi, (m, r, x) => `${x.trim()} ${r.toLowerCase()}`); // "Near temple" -> "temple near" (Hindi/Kannada word order)
  t = t.replace(/\b(BESCOM)\b/g, lang === "hi" ? "बेस्कॉम" : lang === "kn" ? "ಬೆಸ್ಕಾಂ" : "bescom");
  t = t.replace(/\b([A-Z]{2,5})\b/g, (m, a) => a.split("").map(c => LETTERS[lang] ? LETTERS[lang][c.charCodeAt(0) - 65] : c).join(lang === "en" ? " " : "")); // BBMP -> bee bee em pee
  if (lang === "en") {
    t = t.replace(/\b(\d{1,4})(st|nd|rd|th)\b/gi, (m, n) => enOrd(+n));
    t = t.replace(/\b\d{1,5}\b/g, m => enNum(+m));
  } else {
    t = t.replace(/(\d{1,3})\s*(st|nd|rd|th|वीं|वां|ನೇ)/gi, (m, n) => nativeOrd(+n, lang));
    t = t.replace(/\d+/g, m => nativeNum(+m, lang));
    t = t.replace(/[A-Za-z]+/g, w => LATIN[lang][w.toLowerCase()] ?? w); // anything left in Latin script is skipped by the voice
  }
  t = t.toLowerCase().replace(/;/g, ",").replace(/-/g, " ").replace(/:/g, ",").replace(/[<>()[\]"]+/g, "").replace(/[।]/g, ".").replace(/\s+/g, " ").trim();
  return t;
}
function sentences(t) { return t.split(/(?<=[.?!])\s+/).map(s => s.trim()).filter(Boolean); }

function wavBytes(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  return b;
}

async function synth(text, lang, speaker = "female", speed = 1) {
  const v = await voice(lang), { meta } = v;
  const sid = meta.speakers[speaker] ?? Object.values(meta.speakers)[0];
  const parts = [], gap = new Float32Array(Math.round(meta.sample_rate * 0.22));
  for (const s of sentences(normalize(text, lang)).slice(0, 12)) {
    const ids = [...s].map(c => meta.vocab[c]).filter(i => i !== undefined);
    if (!ids.length) continue;
    const x = new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
    const e = await v.enc.run({ x, sid: new ort.Tensor("int64", BigInt64Array.from([BigInt(sid)]), [1]), length_scale: new ort.Tensor("float32", Float32Array.from([1 / speed]), []) });
    const enc = e.enc.data, dur = e.dur.data, C = e.enc.dims[1], T = e.enc.dims[2];
    let F = 0; for (let i = 0; i < T; i++) F += Math.max(1, Math.round(dur[i]));
    F = Math.min(F, 4000);
    const ex = new Float32Array(C * F);                 // repeat each character's encoding for its duration
    for (let c = 0; c < C; c++) { let f = 0; for (let i = 0; i < T && f < F; i++) { const n = Math.max(1, Math.round(dur[i])), val = enc[c * T + i]; for (let k = 0; k < n && f < F; k++) ex[c * F + f++] = val; } }
    const mel = (await v.dec.run({ enc_ex: new ort.Tensor("float32", ex, [1, C, F]) })).mel;
    const wav = (await v.voc.run({ mel })).wav.data;
    parts.push(wav, gap);
  }
  const n = parts.reduce((a, p) => a + p.length, 0), out = new Float32Array(n);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  let peak = 0; for (const s of out) peak = Math.max(peak, Math.abs(s));
  if (peak > 0.99) for (let i = 0; i < out.length; i++) out[i] *= 0.95 / peak;
  return wavBytes(out, meta.sample_rate);
}

module.exports = { langsAvailable, synth, normalize, voice };
