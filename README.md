# Nagrik Awaaz: civic complaints by voice (Bengaluru)

Theme: **Public infrastructure and civic services**.

A citizen taps once and speaks the problem in their own language ("इंदिरानगर 12th main में मंदिर के पास वाली स्ट्रीट लाइट एक हफ्ते से बंद है"). The app:

1. **Transcribes** the speech in Hindi, English, or one local language (Kannada by default; mixed Hinglish speech is fine).
2. **Extracts** the complaint: problem category, area, street/cross, landmark, how long, urgency, safety concerns, and an English description for the officer.
3. **Routes** it to the right agency: BBMP (street lights, roads, garbage, trees, stray dogs), BWSSB (water, sewage), BESCOM (power), Traffic Police, City Police.
4. **Asks back by voice** if something essential is missing (the area), and the citizen answers by voice.
5. **Reads the form back** in the citizen's language and waits for "yes / हाँ / ಹೌದು", or a spoken correction ("No, it's 14th cross").
6. **Files it** and speaks the reference number (e.g. `BBMP-EL-261128-5620`). The complaint shows in "My complaints" and in the agency's queue ("Agency inbox").

The transcript and every extracted field are always on screen and editable before submitting.

## What makes it different

- **One sentence, any of three languages.** Speak in Hindi, English or Kannada (Hinglish is fine). The form fills itself and the app reads it back by voice.
- **No duplicate tickets.** If the same problem is already open in that area, the app says "14 citizens have already reported this" and offers **Add my voice (+1)**. Each voice raises the complaint's priority, so departments see one ticket with real weight, not 14 scattered ones.
- **Priority score and deadlines.** Every complaint gets a 0 to 99 priority (urgency + number of citizens + safety hazards + overdue) and a response deadline per department (water 24 h, power 12 h, street lights 72 h, roads 7 days; halved when urgent). These deadlines are demo values, not official ones.
- **City dashboard for departments.** A live map of open complaints (circle size = citizens, colour = priority), hotspots, KPIs (open, high priority, overdue, resolved this week, citizens heard) and a priority queue with one-tap actions: Assign, Start work, Mark resolved.
- **Live tracking for citizens.** A four-step status timeline (Submitted, Assigned, In progress, Resolved) that updates on the citizen's phone the moment a department moves it. Anyone can track by reference number.
- **Works on a bad connection.** If the phone is offline when filing, the complaint is kept on the phone and sent automatically when it is back online.
- **Use my location.** One tap fills the area from GPS (nearest known locality).

## Run it

**Docker (recommended, shared and live):**

```
docker compose up -d --build
```

**Before building, put `nagrik-awaaz-voices.zip` (310 MB, from the project files) next to the `Dockerfile`** to get the natural Indian voices. Without it the build still works and the app uses the phone's own voices.

Open http://localhost:8080. Open it on a phone and a laptop at the same time: file on the phone, watch it appear on the laptop's City dashboard, move it along, and watch the phone's Track screen update. Complaints are kept in the `complaints` Docker volume. The image is Node 22, a few small server files, the speech recognition models and the voices (about 1.7 GB in total; about 400 MB with `ASR: "off"` and no voices zip). Give the container about 2.5 GB of memory with everything on (set in `docker-compose.yml`). Without compose: `docker build -t nagrik-awaaz . && docker run -p 8080:8080 -v nagrik-data:/data nagrik-awaaz`.

For the microphone on another device, the page must be on **https** (or `localhost`). Put it behind any https proxy or host (Render, Railway, Fly.io, a VPS with Caddy) for a phone demo.

**Without Docker:** `cd web && npm install && npm run build && cd .. && node server.js` (Node 20+), then open http://localhost:8080. The server serves the built app from `web/dist`.

**Working on the front end:** run the server as above, then `cd web && npm run dev` for live reload (API calls go to the server on port 8080).

**Static hosting (Netlify, GitHub Pages):** upload `nagrik-awaaz-netlify.zip` (the built React app). Everything works except sharing between devices: complaints are kept in each browser, and the dashboard shows that browser's data.

The city starts with 34 **sample complaints** (marked "Sample") so the dashboard isn't empty. "Reset demo data" on the dashboard restores them.

Files:
- `web/`: the React front end (Vite). `src/lib/` holds the logic (`rules.js` understanding, `city.js` priority and deadlines, `db.js` storage and sync, `speech.js` voice in and out, `lang.js` languages); `src/views/` the three screens; `src/components/ui/` the shadcn/ui pieces; `src/globals.css` all colours and fonts; `public/fonts/` the self-hosted fonts.
- `server.js` is the API and serves the built app, `asr.js` the speech recognition, `tts.js` the voices, `get-models.sh` downloads the speech recognition models, `Dockerfile` and `docker-compose.yml` build and run everything.
- `legacy-html/` is the previous single-file version, kept for reference only.

API (JSON): `POST /api/asr?lang=hi|kn|en` (16 kHz 16-bit mono PCM in, text out), `POST /api/tts` (`{lang, text, voice: "female"|"male"}` in, WAV out), `GET /api/complaints`, `POST /api/complaints`, `POST /api/complaints/:ref/voice` (+1), `PATCH /api/complaints/:ref` (status), `GET /api/events` (live updates), `GET /api/health`.

## Languages

The app shows three languages: Hindi, English and one local language. Kannada is the default because the agencies are Bengaluru's.

- To change it for a deployment, edit `LOCAL_LANG` in `web/src/lib/lang.js` and rebuild.
- Or add it to the link: `?local=ta` (choices: `kn` Kannada, `ta` Tamil, `te` Telugu, `mr` Marathi, `bn` Bengali).
- Kannada has full support (keywords, place names, durations and spoken read-back). For Tamil, Telugu, Marathi and Bengali the problem type is mostly recognised, but place names written in that script and durations are not yet, and read-back is in English.

## Voice: open-source speech server

The Docker app now runs its own speech recognition. Nothing is sent to Google or any paid API, and no key or signup is needed.

| Language | Model on the server | Licence | Download |
|---|---|---|---|
| Hindi, Kannada | Meta **Omnilingual ASR** 300M (CTC, int8), via sherpa-onnx | Apache-2.0 | 350 MB |
| English | OpenAI **Whisper base** (int8), via sherpa-onnx | MIT | 155 MB |

`docker compose up -d --build` downloads both models while building (about 510 MB, once). The container needs about 650 MB of memory and transcribes a 5-second complaint in about 1 second on 2 CPU cores, with no GPU. To build a small image without them (browser voice only, 330 MB), set `ASR: "off"` in `docker-compose.yml`. Without Docker: `sh get-models.sh && npm install && node server.js`.

The page picks the voice engine in this order:
1. Claude dictation, only inside the Claude-hosted artifact.
2. **The speech server**, when the page is served by the Docker app. The browser records, and the server transcribes.
3. The browser's own speech recognition (Chrome, Edge, Safari), if the server is missing or fails.
4. On-device Whisper in the browser (English only), then typing.

Add `?asr=browser` to the link to skip the server.

### How the options compared

Test set: 10 Hindi and 10 Kannada complaint sentences spoken by AI4Bharat's natural Indian voices (male and female), and 5 English sentences. Each was tested clean and with background noise. "Form right" means the app picked the correct problem type from the transcript.

| Engine (runs on our server) | Hindi | Kannada | English | Size |
|---|---|---|---|---|
| **Omnilingual 300M** (chosen for hi, kn) | Form right 19/20, area 11/16 | **3% character error**, form right 18/20, area 12/16 | 13% word error, form right 7/10 | 350 MB |
| **Whisper base** (chosen for en) | Unusable (Urdu script) | Unusable | 10% word error, **form right 10/10, area 10/10** | 155 MB |
| Whisper large-v3 turbo | Good words but cut off mid-sentence in sherpa-onnx | Cut off, form right 0/20 | 12% word error | 990 MB |
| Whisper small | Broken output | Unusable | 12 to 15% word error | 610 MB |
| Dolphin small | 34 to 54% word error | Unusable | Unusable | 240 MB |

Omnilingual sometimes writes Hindi in Urdu script (the two are the same spoken language). The server converts that to Devanagari before the app reads it, which took "problem type right" from about half to 19/20. Place names are matched by sound in all three scripts, so "ಕೂರಮಂಗಲದಲ್ಲಿ" or "मलीशोरम" still map to Koramangala and Malleshwaram.

Caveats: the test voices are synthetic, though natural sounding, and real street audio will be harder. Browser speech (Google) could not be tested from the build machine; it may still be more accurate than the server for Hindi, and stays as the fallback.

## Voice output: natural Indian voices

The app speaks back to the citizen (the read-back, follow-up questions and the reference number). In the Docker app this now uses **AI4Bharat Indic-TTS**, open-source voices trained on Indian speakers, for all three languages:

| Language | Voice | Size | Speed on 2 CPU cores |
|---|---|---|---|
| English | Indian English (female; male also included) | 115 MB | about 3 s for a 10 s sentence the first time, then cached |
| Hindi | Hindi (female, male) | 115 MB | about 1 s for a short sentence |
| Kannada | Kannada (female, male) | 115 MB | about 1 s for a short sentence |

- They run in the container with onnxruntime (no Python, no GPU, no API key). The original models were converted to ONNX and the two larger parts shrunk to 8-bit; the converted audio matched the original closely, and the 8-bit version sounded the same.
- Before speaking, the server writes numbers, times, ordinals ("3rd Cross"), agency names (BBMP, BESCOM) and English words in the Hindi and Kannada sentences the way a person would say them.
- Repeated sentences are cached, so "Hear it again" is instant.
- If the voices are missing or the server can't be reached, the app falls back to the phone's own voice, as before.
- The voices come in `nagrik-awaaz-voices.zip`, because the original models need a conversion step that a light Docker build can't do. `models/tts/tools/` inside the zip says where they come from and how to rebuild them. Credit AI4Bharat; check their repository for the model licence.

## Map

The City dashboard map uses **OpenStreetMap** tiles with Leaflet: free, no key or signup. Leaflet is bundled with the app and only downloaded when someone opens the City dashboard, so only the map pictures (tiles) come from the internet.

- Attribution ("© OpenStreetMap contributors") is shown on the map, as the OSM licence requires.
- The public OSM tile server is fine for a demo but not for heavy traffic (see the OSM tile usage policy). For real use, point it at another free or self-hosted tile server: add `?tiles=https://your-server/{z}/{x}/{y}.png` to the link.
- If tiles can't load (offline), the pins still show, with a note that the street map needs internet. If the map library itself can't load, the dashboard draws a simple Bengaluru map.

## Front end and design

The front end is a **React 19** app built with **Vite**, styled with **Tailwind CSS** and a few **shadcn/ui** components (Button, Card, Badge, Input, Textarea, Native select, Tabs). It is built into plain static files, so the server only hands out files and the speech models keep the memory.

- **Minimal on purpose:** flat colours with one soft wash at the top, no background patterns, no animation library. The only motion is one fade-in when a screen opens and the pulsing ring while the mic listens (both off when the phone asks for reduced motion).
- **Size:** the first screen loads about 119 KB of JavaScript and 7 KB of CSS (gzipped). React itself is most of that. The map (45 KB gzipped) loads only when someone opens the City dashboard. Fonts load only for the scripts on screen.
- **Fonts:** Fraunces (headings), Bricolage Grotesque (text), JetBrains Mono (reference numbers), self-hosted (SIL Open Font Licence). Bricolage has no Devanagari or Kannada letters, so Noto Sans Devanagari and Noto Sans Kannada take over for those scripts.
- **Colour:** one deep green with a marigold accent; red only means "urgent" or "overdue". Light and dark themes follow the phone. All colours are CSS variables in `web/src/globals.css`.
- shadcn/ui's command-line tool could not reach its registry from the build machine, so the component files were written in the same form as shadcn's own.

### Options that need a signup (not tested, the build machine could not reach them)

- **Bhashini** (Government of India, free): speech recognition, translation and natural **Kannada and Hindi text-to-speech**. Register at bhashini.gov.in (ULCA) to get a user ID and API key. This is the best next step for voice *output*, because many phones have no Kannada voice.
- **Sarvam AI** (hosted, free credits; Saarika speech-to-text, Bulbul text-to-speech): strong on Indian languages and code-mixed speech. Needs an API key. It is a hosted product, not open source.
- **AI4Bharat IndicConformer** (open source, best published Indic accuracy): about 600 MB per language and needs PyTorch and NeMo, so the image would be 3 GB or more. Worth it on a GPU server, not for a light demo.
- **Pipecat or LiveKit Agents** (open-source voice-agent frameworks): give real-time back-and-forth conversation, but need an LLM and hosted speech services with API keys. The app already asks follow-up questions (for example, the missing area) and confirms by voice, so this is not needed for the demo.

## What is real and what is mocked

| Part | Status |
|---|---|
| Speech to text | **Real.** Open-source speech server in the Docker app (Omnilingual for Hindi and Kannada, Whisper base for English); browser speech recognition as fallback; Claude dictation inside Claude. Typing always works. |
| Understanding the complaint | **Real.** Claude (quick model) inside Claude, with an on-device rule engine (keywords in 7 languages, 35 Bengaluru localities, cross/main/block patterns, durations, hazards) as fallback and for the public build. |
| Agency routing | **Real logic**, Bengaluru agencies and their public helplines (BBMP 1533, BWSSB 1916, BESCOM 1912, Traffic 103, Police 112). |
| Voice read-back and voice confirm | **Real.** Natural Indian voices (AI4Bharat Indic-TTS) from the Docker app in English, Hindi and Kannada; Claude voice inside Claude; the phone's own voice elsewhere. |
| Filing, tracking, dashboard | **Real** within this app: stored on the server (Docker) and shared live between devices. No government system is called; the "department" is whoever opens the City dashboard. Optional `?webhook=` also POSTs each complaint as JSON. |
| Sample complaints | **Sample data**, clearly marked, so the map and queue have something to show. |
| Share | WhatsApp share and copy of the complaint text are real. |

## Honest limits

- Rule-based extraction (public build) only knows the listed localities and keywords; unusual phrasing falls to "Other civic issue" and the user picks from the list. Claude extraction handles free speech much better.
- Browser speech recognition for Kannada/Tamil/Telugu varies by device; Hindi and English are the most reliable. Firefox has no browser speech recognition, so there only English works by voice (on-device Whisper).
- Read-back templates exist for Hindi, Kannada and English; other languages are read back in English unless Claude extraction is on.
- The dashboard has no login: anyone with the link can move complaints along. Fine for a demo, not for real use.
- Not tested from the build machine: loading OSM map tiles (blocked there; the map code, pins and offline note were tested), voice playback on a real iPhone (iOS may need a tap before audio plays; the app speaks after the mic tap, which counts), and how the voices sound to a listener (checked by running them back through the speech recogniser, which understood them clearly).
- Place coordinates are locality centres (34 known areas), not exact addresses unless "Use my location" is used.
