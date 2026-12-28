#!/usr/bin/env node
"use strict";
/* Pengambil berita teknologi untuk GitHub Actions (tanpa API key, tanpa dependency).
   Membaca Google News RSS Indonesia, menulis js/news.json hanya bila isi berubah. */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const OUT = path.join(ROOT, "js", "news.json");
const FEED_URL = process.env.NEWS_FEED_URL ||
  "https://news.google.com/rss/search?q=teknologi+OR+AI+OR+gadget+when:2d&hl=id&gl=ID&ceid=ID:id";
const LIMIT = 15;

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
    const link = (b.match(/<link>([^<]+)<\/link>/i) || [, ""])[1].trim();
    const pubDate = pick(b, "pubDate");
    const sourceM = b.match(/<source[^>]*url="([^"]*)"[^>]*>([\s\S]*?)<\/source>/i);
    const source = sourceM ? decode(sourceM[2]) : "";
    const sourceUrl = sourceM ? sourceM[1] : "";
    if (!title || !link) continue;
    const cleanTitle = source && title.endsWith(" - " + source)
      ? title.slice(0, -(source.length + 3)).trim() : title;
    let isoDate = "";
    if (pubDate) {
      const d = new Date(pubDate);
      if (!Number.isNaN(d.getTime())) isoDate = d.toISOString();
    }
    items.push({ title: cleanTitle, link, pubDate, isoDate, source, sourceUrl });
  }
  return items;
}

async function fetchFeed(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "PikselPopNews/1.0 (+https://mzrteknomuda-code.github.io/)" },
        signal: AbortSignal.timeout(25000)
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (e) {
      console.log("percobaan " + attempt + " gagal: " + e.message);
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

async function main() {
  const xml = await fetchFeed(FEED_URL);
  const items = parse(xml);
  if (!items.length) throw new Error("Feed kosong / tidak bisa diparse");

  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch (e) { /* belum ada */ }
  const prevItems = prev && Array.isArray(prev.items) ? prev.items : [];
  const same = JSON.stringify(prevItems) === JSON.stringify(items);

  if (same) {
    console.log("✓ Berita tidak berubah (" + items.length + " item) — tidak perlu commit.");
    fs.writeFileSync(path.join(ROOT, ".news-changed"), "0");
    return;
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    source: "Google News RSS (teknologi, Indonesia)",
    feedUrl: FEED_URL,
    count: items.length,
    items
  };
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + "\n");
  fs.writeFileSync(path.join(ROOT, ".news-changed"), "1");
  console.log("✓ Berita diperbarui: " + items.length + " item.");
  items.slice(0, 3).forEach((it) => console.log("  - " + it.title + " (" + it.source + ")"));
}

main().catch((e) => { console.error("✖ update-news: " + e.message); process.exit(1); });
