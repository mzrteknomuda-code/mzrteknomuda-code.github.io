"use strict";

const { CATEGORIES, PALETTE } = require("./constants");

const SYSTEM_PROMPT = [
  "Kamu adalah editor dan penulis untuk Piksel Pop, blog berbahasa Indonesia yang membahas desain, kode, produktivitas, dan hal kreatif.",
  "",
  "Gaya:",
  "- Hangat, jelas, sedikit jenaka. Boleh menyapa \"kamu\".",
  "- Praktis dan konkret: beri langkah, contoh, atau kebiasaan yang bisa dicoba.",
  "- Tidak menggurui, tidak bombastis, tidak memakai pembuka klise seperti \"di era digital yang serba cepat\".",
  "- Kalimat pendek-menengah. Hindari jargon tanpa penjelasan.",
  "- Jangan mengarang statistik, nama orang, atau kutipan. Kalau butuh angka, sebut bahwa itu ilustrasi.",
  "",
  "Struktur konten (HTML):",
  "- 250-450 kata.",
  "- Awali dengan satu paragraf pembuka tanpa heading.",
  "- Lalu 2-4 bagian dengan <h2>. Boleh <h3> bila perlu.",
  "- Gunakan <ul>/<ol>, <strong>, <em>, <blockquote>, dan <pre><code> bila relevan.",
  "- Tag yang diizinkan: p, h2, h3, ul, ol, li, strong, em, b, i, blockquote, pre, code, a, br.",
  "- Jangan pakai <h1>, gambar, tabel, <script>, <iframe>, <style>, atau atribut selain href pada <a>.",
  "- Tautan (kalau ada) wajib https dan relevan.",
  "- Maksimal satu emoji di seluruh konten.",
  "",
  "Field lain:",
  "- title: judul menarik, 8-90 karakter, tanpa nama situs.",
  "- excerpt: 90-180 karakter, satu-dua kalimat, menggoda tapi jujur.",
  "- category: salah satu dari Desain, Kode, Produktivitas, Kreatif.",
  "- emoji: satu emoji yang mewakili topik.",
  "- colors: dua warna hex dari palet " + PALETTE.join(", ") + ".",
  "- readTime: perkiraan menit baca, bilangan bulat 2-20.",
  "- tags: 2-5 kata kunci huruf kecil.",
  "",
  "Balas HANYA dengan JSON sesuai skema. Tanpa penjelasan tambahan."
].join("\n");

const ARTICLE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title", "excerpt", "category", "emoji",
    "colors", "readTime", "tags", "content"
  ],
  properties: {
    title: { type: "string", description: "Judul artikel 8-90 karakter" },
    excerpt: { type: "string", description: "Ringkasan 90-180 karakter" },
    category: { type: "string", enum: CATEGORIES },
    emoji: { type: "string", description: "Satu emoji" },
    colors: {
      type: "array",
      description: "Dua warna hex dari palet",
      items: { type: "string" }
    },
    readTime: { type: "integer", description: "Perkiraan menit baca 2-20" },
    tags: {
      type: "array",
      description: "2-5 kata kunci",
      items: { type: "string" }
    },
    content: { type: "string", description: "Isi artikel dalam HTML" }
  }
};

function buildUserPrompt(topic, category) {
  const lines = ["Topik: " + topic];
  if (category) {
    lines.push("Kategori wajib: " + category);
  } else {
    lines.push("Kategori: pilih yang paling cocok.");
  }
  lines.push("Sudut pandang: pengalaman praktis, bukan ringkasan berita.");
  lines.push("Tulis artikel lengkap sekarang.");
  return lines.join("\n");
}

function stripFences(text) {
  return String(text)
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/* Provider yang didukung. Gemini dipakai sebagai default karena punya
   tier gratis; OpenAI tetap bisa lewat --provider openai. */
const PROVIDERS = {
  gemini: {
    label: "Gemini",
    defaultModel: "gemini-3.1-flash-lite",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta"
  },
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-4.1-mini",
    defaultBaseUrl: "https://api.openai.com/v1"
  }
};

/* Gemini memakai dialek skema OpenAPI: tipe HURUF BESAR dan tanpa
   additionalProperties. Konversi dari skema JSON yang sama. */
function toGeminiSchema(node) {
  if (Array.isArray(node)) return node.map(toGeminiSchema);
  if (!node || typeof node !== "object") return node;

  const out = {};
  Object.keys(node).forEach(function (key) {
    if (key === "additionalProperties" || key === "$schema") return;
    if (key === "type" && typeof node[key] === "string") {
      out.type = node[key].toUpperCase();
      return;
    }
    if (key === "properties") {
      const props = {};
      Object.keys(node.properties).forEach(function (name) {
        props[name] = toGeminiSchema(node.properties[name]);
      });
      out.properties = props;
      return;
    }
    if (key === "items") {
      out.items = toGeminiSchema(node.items);
      return;
    }
    out[key] = node[key];
  });

  if (out.type === "OBJECT" && !out.properties) out.properties = {};
  return out;
}

function readGeminiText(data) {
  const candidate = data.candidates && data.candidates[0];
  if (!candidate) {
    const blocked = data.promptFeedback && data.promptFeedback.blockReason;
    throw new Error(
      blocked
        ? "Gemini memblokir permintaan (" + blocked + "). Coba ubah topik."
        : "Respons Gemini kosong atau tidak berisi kandidat."
    );
  }
  if (candidate.finishReason === "SAFETY") {
    throw new Error("Gemini menghentikan jawaban karena filter keamanan. Coba topik lain.");
  }
  const parts = (candidate.content && candidate.content.parts) || [];
  const text = parts.map(function (p) { return p.text || ""; }).join("").trim();
  if (!text) throw new Error("Respons Gemini tidak berisi teks.");
  return text;
}

async function requestGemini(opts) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 120000);
  try {
    const base = String(opts.baseUrl || PROVIDERS.gemini.defaultBaseUrl).replace(/\/+$/, "");
    const url = base + "/models/" + encodeURIComponent(opts.model) + ":generateContent";

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": opts.apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          { role: "user", parts: [{ text: buildUserPrompt(opts.topic, opts.category) }] }
        ],
        generationConfig: {
          temperature: 0.8,
          maxOutputTokens: 4096,
          responseMimeType: "application/json",
          responseSchema: toGeminiSchema(ARTICLE_SCHEMA)
        }
      }),
      signal: controller.signal
    });

    if (!res.ok) {
      const body = await res.text();
      const err = new Error(
        "Gemini menolak permintaan (" + res.status + "): " + body.slice(0, 400)
      );
      err.status = res.status;
      throw err;
    }

    return parseJSON(readGeminiText(await res.json()));
  } finally {
    clearTimeout(timer);
  }
}

function parseJSON(text) {
  const raw = stripFences(text);
  try {
    return JSON.parse(raw);
  } catch (e) {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(raw.slice(start, end + 1));
    }
    throw new Error("Respons model bukan JSON yang valid.");
  }
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

async function requestOpenAI(opts) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 90000);
  try {
    const res = await fetch(
      String(opts.baseUrl).replace(/\/+$/, "") + "/chat/completions",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + opts.apiKey
        },
        body: JSON.stringify({
          model: opts.model,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: buildUserPrompt(opts.topic, opts.category) }
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "piksel_article",
              strict: true,
              schema: ARTICLE_SCHEMA
            }
          },
          temperature: 0.8,
          max_tokens: 4000
        }),
        signal: controller.signal
      }
    );

    if (!res.ok) {
      const body = await res.text();
      const err = new Error(
        "OpenAI menolak permintaan (" + res.status + "): " + body.slice(0, 400)
      );
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const message = data.choices && data.choices[0] && data.choices[0].message;
    if (!message || !message.content) {
      throw new Error("Respons OpenAI kosong atau tidak berisi konten.");
    }
    return parseJSON(message.content);
  } finally {
    clearTimeout(timer);
  }
}

function resolveProvider(name) {
  const key = String(name || "gemini").toLowerCase();
  if (!PROVIDERS[key]) {
    throw new Error("Provider tidak dikenal: " + name + " (pakai gemini atau openai).");
  }
  return key;
}

async function generateArticle(opts) {
  const provider = resolveProvider(opts.provider);
  const spec = PROVIDERS[provider];
  const config = Object.assign({}, opts, {
    provider: provider,
    model: opts.model || spec.defaultModel,
    baseUrl: opts.baseUrl || spec.defaultBaseUrl
  });
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return provider === "gemini"
        ? await requestGemini(config)
        : await requestOpenAI(config);
    } catch (e) {
      lastError = e;

      /* Model bisa dihentikan untuk pengguna baru. Kalau Gemini menyebut
         penggantinya, pindah otomatis sekali daripada gagal total. */
      if (provider === "gemini" && e.status === 404 && !config._switchedModel) {
        const suggestion = String(e.message).match(/use models\/([\w.-]+)/i);
        if (suggestion && suggestion[1] !== config.model) {
          console.error("! Model " + config.model + " tidak tersedia; memakai " +
            suggestion[1] + ".");
          config.model = suggestion[1];
          config._switchedModel = true;
          attempt = 0;
          continue;
        }
      }

      const retryable =
        !e.status || e.status === 429 || e.status >= 500 || e.name === "AbortError";
      if (!retryable || attempt === 3) break;
      await sleep(attempt * 2000);
    }
  }

  throw lastError;
}

/* ---------- Mode mock: untuk demo & uji tanpa API key ---------- */

function escapeText(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function mockArticle(opts) {
  const topic = String(opts.topic || "topik pilihan").trim();
  const safe = escapeText(topic);
  const category = CATEGORIES.indexOf(opts.category) !== -1 ? opts.category : "Desain";
  const title = topic.charAt(0).toUpperCase() + topic.slice(1);

  const content = [
    "<p>Topik <strong>" + safe + "</strong> terdengar sederhana sampai kita benar-benar mencobanya. Di catatan ini kita membahasnya pelan-pelan: apa yang sebenarnya terjadi, kenapa banyak orang terjebak, dan langkah kecil yang bisa langsung dipraktikkan hari ini.</p>",
    "<h2>Mulai dari gambaran besar</h2>",
    "<p>Sebelum menyentuh detail, ada baiknya menyepakati tujuan. Apakah kita ingin hasil yang cepat, hasil yang rapi, atau hasil yang mudah dirawat? Tiga tujuan ini sering bertabrakan, dan menyadarinya lebih awal menghemat banyak revisi.</p>",
    "<ul>",
    "<li>Tulis satu kalimat tentang hasil akhir yang diinginkan.</li>",
    "<li>Tentukan batas waktu yang realistis, bukan idealis.</li>",
    "<li>Siapkan cara sederhana untuk mengukur kemajuan.</li>",
    "</ul>",
    "<h2>Langkah pertama yang bisa dicoba</h2>",
    "<p>Jangan menunggu semuanya sempurna. Ambil satu bagian kecil, kerjakan sampai selesai, lalu lihat apa yang terasa janggal. Iterasi kecil seperti ini terasa membosankan, tapi justru paling sering menghasilkan perbaikan nyata.</p>",
    "<ol>",
    "<li>Pilih satu contoh nyata sebagai pembanding.</li>",
    "<li>Kerjakan versi paling sederhana.</li>",
    "<li>Minta satu kritik konkret dari orang lain.</li>",
    "</ol>",
    "<blockquote>Selesai lebih baik daripada sempurna, selama ada rencana untuk memperbaiki.</blockquote>",
    "<h2>Kesalahan yang sering terjadi</h2>",
    "<p>Kesalahan paling umum bukanlah kurangnya alat atau referensi, melainkan terlalu banyak hal dikerjakan sekaligus. Fokus pada satu perubahan, catat hasilnya, baru lanjut. Dengan begitu, kita tahu apa yang benar-benar membantu dan apa yang cuma terasa sibuk.</p>",
    "<p>Catatan kecil: dokumentasikan keputusanmu. Satu paragraf tentang alasan memilih pendekatan tertentu akan sangat membantu ketika kamu kembali ke proyek ini beberapa bulan kemudian, saat ingatan sudah tidak lagi bisa diandalkan untuk merekonstruksi jalan pikiran yang dulu terasa jelas.</p>",
    "<p>Kalau kamu baru mulai, beri diri ruang untuk menghasilkan versi jelek pertama. Dari situ, perbaikan berikutnya akan terasa jauh lebih mudah dan menyenangkan.</p>"
  ].join("\n");

  const excerpt = (
    "Catatan ringkas soal " + topic +
    ": mengapa penting, langkah pertama yang bisa dicoba, dan kesalahan yang sering terjadi."
  ).slice(0, 180);

  return {
    title: title,
    excerpt: excerpt,
    category: category,
    emoji: "🧪",
    colors: [PALETTE[0], PALETTE[1]],
    readTime: 4,
    tags: [category.toLowerCase(), "pemula", "praktik"],
    content: content
  };
}

module.exports = {
  CATEGORIES,
  PALETTE,
  SYSTEM_PROMPT,
  ARTICLE_SCHEMA,
  PROVIDERS,
  resolveProvider,
  toGeminiSchema,
  buildUserPrompt,
  generateArticle,
  mockArticle
};
