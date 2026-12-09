// ===== 1. Pengaturan =====
const API = "https://bliss54321.pythonanywhere.com/api/v1";
const SERVER = "https://bliss54321.pythonanywhere.com"; // buat foto yang alamatnya "/uploads/..."
const FOTO_CADANGAN = "../static/img/placeholder.svg";
const KUNCI_TOKEN = "token"; // sama dengan login.js, detail.js, navbar.js

// ===== 2. Elemen =====
const wadah = document.getElementById("daftar-laporan");
const info = document.getElementById("info-laporan");

// ===== 3. Fungsi bantuan =====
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

// Pindah ke login, lalu balik lagi ke sini setelah berhasil login
function keLogin() {
  window.location.href = "login.html?kembali=laporan-saya.html";
}

// Bikin teks "aman" sebelum dimasukin ke HTML
function aman(teks) {
  if (teks === null || teks === undefined) return "";
  return String(teks)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Ubah "2026-11-15" jadi "15 Nov 2026"
function formatTanggal(tanggal) {
  const teks = tanggal.length === 10 ? tanggal + "T00:00:00" : tanggal;
  return new Date(teks).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// null -> placeholder, "/uploads/..." -> tambah alamat server, "https://..." -> pakai langsung
function alamatFoto(imageUrl) {
  if (!imageUrl) return FOTO_CADANGAN;
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) return imageUrl;
  return SERVER + imageUrl;
}

// Tentukan status yang ditampilkan.
// OPEN tapi expiresAt sudah lewat -> "Expired" (server belum mengubah status-nya)
function statusLaporan(lap) {
  if (lap.status === "OPEN") {
    const sudahLewat = lap.expiresAt && new Date(lap.expiresAt) < new Date();
    if (sudahLewat) return { teks: "Expired", kelas: "status-expired", aktif: false };
    return { teks: "Aktif", kelas: "status-aktif", aktif: true };
  }
  if (lap.status === "EXPIRED") return { teks: "Expired", kelas: "status-expired", aktif: false };
  if (lap.status === "RETURNED") return { teks: "Selesai", kelas: "status-selesai", aktif: false };
  if (lap.status === "REMOVED") return { teks: "Dihapus", kelas: "status-dihapus", aktif: false };
  return { teks: lap.status, kelas: "status-expired", aktif: false }; // status lain (jaga-jaga)
}

// ===== 4. Bikin HTML satu kartu =====
function buatKartu(lap) {
  const foto = alamatFoto(lap.imageUrl);
  const label = lap.type === "LOST" ? "Hilang" : "Ditemukan";
  const kelasBadge = lap.type === "LOST" ? "badge-hilang" : "badge-ditemukan";
  const status = statusLaporan(lap);
  const namaLokasi = lap.location ? lap.location.name : "-";

  // Cuma laporan aktif yang bisa dibuka (yang lain bakal 404 di detail.html)
  const tag = status.aktif ? "a" : "div";
  const link = status.aktif ? `href="detail.html?id=${aman(lap.id)}"` : "";
  const kelasTambahan = status.aktif ? "" : " kartu-nonaktif";

  return `
    <${tag} class="kartu${kelasTambahan}" ${link}>
      <img class="kartu-foto" src="${aman(foto)}" alt="Foto ${aman(lap.itemName)}"
           onerror="this.onerror=null; this.src='${FOTO_CADANGAN}'">
      <div class="kartu-isi">
        <div class="kartu-badge">
          <span class="badge ${kelasBadge}">${label}</span>
          <span class="badge ${status.kelas}">${aman(status.teks)}</span>
        </div>
        <h3 class="kartu-judul">${aman(lap.itemName.trim())}</h3>
        <p class="kartu-meta">📍 ${aman(namaLokasi)}</p>
        <p class="kartu-meta">📅 ${formatTanggal(lap.incidentDate)}</p>
      </div>
    </${tag}>`;
}

// ===== 5. Fungsi utama =====
async function mulai() {
  const token = ambilToken();

  // Belum login -> ke halaman login dulu
  if (!token) {
    keLogin();
    return;
  }

  try {
    const jawaban = await fetch(API + "/my-reports", {
      headers: { "Authorization": "Token " + token },
    });

    // Token basi -> hapus, suruh login lagi
    if (jawaban.status === 401) {
      hapusToken();
      keLogin();
      return;
    }
    if (!jawaban.ok) {
      throw new Error("Server menjawab " + jawaban.status);
    }

    const daftar = await jawaban.json(); // langsung array, bukan { data: [...] }

    if (daftar.length === 0) {
      info.textContent = "";
      wadah.innerHTML = `
        <div class="kotak-pesan" style="grid-column: 1 / -1;">
          <div class="kotak-pesan-ikon">📭</div>
          <h1>Belum ada laporan</h1>
          <p>Kamu belum pernah melaporkan barang hilang atau temuan.</p>
          <a href="upload.html" class="tombol tombol-aksen">Laporkan barang</a>
        </div>`;
      return;
    }

    const jumlahAktif = daftar.filter((lap) => statusLaporan(lap).aktif).length;
    info.textContent = jumlahAktif > 0
      ? "Kamu punya " + daftar.length + " laporan (" + jumlahAktif + " masih aktif). " +
        "Klik laporan aktif untuk menandai selesai atau menghapusnya."
      : "Kamu punya " + daftar.length + " laporan, semuanya sudah tidak aktif.";
    wadah.innerHTML = daftar.map(buatKartu).join("");
  } catch (error) {
    console.error(error);
    info.textContent = "Gagal memuat laporan. Pastikan backend jalan di https://bliss54321.pythonanywhere.com, lalu muat ulang.";
  }
}

// ===== 6. Jalankan! =====
mulai();
