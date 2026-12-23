(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmt(iso) {
    if (!iso) return "";
    try {
      return new Intl.DateTimeFormat("id-ID", {
        day: "numeric", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit",
        timeZone: "Asia/Jakarta"
      }).format(new Date(iso));
    } catch (e) {
      return iso;
    }
  }

  function cardHTML(it) {
    const host = it.source || "Sumber berita";
    const date = fmt(it.isoDate || it.pubDate);
    return (
      '<article class="news-card reveal">' +
        '<a class="news-link" href="' + esc(it.link) + '" target="_blank" rel="noopener nofollow">' +
          '<div class="news-body">' +
            '<div class="news-meta">' +
              '<span class="news-source">' + esc(host) + "</span>" +
              (date ? '<span class="dot-sep" aria-hidden="true">•</span>' +
                '<time datetime="' + esc(it.isoDate || "") + '">' + esc(date) + "</time>" : "") +
            "</div>" +
            '<h2 class="news-title">' + esc(it.title) + "</h2>" +
            '<span class="news-cta">Baca di sumber <span aria-hidden="true">↗</span></span>' +
          "</div>" +
        "</a>" +
      "</article>"
    );
  }

  function getJSON(url) {
    return fetch(url, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function load() {
    const target = document.getElementById("news-list") ||
      document.getElementById("home-news-list");
    if (!target) return;

    const isHome = target.id === "home-news-list";
    const meta = document.getElementById(isHome ? "home-news-meta" : "news-meta");

    getJSON("js/news.json?_=" + Date.now())
      .catch(function () { return getJSON("js/news.json"); })
      .then(function (data) {
        const items = Array.isArray(data.items) ? data.items : [];
        if (meta) {
          meta.textContent = items.length + " berita · diperbarui " + fmt(data.updatedAt);
        }
        if (!items.length) {
          target.innerHTML = '<p class="muted">Belum ada berita. Coba muat ulang sebentar lagi.</p>';
          return;
        }
        const shown = isHome ? items.slice(0, 2) : items;
        target.innerHTML = shown.map(cardHTML).join("");
        target.querySelectorAll(".news-card.reveal").forEach(function (el) {
          el.classList.add("is-visible");
        });
      })
      .catch(function () {
        target.innerHTML =
          '<p class="muted">Gagal memuat berita. ' +
          '<button class="btn btn-ghost" type="button" onclick="location.reload()">Coba lagi</button></p>';
        if (meta) meta.textContent = "Gagal memuat berita.";
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load);
  } else {
    load();
  }
})();
