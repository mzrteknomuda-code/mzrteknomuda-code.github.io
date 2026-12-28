"use strict";

/* Nilai yang dipakai bersama oleh agent. */

const CATEGORIES = ["Desain", "Kode", "Produktivitas", "Kreatif"];

const PALETTE = [
  "#7C5CFF", // ungu
  "#57C7FF", // biru langit
  "#FFD93D", // kuning
  "#FF6B6B", // koral
  "#4ECDC4", // mint
  "#FF7BA9", // pink
  "#FF9F45"  // oranye
];

/* Tag HTML yang boleh muncul di konten artikel.
   Di luar daftar ini, artikel ditolak. */
const ALLOWED_TAGS = new Set([
  "p", "h2", "h3", "ul", "ol", "li", "strong", "em", "b", "i",
  "blockquote", "pre", "code", "a", "br"
]);

module.exports = { CATEGORIES, PALETTE, ALLOWED_TAGS };
