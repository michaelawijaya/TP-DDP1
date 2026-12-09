// ===== navbar.js =====
// Dipasang di SEMUA halaman. Tugasnya cuma satu:
// kalau sudah login (ada token), tombol "Masuk" di navbar berubah jadi "Keluar".
//
// Semua kode dibungkus (function () { ... })(); supaya nama-nama di sini
// (misalnya API) nggak bentrok sama nama yang sama di beranda.js / detail.js.
(function () {
  const API = "https://bliss54321.pythonanywhere.com/api/v1";
  const KUNCI_TOKEN = "token"; // sama dengan detail.js & login.js

  function ambilToken() {
    try {
      return localStorage.getItem(KUNCI_TOKEN);
    } catch (e) {
      return null;
    }
  }

  function hapusToken() {
    try {
      localStorage.removeItem(KUNCI_TOKEN);
    } catch (e) {
      // abaikan
    }
  }

  const tombolMasuk = document.querySelector(".navbar-menu .btn-masuk");
  const token = ambilToken();
  if (!tombolMasuk || !token) return; // belum login -> biarkan "Masuk"

  // Sudah login -> ubah jadi "Keluar"
  tombolMasuk.textContent = "Keluar";
  tombolMasuk.href = "#";

  tombolMasuk.addEventListener("click", async (event) => {
    event.preventDefault(); // jangan pindah ke "#"
    tombolMasuk.textContent = "Keluar…";

    try {
      // Kasih tahu server supaya token-nya dimatikan. Jawabannya 204 (kosong), jadi nggak di-.json()
      await fetch(API + "/auth/logout", {
        method: "POST",
        headers: { "Authorization": "Token " + token },
      });
    } catch (error) {
      // Server mati? Nggak apa-apa, token di browser tetap kita hapus.
      console.error(error);
    }

    hapusToken();
    window.location.href = "index.html";
  });
})();
