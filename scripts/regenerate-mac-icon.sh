#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/../build/icons"
iconset=$(mktemp -d "${TMPDIR:-/tmp}/aster-XXXXXX")
trap 'rm -rf "$iconset"' EXIT
mkdir "$iconset/icon.iconset"
for size in 16 32 128 256 512; do
  retina=$((size * 2))
  cp "png/${size}x${size}.png" "$iconset/icon.iconset/icon_${size}x${size}.png"
  cp "png/${retina}x${retina}.png" "$iconset/icon.iconset/icon_${size}x${size}@2x.png"
done
iconutil -c icns "$iconset/icon.iconset" -o "$iconset/icon.icns"
mv "$iconset/icon.icns" mac/icon.icns
