#!/usr/bin/env bash
# Penjaga jadwal untuk cron: cek usia terbitan terakhir sebelum menjalankan auto.sh.
# Cron dipanggil tiap jam; artikel baru ditulis paling cepat setiap AUTO_MIN_INTERVAL_HOURS jam.
# Bila Termux sempat mati dan jadwal terlewat, run berikutnya otomatis mengejar (catch-up)
# tanpa mengirim banyak artikel sekaligus.
# Selain artikel, tiap run juga menyegarkan berita teknologi (agent/news.js) lalu
# mendeploy bila ada perubahan.
#   AUTO_MIN_INTERVAL_HOURS=24 (default: harian)
#   AUTO_MIN_INTERVAL_HOURS=168 (mingguan)
set -euo pipefail

cd "$(dirname "$0")/.."
export PATH="${PREFIX:-/data/data/com.termux/files/usr}/bin:$PATH"

MIN_HOURS="${AUTO_MIN_INTERVAL_HOURS:-24}"
LOG="${AUTO_LOG_FILE:-agent/agent.log}"

now_utc() { date -u +%FT%TZ; }

# 1) Segarkan berita teknologi (best effort; jangan gagalkan run artikel).
NEWS_CHANGED=0
if node agent/news.js >> agent/cron.log 2>&1; then
  if ! git diff --quiet -- js/news.json 2>/dev/null; then
    NEWS_CHANGED=1
    echo "[$(now_utc)] ✓ berita diperbarui" >> agent/cron.log
  fi
else
  echo "[$(now_utc)] ! gagal memperbarui berita" >> agent/cron.log
fi

LAST_LINE="$(grep '✓ live:' "$LOG" 2>/dev/null | tail -1 || true)"
if [ -z "$LAST_LINE" ]; then
  echo "[$(now_utc)] … belum ada terbitan tercatat, jalankan auto"
  exec bash agent/auto.sh
fi

TS="$(printf '%s\n' "$LAST_LINE" | sed -n 's/^\[\([0-9T:.Z-]*\)\].*/\1/p')"
if [ -z "$TS" ] || ! LAST_EPOCH="$(date -u -d "$TS" +%s 2>/dev/null)"; then
  echo "[$(now_utc)] ! timestamp terbitan tidak terbaca, jalankan auto"
  exec bash agent/auto.sh
fi

ELAPSED_HOURS=$(( ($(date -u +%s) - LAST_EPOCH) / 3600 ))
if [ "$ELAPSED_HOURS" -lt "$MIN_HOURS" ]; then
  echo "[$(now_utc)] · dilewati: terbit ${ELAPSED_HOURS} jam lalu (min ${MIN_HOURS} jam)"
  if [ "$NEWS_CHANGED" = "1" ]; then
    echo "[$(now_utc)] … deploy pembaruan berita" >> agent/cron.log
    bash agent/deploy.sh --yes >> agent/cron.log 2>&1 || echo "[$(now_utc)] ! deploy berita gagal" >> agent/cron.log
  fi
  exit 0
fi

echo "[$(now_utc)] … jatuh tempo (${ELAPSED_HOURS} jam), jalankan auto"
exec bash agent/auto.sh
