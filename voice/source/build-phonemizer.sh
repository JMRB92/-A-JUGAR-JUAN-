#!/usr/bin/env bash
# Build the exact distributed phonemizer, rather than redistribute an opaque npm binary.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
PIPER=cfff8e52ebaea37c7e953ae2d06b174acb827ac4
ESPEAK=0f65aa301e0d6bae5e172cc74197d32a6182200f
EMSDK=3.1.47
mkdir -p "$ROOT/voice/assets" "$ROOT/voice/source"
cd "$WORK"
git clone https://github.com/wide-video/piper-phonemize.git piper
git -C piper checkout --detach "$PIPER"
git clone https://github.com/rhasspy/espeak-ng.git espeak
git -C espeak checkout --detach "$ESPEAK"
# Preserve unmodified corresponding source and the actual build recipe.
git -C piper archive --format=tar.gz -o "$ROOT/voice/source/piper-phonemize.tar.gz" HEAD
git -C espeak archive --format=tar.gz -o "$ROOT/voice/source/espeak-ng.tar.gz" HEAD
cp espeak/COPYING "$ROOT/voice/source/GPL-3.0.txt"
cp "$ROOT/scripts/build-phonemizer.sh" "$ROOT/voice/source/build-phonemizer.sh"
cd espeak
./autogen.sh
./configure --without-pcaudiolib --without-sonic --without-mbrola
make -j2
cd "$WORK"
git clone --branch "$EMSDK" --depth 1 https://github.com/emscripten-core/emsdk.git emsdk
cd emsdk
./emsdk install "$EMSDK"
./emsdk activate "$EMSDK"
source ./emsdk_env.sh
TOOLCHAIN_FILE="$WORK/emsdk/upstream/emscripten/cmake/Modules/Platform/Emscripten.cmake"
sed -i -E 's/int\s+(iswalnum|iswalpha|iswblank|iswcntrl|iswgraph|iswlower|iswprint|iswpunct|iswspace|iswupper|iswxdigit)\(wint_t\)/\/\/\0/g' ./upstream/emscripten/cache/sysroot/include/wchar.h
cp ./upstream/emscripten/cache/sysroot/include/wchar.h "$ROOT/voice/source/wchar-patched.h"
cd "$WORK/piper"
emmake cmake -Bbuild -DCMAKE_INSTALL_PREFIX=install -DCMAKE_TOOLCHAIN_FILE="$TOOLCHAIN_FILE" -DBUILD_TESTING=OFF -G "Unix Makefiles" -DCMAKE_CXX_FLAGS="-O3 -s INVOKE_RUN=0 -s MODULARIZE=1 -s EXPORT_NAME='createPiperPhonemize' -s EXPORTED_FUNCTIONS='[_main]' -s EXPORTED_RUNTIME_METHODS='[callMain, FS]' --preload-file $WORK/espeak/espeak-ng-data@/espeak-ng-data"
# The upstream recipe requires these two fixes when cross-compiling.
emmake cmake --build build --config Release || {
 sed -i 's+$(MAKE) $(MAKESILENT) -f CMakeFiles/data.dir/build.make CMakeFiles/data.dir/build+#\0+g' build/e/src/espeak_ng_external-build/CMakeFiles/Makefile2
 sed -i 's/using namespace std/\/\/\0/g' build/e/src/espeak_ng_external/src/speechPlayer/src/speechWaveGenerator.cpp
 emmake cmake --build build --config Release
}
for f in js wasm data; do
  file="$(find build -type f -name "piper_phonemize.$f" -print -quit)"
  test -n "$file"
  cp "$file" "$ROOT/voice/assets/piper_phonemize.$f"
done
printf 'piper-phonemize=%s\nespeak-ng=%s\nemscripten=3.1.47\n' "$PIPER" "$ESPEAK" > "$ROOT/voice/source/versions.txt"
