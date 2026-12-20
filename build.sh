#!/usr/bin/env bash
set -euo pipefail

SRC="$(cd "${1:-../sonic3air-main}" && pwd)"
HERE="$(cd "$(dirname "$0")" && pwd)"
EM="$SRC/Oxygen/sonic3air/build/_emscripten"

[ -d "$EM" ] || { echo "Not a sonic3air-main checkout: $SRC"; exit 1; }
command -v docker >/dev/null || { echo "Docker is required"; exit 1; }

docker build -t emscripten_gl "$EM"

mkdir -p "$EM/build" "$EM/dist"
docker run --rm -v "$SRC":/src -u "$(id -u):$(id -g)" emscripten_gl /bin/bash -c \
  "cd /src/Oxygen/sonic3air/build/_emscripten/build && emmake cmake -DCMAKE_BUILD_TYPE=Release .. && emmake cmake --build . -j\$(nproc)"

docker run --rm -v "$SRC":/src -u "$(id -u):$(id -g)" emscripten_gl /bin/bash -c \
  "cd /src/Oxygen/sonic3air && python3 /emsdk/upstream/emscripten/tools/file_packager.py build/_emscripten/dist/sonic3air.data \
     --js-output=build/_emscripten/dist/loader.js \
     --preload _master_image_template/config.json@/sonic3air/config.json \
               scripts@/sonic3air/scripts \
               data@/sonic3air/data \
               ../oxygenengine/data@/sonic3air/data \
               oxygenproject.json@/sonic3air/oxygenproject.json \
     --use-preload-cache"

for f in sonic3air_web.js sonic3air_web.wasm sonic3air.data loader.js; do
  cp "$EM/dist/$f" "$HERE/$f"
done
echo "Build outputs copied next to sonic3air_web.html"
