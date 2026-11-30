#!/bin/sh
# Download the open-source speech models (about 510 MB) into ./models.
# Meta Omnilingual ASR 300M (Apache-2.0) for Hindi, Kannada and more; Whisper base (MIT) for English.
set -e
cd "$(dirname "$0")"; mkdir -p models; cd models
B=https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models
if [ ! -f omnilingual/model.int8.onnx ]; then
  curl -fL --retry 5 -C - -o omni.tar.bz2 $B/sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12.tar.bz2
  tar xjf omni.tar.bz2 && rm omni.tar.bz2
  mkdir -p omnilingual && mv sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12/model.int8.onnx sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12/tokens.txt omnilingual/
  rm -rf sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12
fi
if [ ! -f whisper-base/base-encoder.int8.onnx ]; then
  curl -fL --retry 5 -C - -o wb.tar.bz2 $B/sherpa-onnx-whisper-base.tar.bz2
  tar xjf wb.tar.bz2 && rm wb.tar.bz2
  mkdir -p whisper-base && mv sherpa-onnx-whisper-base/base-encoder.int8.onnx sherpa-onnx-whisper-base/base-decoder.int8.onnx sherpa-onnx-whisper-base/base-tokens.txt whisper-base/
  rm -rf sherpa-onnx-whisper-base
fi
echo "Models ready in $(pwd)"
