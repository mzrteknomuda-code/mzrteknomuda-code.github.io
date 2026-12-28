"use strict";

const readline = require("readline");

function ask(question) {
  return new Promise(function (resolve) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question + " [y/N] ", function (answer) {
      rl.close();
      resolve(/^y(es)?$/i.test(String(answer).trim()));
    });
  });
}

/* Aksi yang mengubah situs (deploy, desain, iklan) wajib konfirmasi.
   Di lingkungan non-interaktif, harus memakai --yes secara sadar. */
async function requireConfirmation(opts, action) {
  if (opts && opts.yes) return;
  if (!process.stdin.isTTY) {
    throw new Error(
      "Aksi \"" + action + "\" butuh konfirmasi.\n" +
      "Tinjau dulu, lalu jalankan ulang dengan --yes kalau sudah yakin."
    );
  }
  const ok = await ask("Lanjutkan " + action + "?");
  if (!ok) {
    console.log("Dibatalkan.");
    process.exit(0);
  }
}

module.exports = { requireConfirmation, ask };
