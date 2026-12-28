"use strict";

const { CATEGORIES, ALLOWED_TAGS } = require("./constants");

class ValidationError extends Error {
  constructor(problems) {
    super("Artikel tidak lolos validasi:\n- " + problems.join("\n- "));
    this.name = "ValidationError";
    this.problems = problems;
  }
}

/* Ejaan tidak baku yang sering muncul dari model. Aman diganti,
   hanya bentuk kata utuh, bukan bagian dari kata lain. */
const SPELLING = [
  [/\b[Ss]eringkali\b/g, function (m) { return m[0] === "S" ? "Sering kali" : "sering kali"; }],
  [/\bdi[ ]?karenakan\b/gi, "dikarenakan"],
  [/\bantar[ ]?muka\b/gi, "antarmuka"],
  [/\bdi[ ]?manapun\b/gi, "di mana pun"]
];

function normalizeSpelling(html) {
  return SPELLING.reduce(function (text, pair) {
    return text.replace(pair[0], pair[1]);
  }, html);
}

function wordCount(html) {
  return String(html)
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .split(/\s+/)
    .filter(Boolean).length;
}

function checkContent(html, problems) {
  if (!/^\s*<p[\s>]/i.test(html)) {
    problems.push("Konten harus diawali paragraf <p>, bukan heading.");
  }

  const headings = (html.match(/<h2[\s>]/gi) || []).length;
  if (headings < 2) {
    problems.push("Konten butuh minimal 2 bagian <h2> (sekarang " + headings + ").");
  }

  if (/<\s*(script|style|iframe|img|h1|table|form)\b/i.test(html)) {
    problems.push("Konten memakai tag terlarang (script/style/iframe/img/h1/table/form).");
  }

  if (/javascript\s*:/i.test(html)) {
    problems.push("Konten mengandung URL javascript:.");
  }

  const unknown = new Set();
  const tagRe = /<[^>]+>/g;
  let match;
  while ((match = tagRe.exec(html))) {
    const tag = match[0];
    if (/^<\s*\//.test(tag)) continue; // tag penutup

    const nameMatch = tag.match(/^<\s*([a-zA-Z][a-zA-Z0-9]*)/);
    if (!nameMatch) continue;
    const name = nameMatch[1].toLowerCase();

    if (!ALLOWED_TAGS.has(name)) {
      unknown.add(name);
      continue;
    }

    let attrs = tag.slice(nameMatch[0].length).replace(/\s*\/?>$/, "").trim();
    if (!attrs) continue;

    if (name !== "a") {
      problems.push("<" + name + "> tidak boleh punya atribut.");
      continue;
    }

    const href = attrs.match(/href\s*=\s*"([^"]*)"/i);
    if (!href) {
      problems.push("<a> harus punya atribut href.");
      continue;
    }
    if (!/^https:\/\//i.test(href[1])) {
      problems.push("<a href> harus memakai https://.");
    }
    const rest = attrs.replace(href[0], "").trim();
    if (rest) {
      problems.push("<a> hanya boleh punya atribut href (ditemukan: " + rest.slice(0, 40) + ").");
    }
  }

  if (unknown.size) {
    problems.push("Tag tidak diizinkan: " + Array.from(unknown).join(", ") + ".");
  }

  const words = wordCount(html);
  if (words < 220) {
    problems.push("Konten terlalu pendek (" + words + " kata, minimal 220).");
  }
  return words;
}

/* Validasi + normalisasi keluaran model. Melempar ValidationError bila gagal. */
function validateArticle(raw, options) {
  const opts = options || {};
  const problems = [];
  const str = function (v) { return typeof v === "string" ? v.trim() : ""; };

  const title = str(raw && raw.title).replace(/\s+/g, " ");
  if (title.length < 8 || title.length > 95) {
    problems.push("Judul harus 8-95 karakter (sekarang " + title.length + ").");
  }

  const excerpt = str(raw && raw.excerpt).replace(/\s+/g, " ");
  if (excerpt.length < 60 || excerpt.length > 220) {
    problems.push("Excerpt harus 60-220 karakter (sekarang " + excerpt.length + ").");
  }

  const category = str(raw && raw.category);
  if (CATEGORIES.indexOf(category) === -1) {
    problems.push("Kategori harus salah satu dari: " + CATEGORIES.join(", ") + ".");
  }

  const emoji = str(raw && raw.emoji);
  const emojiLength = Array.from(emoji).length;
  if (emojiLength < 1 || emojiLength > 8) {
    problems.push("Emoji harus diisi satu karakter.");
  }

  let colors = Array.isArray(raw && raw.colors) ? raw.colors : [];
  colors = colors.map(function (c) { return str(c).toUpperCase(); });
  if (colors.length !== 2 || !colors.every(function (c) { return /^#[0-9A-F]{6}$/.test(c); })) {
    problems.push("Colors harus berisi 2 warna hex, contoh [\"#7C5CFF\", \"#57C7FF\"].");
  }

  const tags = Array.isArray(raw && raw.tags)
    ? raw.tags.map(function (t) { return str(t).toLowerCase(); }).filter(Boolean)
    : [];
  const uniqueTags = tags.filter(function (t, i) { return tags.indexOf(t) === i; });
  if (uniqueTags.length < 2 || uniqueTags.length > 5) {
    problems.push("Tags harus berisi 2-5 kata kunci (sekarang " + uniqueTags.length + ").");
  }
  if (uniqueTags.some(function (t) { return t.length > 24; })) {
    problems.push("Setiap tag maksimal 24 karakter.");
  }

  const content = normalizeSpelling(str(raw && raw.content));
  let words = 0;
  if (!content) {
    problems.push("Konten kosong.");
  } else if (content.length > 20000) {
    problems.push("Konten terlalu panjang (maksimal 20.000 karakter).");
  } else {
    words = checkContent(content, problems);
  }

  let readTime = raw && raw.readTime;
  if (!Number.isInteger(readTime) || readTime < 2 || readTime > 20) {
    readTime = Math.max(3, Math.round(words / 200) || 3);
  }

  if (problems.length) throw new ValidationError(problems);

  return {
    title: title,
    excerpt: excerpt,
    category: opts.category || category,
    emoji: emoji,
    colors: colors,
    date: opts.date,
    readTime: readTime,
    author: opts.author,
    tags: uniqueTags,
    content: content,
    words: words
  };
}

module.exports = { validateArticle, ValidationError, wordCount };
