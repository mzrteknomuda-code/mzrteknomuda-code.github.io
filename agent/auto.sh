#!/usr/bin/env bash
# Pembungkus untuk cron: siapkan PATH Termux lalu jalankan agent/auto.js.
#   ./agent/auto.sh            tulis satu artikel + deploy
#   ./agent/auto.sh --dry-run  coba tanpa menulis
# Key Gemini dibaca dari ~/.gemini_key, token Netlify dari ~/.netlify/.
set -euo pipefail

cd "$(dirname "$0")/.."

export PATH="${PREFIX:-/data/data/com.termux/files/usr}/bin:$PATH"

exec node agent/auto.js "$@"
