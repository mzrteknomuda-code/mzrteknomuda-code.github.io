#!/usr/bin/env bash
# Pembungkus deploy Piksel Pop. Host utama = GitHub Pages (cepat, gratis, root domain).
#   ./agent/deploy.sh --yes            commit + push ke GitHub Pages (default)
#   ./agent/deploy.sh --dry-run        lihat berkas yang berubah
#   ./agent/deploy.sh --github         alias eksplisit ke GitHub Pages
#   ./agent/deploy.sh --netlify [--yes|--check|--dry-run]
#                                      pakai Netlify API (butuh ~/.netlify/token & site)
set -euo pipefail

cd "$(dirname "$0")/.."

case "${1:-}" in
  --netlify)
    shift
    TOKEN_FILE="$HOME/.netlify/token"
    SITE_FILE="$HOME/.netlify/site"
    if [ ! -f "$TOKEN_FILE" ]; then
      echo "✖ $TOKEN_FILE belum ada." >&2
      exit 1
    fi
    if [ ! -f "$SITE_FILE" ]; then
      echo "✖ $SITE_FILE belum ada." >&2
      exit 1
    fi
    exec env NETLIFY_AUTH_TOKEN="$(cat "$TOKEN_FILE")" \
             NETLIFY_SITE_ID="$(cat "$SITE_FILE")" \
             node agent/deploy.js "$@"
    ;;
  --github)
    shift
    exec bash "$(dirname "$0")/deploy-gh.sh" "$@"
    ;;
  *)
    exec bash "$(dirname "$0")/deploy-gh.sh" "$@"
    ;;
esac
