"use strict";

/* SEO statis Piksel Pop.
   Membuat satu halaman HTML per artikel agar title/description/canonical/
   Open Graph/JSON-LD sudah ada di HTML, tidak bergantung pada JavaScript.
   Juga membuat robots.txt, sitemap.xml, dan gambar OG. */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const HERE = __dirname;
const ROOT = path.resolve(HERE, "..", "..");
const PREFIX = "post-";
const SITE_NAME = "Piksel Pop";
const OG_IMAGE_NAME = "assets/og-piksel-pop.png";

function siteURL(root) {
  const env = process.env.PIKSEL_SITE_URL || "https://mzrteknomuda-code.github.io";
  return env.replace(/\/+$/, "");
}

function adsenseClient(root) {
  const html = fs.readFileSync(path.join(root, "post.html"), "utf8");
  const m = html.match(/name="google-adsense-account"\s+content="([^"]+)"/i);
  return m ? m[1] : "ca-pub-5758876849908095";
}

function loadArticles(file) {
  const src = fs.readFileSync(file, "utf8");
  const list = new Function(src + "\nreturn ARTICLES;")();
  if (!Array.isArray(list)) throw new Error("ARTICLES bukan array di " + file);
  list.forEach(function (a) {
    if (!/^[a-z0-9-]+$/.test(a.id || "")) {
      throw new Error("ID artikel tidak aman untuk nama berkas: " + a.id);
    }
  });
  return list.slice().sort(function (a, b) {
    return String(b.date).localeCompare(String(a.date));
  });
}

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function attr(value) {
  return escapeHTML(value);
}

function formatDate(iso) {
  const fmt = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
  return fmt.format(new Date(String(iso) + "T00:00:00"));
}

function articleHref(article) {
  return PREFIX + article.id + ".html";
}

function canonicalURL(root, article) {
  return siteURL(root) + "/" + articleHref(article);
}

function jsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

/* ---------- Markup artikel (sama seperti js/main.js) ---------- */

function cardHTML(root, article, index) {
  const delay = Math.min((index || 0) * 55, 330);
  return (
    '<article class="card reveal" style="transition-delay:' + delay + 'ms">' +
      '<a class="card-link" href="' + articleHref(article) + '">' +
        '<div class="card-cover" style="--g1:' + article.colors[0] + ";--g2:" + article.colors[1] + '">' +
          '<span class="card-emoji" aria-hidden="true">' + article.emoji + "</span>" +
          '<span class="card-cat">' + escapeHTML(article.category) + "</span>" +
        "</div>" +
        '<div class="card-body">' +
          '<h3 class="card-title">' + escapeHTML(article.title) + "</h3>" +
          '<p class="card-excerpt">' + escapeHTML(article.excerpt) + "</p>" +
          '<div class="card-meta">' +
            "<span>" + formatDate(article.date) + "</span>" +
            '<span class="dot-sep" aria-hidden="true">•</span>' +
            "<span>" + article.readTime + " menit baca</span>" +
          "</div>" +
        "</div>" +
      "</a>" +
    "</article>"
  );
}

function articleHTML(root, article, all) {
  const related = all
    .filter(function (a) { return a.id !== article.id; })
    .sort(function (a, b) {
      return (
        Number(b.category === article.category) -
        Number(a.category === article.category)
      );
    })
    .slice(0, 3);

  return (
    '<article class="post">' +
      '<header class="post-hero wrap-narrow">' +
        '<a class="back-link" href="index.html#artikel">← Semua artikel</a>' +
        '<div class="post-cat-row">' +
          '<span class="post-cat" style="--g1:' + article.colors[0] + ";--g2:" + article.colors[1] + '">' +
            escapeHTML(article.category) +
          "</span>" +
          '<span class="post-read">' + article.readTime + " menit baca</span>" +
        "</div>" +
        '<h1 class="post-title">' + escapeHTML(article.title) + "</h1>" +
        '<p class="post-lede">' + escapeHTML(article.excerpt) + "</p>" +
        '<div class="post-meta">' +
          '<span class="avatar" aria-hidden="true">' + escapeHTML(article.author.charAt(0)) + "</span>" +
          '<div class="post-author"><strong>' + escapeHTML(article.author) + "</strong>" +
            "<span>" + formatDate(article.date) + "</span></div>" +
          '<button class="icon-btn share-btn" type="button" data-copy aria-label="Salin link artikel">🔗</button>' +
        "</div>" +
        '<div class="post-cover" style="--g1:' + article.colors[0] + ";--g2:" + article.colors[1] + '">' +
          '<span aria-hidden="true">' + article.emoji + "</span>" +
        "</div>" +
      "</header>" +
      '<div class="article-body wrap-narrow">' +
        '<div class="prose">' + article.content + "</div>" +
        '<div class="post-end">' +
          '<span class="post-end-emoji" aria-hidden="true">🎉</span>' +
          "<p>Selesai! Kalau tulisan ini berguna, bagikan ke satu teman ya.</p>" +
          '<div class="post-end-actions">' +
            '<button class="btn btn-ghost" type="button" data-copy>🔗 Salin link</button>' +
            '<a class="btn btn-primary" href="index.html#artikel">Baca artikel lain</a>' +
          "</div>" +
        "</div>" +
      "</div>" +
    "</article>" +
    '<div class="wrap-narrow ad-after-article">' +
      '<div class="ad-slot" data-ad="infeed" aria-label="Slot iklan"></div>' +
    "</div>" +
    '<section class="related">' +
      '<div class="wrap related-inner">' +
        '<div class="section-head">' +
          '<h2 class="section-title">Masih hangat <span class="spark" aria-hidden="true">✺</span></h2>' +
          '<a class="link-more" href="index.html#artikel">Lihat semua</a>' +
        "</div>" +
        '<div class="grid">' + related.map(function (a, i) { return cardHTML(root, a, i); }).join("") + "</div>" +
      "</div>" +
    "</section>"
  );
}

/* ---------- Head SEO ---------- */

function seoHead(root, article) {
  const origin = siteURL(root);
  const canonical = canonicalURL(root, article);
  const image = origin + "/" + OG_IMAGE_NAME;
  const tags = article.tags || [];

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": origin + "/#website",
        "url": origin + "/",
        "name": SITE_NAME,
        "inLanguage": "id"
      },
      {
        "@type": "Organization",
        "@id": origin + "/#organization",
        "name": SITE_NAME,
        "url": origin + "/"
      },
      {
        "@type": "WebPage",
        "@id": canonical + "#webpage",
        "url": canonical,
        "name": article.title,
        "description": article.excerpt,
        "isPartOf": { "@id": origin + "/#website" },
        "inLanguage": "id",
        "datePublished": article.date,
        "dateModified": article.date
      },
      {
        "@type": "Article",
        "@id": canonical + "#article",
        "headline": article.title,
        "description": article.excerpt,
        "image": [image],
        "datePublished": article.date,
        "dateModified": article.date,
        "author": { "@type": "Organization", "name": article.author },
        "publisher": { "@id": origin + "/#organization" },
        "mainEntityOfPage": { "@id": canonical + "#webpage" },
        "articleSection": article.category,
        "keywords": tags.join(", "),
        "inLanguage": "id"
      }
    ]
  };

  return [
    '  <link rel="canonical" href="' + attr(canonical) + '">',
    '  <meta property="og:type" content="article">',
    '  <meta property="og:site_name" content="' + attr(SITE_NAME) + '">',
    '  <meta property="og:locale" content="id_ID">',
    '  <meta property="og:title" content="' + attr(article.title) + '">',
    '  <meta property="og:description" content="' + attr(article.excerpt) + '">',
    '  <meta property="og:url" content="' + attr(canonical) + '">',
    '  <meta property="og:image" content="' + attr(image) + '">',
    '  <meta property="og:image:width" content="1200">',
    '  <meta property="og:image:height" content="630">',
    '  <meta name="twitter:card" content="summary_large_image">',
    '  <meta name="twitter:title" content="' + attr(article.title) + '">',
    '  <meta name="twitter:description" content="' + attr(article.excerpt) + '">',
    '  <meta name="twitter:image" content="' + attr(image) + '">',
    '  <script type="application/ld+json">' + jsonForScript(ld) + "</script>"
  ].join("\n");
}

function buildPostHTML(root, article, all, template) {
  const origin = siteURL(root);
  let html = template;

  html = html.replace(
    /<title>[^<]*<\/title>/i,
    "<title>" + escapeHTML(article.title + " — " + SITE_NAME) + "</title>"
  );
  html = html.replace(
    /(<meta name="description" content=")[^"]*("\s*>)/i,
    function (_m, open, close) {
      return open + attr(article.excerpt) + close;
    }
  );
  html = html.replace("</head>", seoHead(root, article) + "\n</head>");
  html = html.replace(
    '<main id="post"></main>',
    '<main id="post" data-static="true">' + articleHTML(root, article, all) + "</main>"
  );
  html = html.replace(/[ \t]*<noscript>[\s\S]*?<\/noscript>\n?/i, "");
  /* Halaman statis tidak butuh data artikel lagi; main.js tetap aman tanpa ARTICLES. */
  html = html.replace(/[ \t]*<script src="js\/articles\.js"><\/script>\n?/i, "");
  /* Share link statis harus memakai URL halaman ini, bukan URL lama. */
  html = html.replace(
    "const url = window.location.href;",
    "const url = window.location.href.split('?')[0].split('#')[0];"
  );
  /* Pastikan tidak ada canonical ganda. */
  if ((html.match(/rel="canonical"/g) || []).length > 1) {
    const parts = html.split(/(<link rel="canonical"[^>]*>\n?)/);
    let seen = false;
    html = parts.filter(function (part) {
      if (/rel="canonical"/.test(part)) {
        if (seen) return false;
        seen = true;
      }
      return true;
    }).join("");
  }
  return html;
}

/* ---------- Sitemap, robots, OG image ---------- */

function buildSitemap(root, articles) {
  const origin = siteURL(root);
  const entries = [
    { loc: origin + "/", changefreq: "weekly", priority: "1.0" },
    { loc: origin + "/berita.html", changefreq: "hourly", priority: "0.7" },
    { loc: origin + "/privasi.html", changefreq: "yearly", priority: "0.3" }
  ].concat(articles.map(function (a) {
    return {
      loc: origin + "/" + articleHref(a),
      lastmod: a.date,
      changefreq: "monthly",
      priority: "0.8"
    };
  }));

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries.map(function (e) {
      return [
        "  <url>",
        "    <loc>" + escapeHTML(e.loc) + "</loc>",
        e.lastmod ? "    <lastmod>" + escapeHTML(e.lastmod) + "</lastmod>" : "",
        "    <changefreq>" + e.changefreq + "</changefreq>",
        "    <priority>" + e.priority + "</priority>",
        "  </url>"
      ].filter(Boolean).join("\n");
    }).join("\n"),
    "</urlset>",
    ""
  ].join("\n");
}

function buildRobots(root) {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    "Sitemap: " + siteURL(root) + "/sitemap.xml",
    ""
  ].join("\n");
}

const CRC_TABLE = (function () {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function buildOGImage() {
  const width = 1200;
  const height = 630;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let p = 0;

  for (let y = 0; y < height; y++) {
    raw[p++] = 0; /* filter: none */
    for (let x = 0; x < width; x++) {
      const t = (x / (width - 1)) * 0.65 + (y / (height - 1)) * 0.35;
      let r = Math.round(124 + (255 - 124) * t);
      let g = Math.round(92 + (159 - 92) * t);
      let b = Math.round(255 + (69 - 255) * t);

      /* Garis diagonal halus sebagai tekstur. */
      if ((x + y) % 180 < 6) {
        r = Math.min(255, r + 24);
        g = Math.min(255, g + 24);
        b = Math.min(255, b + 24);
      }

      /* Lingkaran balon sederhana di tengah. */
      const dx = x - 600;
      const dy = y - 300;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 150) {
        const shine = 1 - d / 150;
        r = Math.round(r + (255 - r) * shine * 0.85);
        g = Math.round(g + (255 - g) * shine * 0.85);
        b = Math.round(b + (255 - b) * shine * 0.85);
      }
      if (Math.abs(dx) < 6 && dy >= 150 && dy < 260) {
        r = Math.round(r * 0.6);
        g = Math.round(g * 0.6);
        b = Math.round(b * 0.6);
      }

      raw[p++] = r;
      raw[p++] = g;
      raw[p++] = b;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  /* bit depth */
  ihdr[9] = 2;  /* color type: truecolor */
  ihdr[10] = 0; /* compression */
  ihdr[11] = 0; /* filter */
  ihdr[12] = 0; /* interlace */

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

/* ---------- Tulis & cek ---------- */

function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), "." + path.basename(file) + ".tmp-" + process.pid);
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function collectFiles(root, write) {
  const articlesFile = path.join(root, "js", "articles.js");
  const templateFile = path.join(root, "post.html");
  if (!fs.existsSync(templateFile)) return null;

  const articles = loadArticles(articlesFile);
  const template = fs.readFileSync(templateFile, "utf8");

  const files = articles.map(function (a) {
    return {
      name: articleHref(a),
      data: Buffer.from(buildPostHTML(root, a, articles, template), "utf8")
    };
  });

  files.push({ name: "sitemap.xml", data: Buffer.from(buildSitemap(root, articles), "utf8") });
  files.push({ name: "robots.txt", data: Buffer.from(buildRobots(root), "utf8") });

  if (write || !fs.existsSync(path.join(root, OG_IMAGE_NAME))) {
    files.push({ name: OG_IMAGE_NAME, data: buildOGImage() });
  }

  const names = files.map(function (f) { return f.name; });
  if (new Set(names).size !== names.length) throw new Error("Nama berkas SEO duplikat.");

  return { articles: articles, files: files };
}

function generateAll(root) {
  root = path.resolve(root || ROOT);
  const planned = collectFiles(root, true);
  if (!planned) return { skipped: true, reason: "post.html tidak ditemukan" };

  const previous = new Map();
  const changed = [];
  const keep = new Set(planned.files.map(function (f) { return f.name; }));

  planned.files.forEach(function (f) {
    const abs = path.join(root, f.name);
    if (fs.existsSync(abs)) previous.set(f.name, fs.readFileSync(abs));
  });

  const stale = fs.readdirSync(root).filter(function (name) {
    return new RegExp("^" + PREFIX + "[a-z0-9-]+\\.html$").test(name) && !keep.has(name);
  });
  stale.forEach(function (name) {
    previous.set(name, fs.readFileSync(path.join(root, name)));
  });

  try {
    planned.files.forEach(function (f) {
      writeAtomic(path.join(root, f.name), f.data);
      changed.push(f.name);
    });
    stale.forEach(function (name) {
      fs.unlinkSync(path.join(root, name));
      changed.push(name);
    });
  } catch (err) {
    changed.forEach(function (name) {
      const abs = path.join(root, name);
      if (previous.has(name)) {
        writeAtomic(abs, previous.get(name));
      } else if (fs.existsSync(abs)) {
        fs.unlinkSync(abs);
      }
    });
    throw err;
  }

  return {
    skipped: false,
    articles: planned.articles.length,
    written: planned.files.map(function (f) { return f.name; }),
    removed: stale,
    siteURL: siteURL(root)
  };
}

function checkAll(root) {
  root = path.resolve(root || ROOT);
  const pass = [];
  const fail = [];
  const origin = siteURL(root);
  const articlesFile = path.join(root, "js", "articles.js");
  const templateFile = path.join(root, "post.html");

  if (!fs.existsSync(articlesFile) || !fs.existsSync(templateFile)) {
    fail.push("js/articles.js atau post.html tidak ditemukan.");
    return { pass: pass, fail: fail };
  }

  let articles;
  try {
    articles = loadArticles(articlesFile);
  } catch (e) {
    fail.push(e.message);
    return { pass: pass, fail: fail };
  }

  const template = fs.readFileSync(templateFile, "utf8");
  let allPostsOK = true;
  articles.forEach(function (a) {
    const name = articleHref(a);
    const file = path.join(root, name);
    if (!fs.existsSync(file)) {
      fail.push(name + " belum dibuat.");
      allPostsOK = false;
      return;
    }
    const html = fs.readFileSync(file, "utf8");
    const canonical = canonicalURL(root, a);
    const needed = [
      "<title>" + escapeHTML(a.title + " — " + SITE_NAME) + "</title>",
      '<link rel="canonical" href="' + attr(canonical) + '">',
      'content="' + attr(a.title) + '"',
      'data-static="true"',
      '<h1 class="post-title">' + escapeHTML(a.title) + "</h1>",
      'type="application/ld+json"'
    ];
    const missing = needed.filter(function (needle) { return html.indexOf(needle) === -1; });
    if (missing.length) {
      fail.push(name + " kurang: " + missing.join(", "));
      allPostsOK = false;
    }
  });
  if (allPostsOK) pass.push("Halaman statis lengkap untuk " + articles.length + " artikel.");

  const robotsFile = path.join(root, "robots.txt");
  const sitemapFile = path.join(root, "sitemap.xml");
  if (fs.existsSync(robotsFile) &&
      fs.readFileSync(robotsFile, "utf8").indexOf("Sitemap: " + origin + "/sitemap.xml") !== -1) {
    pass.push("robots.txt menunjuk ke sitemap.xml.");
  } else {
    fail.push("robots.txt tidak ditemukan atau sitemap belum dicantumkan.");
  }

  if (fs.existsSync(sitemapFile)) {
    const xml = fs.readFileSync(sitemapFile, "utf8");
    const missing = articles.filter(function (a) {
      return xml.indexOf("<loc>" + escapeHTML(canonicalURL(root, a)) + "</loc>") === -1;
    });
    if (!missing.length && /<urlset[\s>]/.test(xml)) {
      pass.push("sitemap.xml memuat semua URL kanonik.");
    } else {
      fail.push("sitemap.xml belum memuat " + missing.length + " URL artikel.");
    }
  } else {
    fail.push("sitemap.xml tidak ditemukan.");
  }

  const ogFile = path.join(root, OG_IMAGE_NAME);
  if (fs.existsSync(ogFile)) {
    const buf = fs.readFileSync(ogFile);
    if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      pass.push("Gambar OG PNG tersedia.");
    } else {
      fail.push("Gambar OG bukan PNG valid.");
    }
  } else {
    fail.push("Gambar OG tidak ditemukan.");
  }

  ["index.html", "privasi.html"].forEach(function (name) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) {
      fail.push(name + " tidak ditemukan.");
      return;
    }
    const html = fs.readFileSync(file, "utf8");
    if (/rel="canonical"/.test(html) &&
        /property="og:title"/.test(html) &&
        /application\/ld\+json/.test(html)) {
      pass.push("Metadata SEO " + name + " lengkap.");
    } else {
      fail.push("Metadata SEO " + name + " belum lengkap.");
    }
  });

  const mainFile = path.join(root, "js", "main.js");
  if (fs.existsSync(mainFile)) {
    const main = fs.readFileSync(mainFile, "utf8");
    if (main.indexOf('return "post-" + article.id + ".html"') !== -1 &&
        main.indexOf('dataset.static') !== -1) {
      pass.push("Tautan artikel memakai halaman statis.");
    } else {
      fail.push("js/main.js belum memakai halaman statis / belum ada guard data-static.");
    }
  }

  return { pass: pass, fail: fail };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.indexOf("--check") !== -1) {
    const result = checkAll(ROOT);
    result.pass.forEach(function (line) { console.log("✓ " + line); });
    result.fail.forEach(function (line) { console.log("✖ " + line); });
    console.log("\n" + result.pass.length + " lolos · " + result.fail.length + " gagal");
    process.exit(result.fail.length ? 1 : 0);
  }

  try {
    const result = generateAll(ROOT);
    if (result.skipped) {
      console.log("· Dilewati: " + result.reason);
    } else {
      console.log("✓ " + result.articles + " halaman artikel statis dibuat.");
      console.log("✓ sitemap.xml, robots.txt, dan " + OG_IMAGE_NAME + " diperbarui.");
      if (result.removed.length) console.log("· Halaman usang dihapus: " + result.removed.join(", "));
      console.log("  Canonical base: " + result.siteURL);
    }
  } catch (e) {
    console.error("✖ " + e.message);
    process.exit(1);
  }
}

module.exports = {
  ROOT,
  PREFIX,
  OG_IMAGE_NAME,
  siteURL,
  loadArticles,
  articleHref,
  canonicalURL,
  generateAll,
  checkAll,
  buildPostHTML,
  buildSitemap,
  buildRobots,
  buildOGImage
};
