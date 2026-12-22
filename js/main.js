(function () {
  "use strict";

  const root = document.documentElement;
  const THEME_KEY = "pp-theme";

  /* ---------- Tema ---------- */
  function applyTheme(theme) {
    root.dataset.theme = theme;
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.textContent = theme === "dark" ? "☀️" : "🌙";
      btn.setAttribute(
        "aria-label",
        theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"
      );
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#171327" : "#FFF7EC");
  }

  applyTheme(root.dataset.theme || "light");

  const themeBtn = document.getElementById("theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (e) {
        /* localStorage bisa diblokir; abaikan */
      }
    });
  }

  /* ---------- Util ---------- */
  const dateFmt = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });

  function formatDate(iso) {
    return dateFmt.format(new Date(iso + "T00:00:00"));
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer;
  function toast(message) {
    let el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("is-visible");
    }, 2600);
  }

  /* ---------- Reveal on scroll ---------- */
  let observer;
  function initReveal() {
    if (!("IntersectionObserver" in window)) return;
    if (!observer) {
      observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08 }
      );
    }
    document.querySelectorAll(".reveal:not(.is-visible)").forEach(function (el) {
      observer.observe(el);
    });
  }

  /* ---------- Data ---------- */
  const source = typeof ARTICLES !== "undefined" ? ARTICLES : [];
  const sorted = source.slice().sort(function (a, b) {
    return b.date.localeCompare(a.date);
  });

  function postHref(article) {
    return "post-" + article.id + ".html";
  }

  function cardHTML(article, index) {
    const delay = Math.min((index || 0) * 55, 330);
    return (
      '<article class="card reveal" style="transition-delay:' + delay + 'ms">' +
        '<a class="card-link" href="' + postHref(article) + '">' +
          '<div class="card-cover" style="--g1:' + article.colors[0] + ';--g2:' + article.colors[1] + '">' +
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

  function featuredHTML(article) {
    return (
      '<a class="featured-card reveal" href="' + postHref(article) + '" ' +
        'style="--g1:' + article.colors[0] + ";--g2:" + article.colors[1] + '">' +
        '<div class="featured-cover">' +
          '<span class="badge">Sorotan ✦</span>' +
          '<span class="big-emoji" aria-hidden="true">' + article.emoji + "</span>" +
        "</div>" +
        '<div class="featured-body">' +
          '<span class="mini-cat">' + escapeHTML(article.category) + " · " + article.readTime + " menit" + "</span>" +
          "<h3>" + escapeHTML(article.title) + "</h3>" +
          "<p>" + escapeHTML(article.excerpt) + "</p>" +
          '<div class="card-meta">' +
            '<span class="avatar avatar-sm" aria-hidden="true">' + escapeHTML(article.author.charAt(0)) + "</span>" +
            "<span>" + escapeHTML(article.author) + "</span>" +
            '<span class="dot-sep" aria-hidden="true">•</span>' +
            "<span>" + formatDate(article.date) + "</span>" +
          "</div>" +
        "</div>" +
      "</a>"
    );
  }

  /* ---------- Beranda ---------- */
  function initHome() {
    const grid = document.getElementById("article-grid");
    if (!grid) return;

    const featuredEl = document.getElementById("featured");
    const chipsEl = document.getElementById("chips");
    const searchEl = document.getElementById("search");
    const countEl = document.getElementById("result-count");
    const emptyEl = document.getElementById("empty-state");
    const resetEl = document.getElementById("reset-filter");
    const statEl = document.getElementById("stat-posts");

    if (statEl) statEl.textContent = String(source.length);

    const state = { q: "", cat: "Semua" };
    const categories = ["Semua"].concat(
      Array.from(new Set(source.map(function (a) { return a.category; })))
    );

    chipsEl.innerHTML = categories
      .map(function (cat) {
        return (
          '<button class="chip" type="button" data-cat="' + escapeHTML(cat) + '" ' +
          'aria-pressed="' + (cat === state.cat) + '">' + escapeHTML(cat) + "</button>"
        );
      })
      .join("");

    function matches(article) {
      const okCat = state.cat === "Semua" || article.category === state.cat;
      if (!okCat) return false;
      if (!state.q) return true;
      const hay = (
        article.title + " " + article.excerpt + " " +
        article.category + " " + article.author + " " +
        article.tags.join(" ")
      ).toLowerCase();
      return hay.indexOf(state.q) !== -1;
    }

    function render() {
      const results = sorted.filter(matches);
      const first = results[0];
      const rest = results.slice(1);

      if (!results.length) {
        featuredEl.innerHTML = "";
        grid.innerHTML = "";
        emptyEl.hidden = false;
        countEl.textContent = "0 artikel";
      } else {
        emptyEl.hidden = true;
        countEl.textContent =
          results.length + " artikel" + (state.q || state.cat !== "Semua" ? " ditemukan" : "");
        featuredEl.innerHTML = featuredHTML(first);

        const cards = rest.map(function (a, i) { return cardHTML(a, i); });
        if (window.ADS && window.ADS.mode !== "off" && cards.length > 3) {
          cards.splice(
            3,
            0,
            '<div class="ad-slot" data-ad="infeed" aria-label="Slot iklan"></div>'
          );
        }
        grid.innerHTML = cards.join("");

        if (typeof window.mountAdSlots === "function") {
          window.mountAdSlots(grid);
        }
      }
      initReveal();
    }

    chipsEl.addEventListener("click", function (e) {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      state.cat = btn.dataset.cat || "Semua";
      Array.prototype.forEach.call(chipsEl.children, function (chip) {
        chip.setAttribute("aria-pressed", String(chip === btn));
      });
      render();
    });

    searchEl.addEventListener("input", function () {
      state.q = searchEl.value.trim().toLowerCase();
      render();
    });

    document.addEventListener("keydown", function (e) {
      const tag = document.activeElement ? document.activeElement.tagName : "";
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        searchEl.focus();
      }
    });

    if (resetEl) {
      resetEl.addEventListener("click", function () {
        state.q = "";
        state.cat = "Semua";
        searchEl.value = "";
        Array.prototype.forEach.call(chipsEl.children, function (chip) {
          chip.setAttribute("aria-pressed", String(chip.dataset.cat === "Semua"));
        });
        render();
      });
    }

    const form = document.getElementById("newsletter-form");
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        const email = form.querySelector('input[type="email"]');
        if (!email || !email.value || !email.checkValidity()) {
          toast("Isi email yang valid dulu ya ✍️");
          if (email) email.focus();
          return;
        }
        toast("Yeay! Kamu terdaftar. Cek inbox ya 💌");
        form.reset();
      });
    }

    render();
  }

  /* ---------- Interaksi halaman artikel (dinamis & statis) ---------- */
  function initPostInteractions() {
    /* Salin link */
    Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (btn) {
      btn.addEventListener("click", function () {
        const url = window.location.href.split("?")[0].split("#")[0];
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(
            function () { toast("Link disalin! 🔗"); },
            function () { toast("Salin manual: " + url); }
          );
        } else {
          toast("Salin manual: " + url);
        }
      });
    });

    /* Progress baca */
    const bar = document.getElementById("progress");
    const body = document.querySelector(".article-body");
    if (bar && body) {
      const update = function () {
        const rect = body.getBoundingClientRect();
        const top = rect.top + window.scrollY;
        const total = body.offsetHeight + window.innerHeight * 0.3;
        const current = window.scrollY + window.innerHeight * 0.7 - top;
        const ratio = Math.min(Math.max(current / total, 0), 1);
        bar.style.width = (ratio * 100).toFixed(1) + "%";
      };
      window.addEventListener("scroll", update, { passive: true });
      window.addEventListener("resize", update);
      update();
    }
  }

  /* ---------- Halaman artikel ---------- */
  function initPost() {
    const mount = document.getElementById("post");
    if (!mount) return;

    if (mount.dataset.static === "true") {
      if (typeof window.mountAdSlots === "function") window.mountAdSlots(mount);
      initReveal();
      initPostInteractions();
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    const article = sorted.find(function (a) { return a.id === id; });

    if (!article) {
      mount.innerHTML =
        '<div class="notfound wrap-narrow">' +
          '<span class="notfound-emoji" aria-hidden="true">🧭</span>' +
          "<h1>Artikelnya nyasar…</h1>" +
          "<p>Mungkin link-nya salah ketik, atau artikelnya sudah dipindah. Tenang, masih banyak yang lain.</p>" +
          '<a class="btn btn-primary" href="index.html#artikel">Lihat semua artikel</a>' +
        "</div>";
      return;
    }

    document.title = article.title + " — Piksel Pop";
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", article.excerpt);

    const related = sorted
      .filter(function (a) { return a.id !== article.id; })
      .sort(function (a, b) {
        return (
          Number(b.category === article.category) -
          Number(a.category === article.category)
        );
      })
      .slice(0, 3);

    mount.innerHTML =
      '<article class="post">' +
        '<header class="post-hero wrap-narrow">' +
          '<a class="back-link" href="index.html#artikel">← Semua artikel</a>' +
          '<div class="post-cat-row">' +
            '<span class="post-cat" style="--g1:' + article.colors[0] + ";--g2:" + article.colors[1] + '">' +
              escapeHTML(article.category) +
            "</span>" +
            "<span class=\"post-read\">" + article.readTime + " menit baca</span>" +
          "</div>" +
          '<h1 class="post-title">' + escapeHTML(article.title) + "</h1>" +
          '<p class="post-lede">' + escapeHTML(article.excerpt) + "</p>" +
          '<div class="post-meta">' +
            '<span class="avatar" aria-hidden="true">' + escapeHTML(article.author.charAt(0)) + "</span>" +
            "<div class=\"post-author\"><strong>" + escapeHTML(article.author) + "</strong>" +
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
          '<div class="grid">' + related.map(cardHTML).join("") + "</div>" +
        "</div>" +
      "</section>";

    if (typeof window.mountAdSlots === "function") window.mountAdSlots(mount);
    initReveal();
    initPostInteractions();
  }

  initHome();
  initPost();
})();
