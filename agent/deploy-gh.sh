#!/usr/bin/env bash
# Deploy statis Piksel Pop ke GitHub Pages (branch main, root).
# Berkas agent/, backup (*.bak*), dan log tidak ikut ter-push (.gitignore).
#   bash agent/deploy-gh.sh            commit + push + verifikasi live
#   bash agent/deploy-gh.sh --dry-run  lihat berkas yang berubah saja
set -euo pipefail

cd "$(dirname "$0")/.."
export PATH="${PREFIX:-/data/data/com.termux/files/usr}/bin:$PATH"

LIVE="${GITHUB_PAGES_URL:-https://mzrteknomuda-code.github.io}"

if [ "${1:-}" = "--dry-run" ]; then
  echo "Berkas yang akan disinkronkan ke GitHub Pages:"
  git status --short
  exit 0
fi

# Cap stempel versi pada aset agar browser tidak menyajikan js/articles.js lama
# dari cache setelah artikel baru terbit (GitHub Pages memakai cache-control max-age=600).
V="$(node -e 'const c=require("crypto"),fs=require("fs");console.log(c.createHash("sha1").update(["js/articles.js","js/main.js","js/ads.js","js/news-widget.js","css/style.css"].map(f=>fs.readFileSync(f)).join("\0")).digest("hex").slice(0,8))')"
node -e '
const fs=require("fs"), v=process.argv[1];
for (const f of ["index.html","post.html","privasi.html","berita.html"]) {
  let s=fs.readFileSync(f,"utf8");
  const t=s
    .replace(/(js\/(?:articles|main|ads|news-widget)\.js|css\/style\.css)(\?v=[a-f0-9]+)?/g, "$1?v="+v)
    .replace(/href="berita\.html"/g, "href=\"berita.html?v="+v+"\"");
  if (t!==s) fs.writeFileSync(f,t);
}
' "$V"

git add -A
if git diff --cached --quiet; then
  echo "✓ Tidak ada perubahan; GitHub Pages sudah mutakhir."
else
  echo "… mengirim ke GitHub Pages"
  git commit -q -m "Deploy Piksel Pop $(date -u +%Y-%m-%dT%H:%M:%SZ)"
fi

# Sinkronkan dulu dengan origin/main (mis. commit dari GitHub Actions) agar tidak ditolak.
PUSHED=0
for i in 1 2 3; do
  if git pull --rebase --autostash origin main && git push -q origin main; then
    echo "✓ Push selesai."
    PUSHED=1
    break
  fi
  git rebase --abort 2>/dev/null || true
  echo "… push ditolak, coba sinkron ulang ($i/3)"
  sleep 5
done
if [ "$PUSHED" != "1" ]; then
  echo "✖ Gagal push ke GitHub Pages setelah 3 percobaan." >&2
  exit 1
fi

echo "… menunggu GitHub Pages menyelesaikan build"
HEAD_SHA="$(git rev-parse HEAD)"
for i in $(seq 1 36); do
  info="$(gh api repos/mzrteknomuda-code/mzrteknomuda-code.github.io/pages/builds/latest --jq '(.status // "") + " " + (.commit // "")' 2>/dev/null || echo 'unknown')"
  status="${info%% *}"
  bsha="${info#* }"
  if [ "$status" = "built" ] && { [ -z "$bsha" ] || [ "$HEAD_SHA" = "$bsha" ]; }; then
    code="$(curl -sS -o /dev/null -w '%{http_code}' "$LIVE/" 2>/dev/null || echo 000)"
    if [ "$code" = "200" ]; then
      echo "✓ GitHub Pages live: $LIVE/"
      exit 0
    fi
  fi
  sleep 5
done

echo "✖ GitHub Pages belum merespons 200 di $LIVE/ (periksa Actions / Settings > Pages)." >&2
exit 1
