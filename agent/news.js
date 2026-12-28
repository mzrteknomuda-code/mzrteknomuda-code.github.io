#!/usr/bin/env node
"use strict";
/* Ambil berita teknologi terbaru dari Google News RSS dan tulis ke js/news.json.
   Dipakai oleh berita.html (render sisi klien) dan bisa dijalankan via cron.
   Tanpa API key. */

const https = require("https");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "js", "news.json");
const FEED_URL = process.env.NEWS_FEED_URL ||
  "https://news.google.com/rss/search?q=teknologi+OR+AI+OR+gadget+when:2d&hl=id&gl=ID&ceid=ID:id";
const LIMIT = Math.max(5, Math.min(30, Number(process.env.NEWS_LIMIT || 15)));

function get(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { "User-Agent": "PikselPopNews/1.0 (+https://mzrteknomuda-code.github.io/)" }
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(get(res.headers.location));
      }
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error("HTTP " + res.statusCode + " untuk feed"));
        }
        resolve(data);
      });
    });
    req.on("error", reject);
    req.setTimeout(20000, () => { req.destroy(new Error("Timeout ambil feed")); });
  });
}

function decode(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ").trim();
}

function pick(block, tag) {
  const re = new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">", "i");
  const m = block.match(re);
  return m ? decode(m[1]) : "";
}

function parse(xml) {
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = re.exec(xml)) && items.length < LIMIT) {
    const b = m[1];
    const title = pick(b, "title");
    const link = (b.match(/<link>([^<]+)<\/link>/i) || [,""])[1].trim();
    const pubDate = pick(b, "pubDate");
    const sourceM = b.match(/<source[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/i);
    const source = sourceM ? decode(sourceM[2]) : "";
    const sourceUrl = sourceM ? sourceM[1] : "";
    if (!title || !link) continue;
    // bersihkan judul " - NamaSumber" di akhir (duplikat)
    const cleanTitle = source && title.endsWith(" - " + source)
      ? title.slice(0, -(source.length + 3)).trim() : title;
    items.push({
      title: cleanTitle,
      link,
      pubDate,
      isoDate: pubDate ? new Date(pubDate).toISOString() : "",
      source,
      sourceUrl
    });
  }
  return items;
}

async function main() {
  const xml = await get(FEED_URL);
  const items = parse(xml);
  if (!items.length) throw new Error("Feed kosong / tidak bisa diparse");

  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (e) { /* belum ada */ }
  const same = prev && JSON.stringify(prev.items) === JSON.stringify(items);

  const payload = {
    updatedAt: same && prev.updatedAt ? prev.updatedAt : new Date().toISOString(),
    source: "Google News RSS (teknologi, Indonesia)",
    feedUrl: FEED_URL,
    count: items.length,
    items
  };
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + "\n");
  console.log((same ? "· news: tidak berubah (" : "✓ news: ") + items.length + " item)" + (same ? "" : " -> " + path.relative(ROOT, OUT)));
  if (!same) for (const it of items.slice(0, 3)) console.log("  - " + it.title + " (" + it.source + ")");
}

main().catch((e) => { console.error("✖ news: " + e.message); process.exit(1); });
