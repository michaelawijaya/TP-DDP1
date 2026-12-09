// ===== 1. Pengaturan =====
const API = "https://bliss54321.pythonanywhere.com/api/v1";
const KUNCI_TOKEN = "token"; // sama dengan login.js, detail.js, navbar.js

// Aturan tiap cara kontak (disamakan dengan validators.py punya Michael)
const ATURAN_KONTAK = {
  WHATSAPP: {
    label: "Nomor WhatsApp",
    contoh: "Contoh: 081234567890",
    petunjuk: "8–15 angka, boleh diawali +.",
    cek: (n) => /^\+?\d{8,15}$/.test(n.replace(/[\s-]+/g, "")),
  },
  PHONE: {
    label: "Nomor telepon",
    contoh: "Contoh: 081234567890",
    petunjuk: "8–15 angka, boleh diawali +.",
    cek: (n) => /^\+?\d{8,15}$/.test(n.replace(/[\s-]+/g, "")),
  },
  LINE: {
    label: "ID LINE",
    contoh: "Contoh: budi.santoso",
    petunjuk: "4–20 karakter: huruf, angka, titik, - atau _.",
    cek: (n) => /^[A-Za-z0-9._-]{4,20}$/.test(n),
  },
  EMAIL: {
    label: "Alamat email",
    contoh: "Contoh: budi@ui.ac.id",
    petunjuk: "",
    cek: (n) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n),
  },
  DISCORD: {
    label: "Username Discord",
    contoh: "Contoh: budi_santoso",
    petunjuk: "1–32 karakter: huruf, angka, titik, atau _.",
    cek: (n) => /^[A-Za-z0-9._]{1,32}$/.test(n),
  },
};

// ===== 2. Elemen =====
const form = document.getElementById("form-daftar");
const inputUsername = document.getElementById("input-username");
const inputPassword = document.getElementById("input-password");
const inputPassword2 = document.getElementById("input-password2");
const inputNama = document.getElementById("input-nama");
const inputFakultas = document.getElementById("input-fakultas");
const inputCara = document.getElementById("input-cara");
const inputKontak = document.getElementById("input-kontak");
const labelKontak = document.getElementById("label-kontak");
const petunjukKontak = document.getElementById("petunjuk-kontak");
const pesanForm = document.getElementById("pesan-form");
const tombolDaftar = document.getElementById("tombol-daftar");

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

// Tulis pesan error di bawah satu kotak isian
function tulisGalat(nama, pesan) {
  document.getElementById("galat-" + nama).textContent = pesan;
}

function hapusSemuaGalat() {
  document.querySelectorAll(".pesan-kolom").forEach((el) => (el.textContent = ""));
  pesanForm.textContent = "";
}

// Ganti label, contoh, dan petunjuk kotak kontak sesuai pilihan
function perbaruiKotakKontak() {
  const aturan = ATURAN_KONTAK[inputCara.value];
  labelKontak.textContent = aturan.label;
  inputKontak.placeholder = aturan.contoh;
  inputKontak.type = inputCara.value === "EMAIL" ? "email" : "text";
  petunjukKontak.textContent = aturan.petunjuk;
  tulisGalat("kontak", "");
}

// ===== 4. Kalau sudah login, nggak perlu daftar =====
if (sudahLogin()) {
  window.location.href = "index.html";
}

perbaruiKotakKontak(); // isi awal (WhatsApp)
inputCara.addEventListener("change", perbaruiKotakKontak);

// ===== 5. Cek isian di frontend dulu =====
// Hasilnya true kalau semua beres
function cekIsian() {
  let beres = true;
  const username = inputUsername.value.trim();
  const kontak = inputKontak.value.trim();

  if (!/^[A-Za-z0-9_.]{3,30}$/.test(username)) {
    tulisGalat("username", "Username 3–30 karakter, cuma huruf, angka, titik, atau _.");
    beres = false;
  }
  if (inputPassword.value.length < 8) {
    tulisGalat("password", "Password minimal 8 karakter.");
    beres = false;
  }
  if (inputPassword2.value !== inputPassword.value) {
    tulisGalat("password2", "Password yang diulang nggak sama.");
    beres = false;
  }
  if (!inputNama.value.trim()) {
    tulisGalat("nama", "Nama lengkap wajib diisi.");
    beres = false;
  }
  if (!inputFakultas.value) {
    tulisGalat("fakultas", "Pilih fakultasmu dulu.");
    beres = false;
  }
  if (!kontak) {
    tulisGalat("kontak", "Kontak wajib diisi.");
    beres = false;
  } else if (!ATURAN_KONTAK[inputCara.value].cek(kontak)) {
    tulisGalat("kontak", "Format belum benar. " + ATURAN_KONTAK[inputCara.value].petunjuk);
    beres = false;
  }
  return beres;
}

// ===== 6. Terjemahkan error dari server =====
// Server menjawab: { error: "Validation failed", details: { username: "...", ... } }
function tampilkanGalatServer(details) {
  // Nama kolom di server -> nama kotak di halaman ini
  const peta = {
    username: "username",
    password: "password",
    fullName: "nama",
    faculty: "fakultas",
    contactValue: "kontak",
    contactMethod: "kontak",
  };
  let adaYangTertulis = false;

  for (const [kolom, pesan] of Object.entries(details || {})) {
    const nama = peta[kolom];
    if (!nama) continue;
    adaYangTertulis = true;
    if (kolom === "username" && /already exists/i.test(pesan)) {
      tulisGalat("username", "Username ini sudah dipakai. Coba yang lain.");
    } else {
      tulisGalat(nama, pesan); // pesan asli dari server (bahasa Inggris)
    }
  }
  if (!adaYangTertulis) {
    pesanForm.textContent = "Ada isian yang belum benar. Cek lagi, ya.";
  }
}

// ===== 7. Saat form dikirim =====
form.addEventListener("submit", async (event) => {
  event.preventDefault(); // jangan reload halaman
  hapusSemuaGalat();
  if (!cekIsian()) return;

  // Nomor HP dirapikan: buang spasi & tanda -
  let kontak = inputKontak.value.trim();
  if (inputCara.value === "WHATSAPP" || inputCara.value === "PHONE") {
    kontak = kontak.replace(/[\s-]+/g, "");
  }

  const data = {
    username: inputUsername.value.trim(),
    password: inputPassword.value,
    fullName: inputNama.value.trim(),
    faculty: inputFakultas.value,
    contactMethod: inputCara.value,
    contactValue: kontak,
  };

  tombolDaftar.disabled = true;
  tombolDaftar.textContent = "Memproses…";

  try {
    const jawaban = await fetch(API + "/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (jawaban.status === 400) {
      const isi = await jawaban.json();
      tampilkanGalatServer(isi.details);
      return;
    }
    if (!jawaban.ok) {
      pesanForm.textContent = "Gagal mendaftar (server menjawab " + jawaban.status + ").";
      return;
    }

    const isi = await jawaban.json(); // { token, user }
    if (!simpanToken(isi.token)) {
      pesanForm.textContent = "Akun sudah dibuat, tapi browser menolak menyimpan login. Coba masuk lewat halaman Masuk.";
      return;
    }
    window.location.href = "index.html"; // langsung login, balik ke beranda
  } catch (error) {
    console.error(error);
    pesanForm.textContent = "Gagal terhubung ke server. Pastikan backend jalan di https://bliss54321.pythonanywhere.com.";
  } finally {
    tombolDaftar.disabled = false;
    tombolDaftar.textContent = "Daftar";
  }
});
