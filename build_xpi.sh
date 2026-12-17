#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="$(node -p "require('${ROOT_DIR}/manifest.json').version")"
OUT_FILE="${ROOT_DIR}/zotero-lescribeaudio-srt-fr-${VERSION}.xpi"

rm -f "${OUT_FILE}"

(
  cd "${ROOT_DIR}"
  zip -X -r "${OUT_FILE}" manifest.json bootstrap.js src/cleaner.js LICENSE
)

echo "Built Zotero 7 XPI: ${OUT_FILE}"
shasum -a 256 "${OUT_FILE}"
unzip -l "${OUT_FILE}"
