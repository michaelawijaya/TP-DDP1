// ===== 1. Pengaturan =====
const API = "https://bliss54321.pythonanywhere.com/api/v1";
const KUNCI_TOKEN = "token"; // sama dengan detail.js & navbar.js

// ===== 2. Elemen =====
const form = document.getElementById("form-masuk");
const inputUsername = document.getElementById("input-username");
const inputPassword = document.getElementById("input-password");
const pesanForm = document.getElementById("pesan-form");
const tombolMasuk = document.getElementById("tombol-masuk");

// ===== 3. Fungsi bantuan =====
function simpanToken(token) {
  try {
    localStorage.setItem(KUNCI_TOKEN, token);
    return true;
  } catch (e) {
    return false;
  }
}

function sudahLogin() {
  try {
    return Boolean(localStorage.getItem(KUNCI_TOKEN));
  } catch (e) {
    return false;
  }
}

// Mau balik ke halaman mana setelah login?
// login.html?kembali=detail.html%3Fid%3D3  ->  "detail.html?id=3"
// Cuma terima nama file .html di folder yang sama (biar nggak bisa dibelokkan ke situs lain).
function halamanTujuan() {
  const kembali = new URLSearchParams(window.location.search).get("kembali");
  if (kembali && /^[a-z-]+\.html(\?[\w=&-]*)?$/.test(kembali)) {
    return kembali;
  }
  return "index.html";
}

// ===== 4. Kalau sudah login, nggak perlu di sini =====
if (sudahLogin()) {
  window.location.href = halamanTujuan();
}

// ===== 5. Saat form dikirim =====
form.addEventListener("submit", async (event) => {
  event.preventDefault(); // jangan reload halaman
  pesanForm.textContent = "";

  const username = inputUsername.value.trim();
  const password = inputPassword.value;

  // Cek dulu di frontend: dua-duanya wajib diisi
  if (!username || !password) {
    pesanForm.textContent = "Username dan password wajib diisi.";
    return;
  }

  tombolMasuk.disabled = true;
  tombolMasuk.textContent = "Memproses…";

  try {
    const jawaban = await fetch(API + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    // Username / password salah -> server biasanya jawab 400 atau 401
    if (jawaban.status === 400 || jawaban.status === 401) {
      pesanForm.textContent = "Username atau password salah.";
      return;
    }
    if (!jawaban.ok) {
      pesanForm.textContent = "Gagal masuk (server menjawab " + jawaban.status + ").";
      return;
    }

    const isi = await jawaban.json(); // { token, user }
    if (!simpanToken(isi.token)) {
      pesanForm.textContent = "Browser menolak menyimpan data login. Cek pengaturan privasi browser.";
      return;
    }

    window.location.href = halamanTujuan();
  } catch (error) {
    console.error(error);
    pesanForm.textContent = "Gagal terhubung ke server. Pastikan backend jalan di https://bliss54321.pythonanywhere.com.";
  } finally {
    tombolMasuk.disabled = false;
    tombolMasuk.textContent = "Masuk";
  }
});
