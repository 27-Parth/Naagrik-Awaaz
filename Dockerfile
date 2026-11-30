# Nagrik Awaaz: app + complaints API + open-source speech server.
#   Speech recognition: Meta Omnilingual ASR + Whisper base via sherpa-onnx (downloaded at build time).
#   Voices: AI4Bharat Indic-TTS for Indian English, Hindi and Kannada (from nagrik-awaaz-voices.zip, if it is in this folder).
#   Front end: React app in web/, built here by Vite into static files.
# Small image with browser voice only: docker build --build-arg ASR=off .
ARG ASR=on

# Build the React front end (only the built files go into the final image).
FROM node:22-bookworm-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# The full node image already has curl, bzip2 and python3; it is only used to fetch and unpack the models.
FROM node:22-bookworm AS models
ARG ASR
WORKDIR /app
# The [p] makes the voices zip optional: the build still works without it.
COPY get-models.sh nagrik-awaaz-voices.zi[p] ./
RUN mkdir -p models && if [ "$ASR" = "on" ]; then sh get-models.sh; fi \
 && if [ -f nagrik-awaaz-voices.zip ]; then python3 -m zipfile -e nagrik-awaaz-voices.zip . && rm -rf models/tts/tools; else echo "no voices zip: browser voices will be used"; fi

FROM node:22-bookworm-slim
ARG ASR
WORKDIR /app
COPY package.json ./
# onnxruntime-node runs the voices; skip its optional GPU download.
ENV npm_config_onnxruntime_node_install_cuda=skip
RUN npm install --omit=dev --no-audit --no-fund \
 && if [ "$ASR" != "on" ]; then rm -rf node_modules/sherpa-onnx-node node_modules/sherpa-onnx-linux-*; fi
COPY --from=models /app/models ./models
COPY server.js asr.js tts.js ./
COPY --from=web /web/dist ./public
ENV PORT=8080 DATA_DIR=/data NODE_ENV=production ASR_THREADS=2 TTS_THREADS=2
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
