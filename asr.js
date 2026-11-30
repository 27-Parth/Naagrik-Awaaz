// Open-source speech recognition on the server: Meta Omnilingual ASR (300M, CTC, int8) via sherpa-onnx.
// One model covers Hindi, English and Kannada (and 1,600+ other languages). Runs on CPU, no GPU, no API key.
"use strict";
const fs = require("fs");
const path = require("path");

// English uses Whisper base when it is present: in our tests it got every English complaint right,
// Omnilingual missed a few. Hindi and Kannada always use Omnilingual.
const MODELS = process.env.ASR_MODELS || path.join(__dirname, "models");
const MODEL_DIR = path.join(MODELS, "omnilingual");
const WHISPER_DIR = path.join(MODELS, "whisper-base");
let rec = null, loadErr = null, so = null, wrec = null;

function available() {
  return fs.existsSync(path.join(MODEL_DIR, "model.int8.onnx")) && fs.existsSync(path.join(MODEL_DIR, "tokens.txt"));
}
const whisperAvailable = () => fs.existsSync(path.join(WHISPER_DIR, "base-encoder.int8.onnx"));
function loadWhisper() {
  if (wrec || !whisperAvailable()) return wrec;
  try {
    wrec = new so.OfflineRecognizer({
      featConfig: { sampleRate: 16000, featureDim: 80 },
      modelConfig: { whisper: { encoder: path.join(WHISPER_DIR, "base-encoder.int8.onnx"), decoder: path.join(WHISPER_DIR, "base-decoder.int8.onnx"), language: "en", task: "transcribe" },
        tokens: path.join(WHISPER_DIR, "base-tokens.txt"), numThreads: +process.env.ASR_THREADS || 2, provider: "cpu" },
    });
  } catch (e) { console.warn("Whisper base unavailable:", e.message); }
  return wrec;
}
function load() {
  if (rec || loadErr) return rec;
  try {
    so = require("sherpa-onnx-node");
    const t0 = Date.now();
    rec = new so.OfflineRecognizer({
      featConfig: { sampleRate: 16000, featureDim: 80 },
      modelConfig: { omnilingual: { model: path.join(MODEL_DIR, "model.int8.onnx") }, tokens: path.join(MODEL_DIR, "tokens.txt"), numThreads: +process.env.ASR_THREADS || 2, provider: "cpu" },
    });
    loadWhisper();
    console.log(`Speech models loaded in ${Date.now() - t0} ms (Omnilingual${wrec ? " + Whisper base for English" : ""})`);
  } catch (e) { loadErr = e; console.warn("ASR unavailable:", e.message); }
  return rec;
}

// The model writes Hindi in either Devanagari or Urdu script (they are the same spoken language).
// Convert any Urdu-script words to Devanagari so the app's Hindi rules can read them.
const UR_WORDS = {
  "ہے": "है", "ہیں": "हैं", "میں": "में", "نہیں": "नहीं", "نہی": "नहीं", "کے": "के", "کی": "की", "کا": "का", "سے": "से", "پر": "पर", "اور": "और",
  "یہ": "यह", "وہ": "वह", "ہو": "हो", "رہی": "रही", "رہا": "रहा", "رہے": "रहे", "گیا": "गया", "گئی": "गई", "دن": "दिन", "پانی": "पानी", "ہفتے": "हफ्ते",
  "ہفتہ": "हफ्ता", "ہمارے": "हमारे", "ہماری": "हमारी", "میرے": "मेरे", "گھر": "घर", "پاس": "पास", "والی": "वाली", "والا": "वाला", "والے": "वाले", "بند": "बंद",
  "ایک": "एक", "دو": "दो", "تین": "तीन", "چار": "चार", "پانچ": "पांच", "دس": "दस", "کچرا": "कचरा", "کچرہ": "कचरा", "کوڑا": "कूड़ा", "سڑک": "सड़क", "بڑا": "बड़ा",
  "بڑی": "बड़ी", "گڈھا": "गड्ढा", "گڑھا": "गड्ढा", "اسکول": "स्कूल", "سکول": "स्कूल", "سامنے": "सामने", "مندر": "मंदिर", "نالی": "नाली", "نالا": "नाला",
  "لائٹ": "लाइट", "سٹریٹ": "स्ट्रीट", "اسٹریٹ": "स्ट्रीट", "اٹھایا": "उठाया", "آ": "आ", "بجلی": "बिजली", "کتے": "कुत्ते", "پیڑ": "पेड़", "گلی": "गली",
  "روڈ": "रोड", "مین": "मेन", "کراس": "क्रॉस", "بلاک": "ब्लॉक", "مہینے": "महीने", "کل": "कल", "صبح": "सुबह", "رات": "रात", "اندھیرا": "अंधेरा", "بہت": "बहुत",
  "بچے": "बच्चे", "خطرہ": "खतरा", "گر": "गिर", "ٹوٹا": "टूटा", "ٹوٹی": "टूटी", "تار": "तार", "سیوریج": "सीवरेज", "گٹر": "गटर", "بدبو": "बदबू", "ہاں": "हाँ", "ہاں جی": "हाँ जी",
  "ٹھیک": "ठीक", "ہوں": "हूँ", "آج": "आज", "سے،": "से,",
};
const UR_ASP = { "ب": "भ", "پ": "फ", "ت": "थ", "ٹ": "ठ", "ج": "झ", "چ": "छ", "د": "ध", "ڈ": "ढ", "ک": "ख", "گ": "घ", "ڑ": "ढ़", "ر": "र्ह", "ل": "ल्ह", "م": "म्ह", "ن": "न्ह" };
const UR_C = { "ب": "ब", "پ": "प", "ت": "त", "ٹ": "ट", "ث": "स", "ج": "ज", "چ": "च", "ح": "ह", "خ": "ख़", "د": "द", "ڈ": "ड", "ذ": "ज़", "ر": "र", "ڑ": "ड़", "ز": "ज़", "ژ": "झ",
  "س": "स", "ش": "श", "ص": "स", "ض": "ज़", "ط": "त", "ظ": "ज़", "غ": "ग़", "ف": "फ़", "ق": "क़", "ک": "क", "ك": "क", "گ": "ग", "ل": "ल", "م": "म", "ن": "न", "ہ": "ह", "ه": "ह", "ة": "त" };
const VOWEL_SIGN = { "ا": "ा", "و": "ो", "ی": "ी", "ي": "ी", "ے": "े", "ۓ": "े" };
const VOWEL_INIT = { "ا": "अ", "آ": "आ", "و": "व", "ی": "य", "ي": "य", "ے": "ए", "ع": "अ", "ئ": "इ" };
function urduWord(w) {
  if (UR_WORDS[w]) return UR_WORDS[w];
  const ch = [...w]; let out = "", prevCons = false;
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i], n = ch[i + 1];
    if (n === "ھ" && UR_ASP[c]) { out += UR_ASP[c]; i++; prevCons = true; continue; }
    if (c === "ھ") { out += "ह"; prevCons = true; continue; }
    if (c === "ں") { out += "ं"; prevCons = false; continue; }
    if (c === "ّ") { continue; }
    if (c === "ء" || c === "ٔ") continue;
    if (c === "ئ") { out += prevCons || i ? "ई" : "इ"; prevCons = false; continue; }
    if (c === "ہ" && i === ch.length - 1 && prevCons) { out += "ा"; prevCons = false; continue; } // کمرہ -> कमरा
    if (UR_C[c]) { out += UR_C[c]; prevCons = true; continue; }
    if (VOWEL_SIGN[c] || VOWEL_INIT[c] || c === "آ") {
      if (i === 0 || !prevCons) {
        if ((c === "و" || c === "ی" || c === "ي") && i > 0) { out += c === "و" ? "ओ" : "ई"; prevCons = false; continue; }
        if (c === "ا" && (n === "ی" || n === "ي")) { out += "ऐ"; i++; prevCons = false; continue; }
        out += VOWEL_INIT[c] || "आ"; prevCons = c === "و" || c === "ی" || c === "ي"; continue;
      }
      if ((c === "و" || c === "ی" || c === "ي") && n && "اآ".includes(n)) { out += c === "و" ? "वा" : "या"; i++; prevCons = false; continue; }
      out += VOWEL_SIGN[c]; prevCons = false; continue;
    }
    out += c; prevCons = false;
  }
  return out;
}
const hasUrdu = s => /[؀-ۿ]/.test(s);
function urduToDevanagari(text) {
  if (!hasUrdu(text)) return text;
  return text.split(/(\s+)/).map(t => hasUrdu(t) ? urduWord(t.replace(/[ً-ْ]/g, "")) : t).join("").replace(/۔/g, "।").replace(/،/g, ",");
}

// pcm: Int16Array of 16 kHz mono audio.
function transcribe(pcm, lang) {
  const r = load(); if (!r) throw new Error("asr not loaded");
  const f = new Float32Array(pcm.length); for (let i = 0; i < pcm.length; i++) f[i] = pcm[i] / 32768;
  const use = lang === "en" && wrec ? wrec : r;
  const s = use.createStream(); s.acceptWaveform({ sampleRate: 16000, samples: f });
  const t0 = Date.now(); use.decode(s);
  const raw = (use.getResult(s).text || "").trim();
  const text = lang === "hi" ? urduToDevanagari(raw) : raw;
  return { text, raw: raw !== text ? raw : undefined, ms: Date.now() - t0, engine: use === wrec ? "whisper-base" : "omnilingual-300m" };
}

module.exports = { available, load, transcribe, urduToDevanagari };
