/* =========================================================
   IKLAN — Piksel Pop
   ---------------------------------------------------------
   Saat ini masih PLACEHOLDER. Begitu akun AdSense siap:

   1. Ubah  mode: "placeholder"  menjadi  mode: "live"
   2. Isi   client: "ca-pub-XXXXXXXXXXXXXXXX"
   3. Isi   slots.infeed: "1234567890"

   Slot ID didapat dari dashboard AdSense:
   Iklan > Berdasarkan unit > buat unit "In-feed" > salin data-ad-slot.

   Mau mematikan iklan sepenuhnya? Set mode: "off".
   ========================================================= */

window.ADS = {
  // Kontak pemilik akun AdSense. Disimpan di sini saja,
  // jangan ditampilkan di halaman publik (rawan spam).
  contact: "mzrteknomuda@gmail.com",

  mode: "live", // "placeholder" | "live" | "off"
  client: "ca-pub-5758876849908095",          // contoh: "ca-pub-1234567890123456"
  format: "fluid",    // "auto" atau "fluid" sesuai kode unit iklan
  layoutKey: "-6t+ed+2i-1n-4w", // data-ad-layout-key dari dashboard
  slots: {
    infeed: "7493844491"         // contoh: "1234567890"
  }
};

(function () {
  "use strict";

  var scriptRequested = false;

  function loadAdSense(client) {
    if (scriptRequested) return;
    scriptRequested = true;
    /* Halaman sudah memuat adsbygoogle.js di <head>; jangan gandakan. */
    if (
      typeof document.querySelector === "function" &&
      document.querySelector('script[src*="adsbygoogle.js"]')
    ) {
      return;
    }
    var s = document.createElement("script");
    s.async = true;
    s.src =
      "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" +
      encodeURIComponent(client);
    s.crossOrigin = "anonymous";
    document.head.appendChild(s);
  }

  function placeholderHTML() {
    return (
      '<div class="ad-placeholder">' +
        '<span class="ad-badge">Slot Iklan</span>' +
        '<p class="ad-title">Area in-feed · 728×90 atau responsif</p>' +
        '<p class="ad-hint">Isi <code>client</code> dan <code>slots.infeed</code> di ' +
          "<code>js/ads.js</code>, lalu ubah <code>mode</code> ke <code>\"live\"</code>.</p>" +
      "</div>"
    );
  }

  function escapeAttr(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function liveHTML(client, slotId) {
    var cfg = window.ADS || {};
    var format = cfg.format || "auto";
    var layout = cfg.layoutKey
      ? ' data-ad-layout-key="' + escapeAttr(cfg.layoutKey) + '"'
      : "";
    var responsive = format === "fluid" ? "" : ' data-full-width-responsive="true"';
    return (
      '<div class="ad-unit">' +
        '<span class="ad-label">Iklan</span>' +
        '<ins class="adsbygoogle" style="display:block" ' +
          'data-ad-client="' + escapeAttr(client) + '" ' +
          'data-ad-slot="' + escapeAttr(slotId) + '" ' +
          'data-ad-format="' + escapeAttr(format) + '"' + layout + responsive + "></ins>" +
      "</div>"
    );
  }

  /* Pasang semua slot [data-ad] di dalam scope. Aman dipanggil berulang. */
  window.mountAdSlots = function (scope) {
    var cfg = window.ADS;
    if (!cfg) return;

    var nodes = (scope || document).querySelectorAll("[data-ad]");
    Array.prototype.forEach.call(nodes, function (el) {
      var key = el.getAttribute("data-ad");

      if (cfg.mode === "off") {
        el.remove();
        return;
      }

      if (el.getAttribute("data-mounted") === key) return;
      el.setAttribute("data-mounted", key);

      var slotId = cfg.slots && cfg.slots[key];
      var live = cfg.mode === "live" && cfg.client && slotId;

      if (live) {
        loadAdSense(cfg.client);
        el.classList.add("is-live");
        el.innerHTML = liveHTML(cfg.client, slotId);
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } else {
        el.innerHTML = placeholderHTML();
      }
    });
  };
})();
