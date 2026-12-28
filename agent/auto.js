#!/usr/bin/env node
"use strict";

/* Penulisan + deploy otomatis Piksel Pop.
   Satu kali jalan = satu artikel baru, lalu deploy.

   Alur:
     1. pilih topik dari agent/topics.txt yang belum pernah terbit
     2. minta artikel ke Gemini (key dari ~/.gemini_key)
     3. validasi; kalau gagal, coba sekali lagi
     4. sisipkan ke js/articles.js (dengan backup)
     5. deploy lewat agent/deploy.sh (GitHub Pages; Netlify opsional dengan --netlify)
     6. kalau deploy gagal, js/articles.js dikembalikan dari backup

   Dipakai oleh cron; juga bisa dijalankan manual. */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const TOPICS = path.join(ROOT, "agent", "topics.txt");
const USED_TOPICS = path.join(ROOT, "agent", "topics-used.txt");
const LOG = path.join(ROOT, "agent", "agent.log");
const LOCK = path.join(ROOT, "agent", ".auto.lock");
const KEY_FILE = path.join(os.homedir(), ".gemini_key");
const DEFAULT_SITE = process.env.PIKSEL_SITE_URL || "https://mzrteknomuda-code.github.io";

const {
  generateArticle, PROVIDERS, resolveProvider
} = require("./lib/generate");
const { validateArticle, ValidationError } = require("./lib/validate");
const {
  slugify, readExistingIds, appendToArticles, todayISO
} = require("./lib/publish");

const argv = process.argv.slice(2);

const opts = {
  dryRun: argv.indexOf("--dry-run") !== -1,
  noDeploy: argv.indexOf("--no-deploy") !== -1,
  list: argv.indexOf("--list") !== -1,
  help: argv.indexOf("--help") !== -1 || argv.indexOf("-h") !== -1,
  topic: valueOf("--topic") || "",
  provider: valueOf("--provider") || process.env.PIKSEL_PROVIDER || "gemini",
  model: valueOf("--model") || process.env.PIKSEL_MODEL || "",
  site: valueOf("--site") || DEFAULT_SITE,
  file: valueOf("--file")
};

const ARTICLES = path.resolve(ROOT, opts.file || "js/articles.js");

function valueOf(flag) {
  const i = argv.indexOf(flag);
  if (i === -1) return "";
  const v = argv[i + 1];
  return v && !v.startsWith("--") ? v : "";
}

function help() {
  console.log(`Penulisan + deploy otomatis Piksel Pop

Pemakaian:
  node agent/auto.js                 Tulis satu artikel dari topics.txt, lalu deploy
  node agent/auto.js --dry-run       Hanya hasilkan & tampilkan, tanpa menulis/deploy
  node agent/auto.js --no-deploy     Tulis ke articles.js, jangan deploy
  node agent/auto.js --topic "Ide"   Pakai topik sendiri
  node agent/auto.js --list          Lihat topik yang belum/sudah dipakai
  node agent/auto.js --site <url>    URL untuk verifikasi setelah deploy

Opsi lain:
  --provider gemini|openai   Default: gemini
  --model <nama>             Default: model bawaan provider

Log: agent/agent.log`);
}

function log(line) {
  const text = "[" + new Date().toISOString() + "] " + line;
  console.log(text);
  try {
    fs.appendFileSync(LOG, text + "\n");
  } catch (e) { /* log tidak boleh menggagalkan proses */ }
}

function fail(message) {
  log("✖ " + message);
  process.exitCode = 1;
}

function readTopics() {
  if (!fs.existsSync(TOPICS)) throw new Error("Daftar topik tidak ada: " + TOPICS);
  return fs.readFileSync(TOPICS, "utf8")
    .split("\n")
    .map(function (line) { return line.trim(); })
    .filter(function (line) { return line && line.charAt(0) !== "#"; })
    .map(function (line) {
      const parts = line.split("|");
      return {
        category: parts.length > 1 ? parts[0].trim() : "",
        topic: (parts.length > 1 ? parts.slice(1).join("|") : parts[0]).trim()
      };
    })
    .filter(function (t) { return t.topic; });
}

function readUsedTopics() {
  try {
    return fs.readFileSync(USED_TOPICS, "utf8")
      .split("\n")
      .map(function (line) { return line.trim(); })
      .filter(Boolean);
  } catch (e) {
    return [];
  }
}

function markTopicUsed(topic) {
  try {
    fs.appendFileSync(USED_TOPICS, topic.trim() + "\n");
  } catch (e) {
    log("! Tidak bisa mencatat topik terpakai: " + e.message);
  }
}

/* Topik dianggap terpakai kalau tercatat di topics-used.txt, atau
   (untuk artikel lama) slug-nya sudah ada di articles.js. */
function isUsed(topic, ids, usedTopics) {
  if ((usedTopics || []).indexOf(topic.trim()) !== -1) return true;
  const base = slugify(topic);
  return ids.some(function (id) {
    return id === base || id.indexOf(base + "-") === 0;
  });
}

function acquireLock() {
  try {
    const fd = fs.openSync(LOCK, "wx");
    fs.writeSync(fd, String(process.pid));
    fs.closeSync(fd);
    return true;
  } catch (e) {
    let pid = 0;
    try { pid = Number(fs.readFileSync(LOCK, "utf8")); } catch (err) { /* abaikan */ }
    if (pid && isAlive(pid)) {
      log("! Proses lain masih berjalan (pid " + pid + "), keluar.");
      return false;
    }
    fs.writeFileSync(LOCK, String(process.pid));
    return true;
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return false;
  }
}

function releaseLock() {
  try { fs.unlinkSync(LOCK); } catch (e) { /* sudah hilang */ }
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function runDeploy() {
  const result = spawnSync("bash", [path.join(ROOT, "agent", "deploy.sh"), "--yes"], {
    cwd: ROOT,
    encoding: "utf8",
    env: process.env
  });
  const out = ((result.stdout || "") + (result.stderr || "")).trim();
  out.split("\n").filter(Boolean).forEach(function (line) { log("  " + line); });
  return result;
}

async function liveHasArticle(id) {
  if (!opts.site) return true;
  const url = opts.site.replace(/\/+$/, "") + "/js/articles.js?_=" + Date.now();
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (res.ok) {
        const text = await res.text();
        if (text.indexOf('id: "' + id + '"') !== -1) return true;
      }
    } catch (e) { /* coba lagi */ }
    if (attempt < 6) await sleep(5000);
  }
  return false;
}

async function generateWithRetry(topic, category) {
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await generateArticle({
        provider: opts.provider,
        topic: topic,
        category: category,
        model: opts.model,
        apiKey: readKey()
      });
      if (category) raw.category = category;
      return validateArticle(raw, {
        date: todayISO(),
        author: "Tim Piksel Pop"
      });
    } catch (e) {
      lastError = e;
      log("! Percobaan " + attempt + " gagal:");
      logBlock(e.message);
      if (e instanceof ValidationError) {
        // Coba sekali lagi: model bisa menghasilkan hal berbeda.
        continue;
      }
      throw e;
    }
  }
  throw lastError;
}

function firstLine(text) {
  return String(text || "").split("\n").filter(Boolean)[0] || "";
}

function logBlock(text) {
  String(text || "").split("\n").filter(Boolean).forEach(function (line) {
    log("  " + line);
  });
}

function readKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  if (process.env.GOOGLE_API_KEY) return process.env.GOOGLE_API_KEY;
  if (process.env.OPENAI_API_KEY && opts.provider === "openai") {
    return process.env.OPENAI_API_KEY;
  }
  try {
    return fs.readFileSync(KEY_FILE, "utf8").trim();
  } catch (e) {
    return "";
  }
}

async function main() {
  if (opts.help) return help();

  if (opts.list) {
    const ids = fs.existsSync(ARTICLES) ? readExistingIds(ARTICLES) : [];
    const usedTopics = readUsedTopics();
    readTopics().forEach(function (t) {
      const used = isUsed(t.topic, ids, usedTopics);
      console.log((used ? "  ✓ terbit  " : "  · menunggu ") + "[" + t.category + "] " + t.topic);
    });
    console.log("\n" + ids.length + " artikel sudah terbit.");
    return;
  }

  if (!opts.dryRun && !acquireLock()) return;

  try {
    try {
      opts.provider = resolveProvider(opts.provider);
    } catch (e) {
      return fail(e.message);
    }
    if (!opts.model) opts.model = PROVIDERS[opts.provider].defaultModel;

    if (!readKey()) {
      return fail(
        "Key " + opts.provider + " belum ada. Simpan di " +
        (opts.provider === "gemini" ? "~/.gemini_key" : "~/.openai_key") + "."
      );
    }

    const ids = fs.existsSync(ARTICLES) ? readExistingIds(ARTICLES) : [];
    const usedTopics = readUsedTopics();
    let category = "";
    let topic = opts.topic.trim();

    if (!topic) {
      const next = readTopics().find(function (t) {
        return !isUsed(t.topic, ids, usedTopics);
      });
      if (!next) {
        return fail("Semua topik di agent/topics.txt sudah terbit. Tambah topik baru.");
      }
      topic = next.topic;
      category = next.category;
    }

    log("… topik: " + topic + (category ? " [" + category + "]" : ""));

    const article = await generateWithRetry(topic, category);
    log("✓ artikel: " + article.title + " (" + article.words + " kata)");

    if (opts.dryRun) {
      log("Dry-run: tidak ada berkas yang ditulis dan tidak deploy.");
      console.log(JSON.stringify(article, null, 2));
      return;
    }

    const published = appendToArticles(ARTICLES, article);
    log("✓ terbit: " + published.id + " · backup " + path.relative(ROOT, published.backup));
    if (published.generated) log("✓ seo: halaman statis + sitemap diperbarui");

    if (opts.noDeploy) {
      markTopicUsed(topic);
      log("--no-deploy: selesai tanpa deploy.");
      return;
    }

    log("… deploy");
    let deploy = runDeploy();
    if (deploy.status !== 0) {
      log("! Deploy gagal, coba sekali lagi 15 detik lagi.");
      await sleep(15000);
      deploy = runDeploy();
    }

    if (deploy.status !== 0) {
      fs.copyFileSync(published.backup, ARTICLES);
      return fail("Deploy gagal dua kali. js/articles.js dikembalikan dari backup.");
    }

    markTopicUsed(topic);

    const live = await liveHasArticle(published.id);
    if (live) {
      log("✓ live: " + published.id + " · " + opts.site);
    } else {
      log("! Deploy selesai, tetapi id belum terlihat di " + opts.site +
        " (mungkin cache). Cek beberapa menit lagi.");
    }
  } finally {
    releaseLock();
  }
}

main().catch(function (e) {
  if (e instanceof ValidationError) {
    log("✖ Artikel tidak lolos validasi:");
    logBlock(e.message);
    process.exitCode = 1;
    return;
  }
  fail(e && e.message ? e.message : String(e));
});
