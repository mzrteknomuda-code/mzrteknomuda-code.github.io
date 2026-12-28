"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const seo = require("./seo");

function todayISO() {
  const d = new Date();
  const pad = function (n) { return String(n).padStart(2, "0"); };
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function slugify(text) {
  const slug = String(text)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || "artikel";
}

/* Cari id yang sudah dipakai di articles.js (hanya baris berindentasi 4 spasi). */
function idsFromSource(src) {
  const ids = [];
  const re = /^\s{4}id:\s*"([^"]+)"/gm;
  let m;
  while ((m = re.exec(src))) ids.push(m[1]);
  return ids;
}

function readExistingIds(file) {
  return idsFromSource(fs.readFileSync(file, "utf8"));
}

function uniqueId(base, ids) {
  if (ids.indexOf(base) === -1) return base;
  let n = 2;
  while (ids.indexOf(base + "-" + n) !== -1) n++;
  return base + "-" + n;
}

function escapeTemplate(html) {
  return String(html)
    .replace(/\\/g, "\\\\")
    .replace(/`/g, "\\`")
    .replace(/\$\{/g, "\\${");
}

function toLiteral(article) {
  const tags = article.tags.map(function (t) { return JSON.stringify(t); }).join(", ");
  return [
    "  {",
    "    id: " + JSON.stringify(article.id) + ",",
    "    title: " + JSON.stringify(article.title) + ",",
    "    excerpt: " + JSON.stringify(article.excerpt) + ",",
    "    category: " + JSON.stringify(article.category) + ",",
    "    emoji: " + JSON.stringify(article.emoji) + ",",
    "    colors: [" + JSON.stringify(article.colors[0]) + ", " + JSON.stringify(article.colors[1]) + "],",
    "    date: " + JSON.stringify(article.date) + ",",
    "    readTime: " + article.readTime + ",",
    "    author: " + JSON.stringify(article.author) + ",",
    "    tags: [" + tags + "],",
    "    content: `" + escapeTemplate(article.content).trim() + "`",
    "  }"
  ].join("\n");
}

/* Sisipkan artikel baru sebelum penutup array, dengan backup + cek sintaks. */
function appendToArticles(file, article) {
  const abs = path.resolve(file);
  const src = fs.readFileSync(abs, "utf8");
  const ids = idsFromSource(src);

  const articleData = Object.assign({}, article);
  if (!articleData.date) articleData.date = todayISO();
  if (!articleData.author) articleData.author = "Tim Piksel Pop";
  articleData.id = uniqueId(articleData.id || slugify(articleData.title), ids);

  const marker = src.lastIndexOf("];");
  if (marker === -1) {
    throw new Error("Tidak menemukan penutup array \"];\" di " + abs);
  }

  const head = src.slice(0, marker).replace(/\s+$/, "");
  const tail = src.slice(marker);
  const next = head + ",\n\n" + toLiteral(articleData) + "\n" + tail;

  const backup = abs + ".bak";
  fs.copyFileSync(abs, backup);
  fs.writeFileSync(abs, next);

  const check = spawnSync(process.execPath, ["--check", abs], { encoding: "utf8" });
  if (check.status !== 0) {
    fs.copyFileSync(backup, abs);
    throw new Error(
      "Hasil edit gagal dicek sintaksnya, file dikembalikan dari backup.\n" +
      String(check.stderr || check.stdout || "").split("\n").slice(0, 4).join("\n")
    );
  }

  /* Halaman statis + sitemap ikut diperbarui agar SEO tidak ketinggalan. */
  const root = path.resolve(path.dirname(abs), "..");
  let generated = false;
  if (fs.existsSync(path.join(root, "post.html"))) {
    try {
      seo.generateAll(root);
      generated = true;
    } catch (err) {
      fs.copyFileSync(backup, abs);
      throw new Error(
        "Gagal membuat halaman statis/sitemap; js/articles.js dikembalikan dari backup.\n" +
        err.message
      );
    }
  }

  return { id: articleData.id, backup: backup, file: abs, generated: generated };
}

module.exports = {
  todayISO,
  slugify,
  idsFromSource,
  readExistingIds,
  uniqueId,
  toLiteral,
  escapeTemplate,
  toLiteral,
  appendToArticles
};
