// ===== 1. Pengaturan: alamat file data =====
// Nanti kalau backend udah jadi, cukup ganti alamat-alamat ini ke API.
const URL_LAPORAN = "../../mock-data/reports.json";
const URL_KATEGORI = "../../mock-data/categories.json";
const URL_LOKASI = "../../mock-data/locations.json";
const FOTO_CADANGAN = "../static/img/placeholder.svg";

// ===== 2. Ambil elemen HTML yang mau diisi =====
const wadah = document.getElementById("daftar-laporan");
const info = document.getElementById("info-laporan");

// ===== 3. Fungsi-fungsi bantuan =====

// Ambil file JSON dari alamat tertentu
async function ambilJSON(url) {
  const jawaban = await fetch(url);
  if (!jawaban.ok) {
    throw new Error("Gagal mengambil " + url);
  }
  return jawaban.json();
}

// Bikin teks "aman" sebelum dimasukin ke HTML
// (biar kalau ada orang iseng nulis kode di nama barang, nggak ikut jalan)
function aman(teks) {
  if (teks === null || teks === undefined) return "";
  return String(teks)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Ubah "2026-11-15T09:30:00.000Z" jadi "15 Nov 2026"
function formatTanggal(iso) {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Cari nama dari id (misal categoryId 1 -> "Electronics")
function cariNama(daftar, id) {
  const ketemu = daftar.find((item) => item.id === id);
  return ketemu ? ketemu.name : "Lainnya";
}

// ===== 4. Bikin HTML satu kartu laporan =====
function buatKartu(lap, namaKategori, namaLokasi) {
  const foto = lap.imagePath ? lap.imagePath : FOTO_CADANGAN;
  const label = lap.type === "LOST" ? "Hilang" : "Ditemukan";
  const kelasBadge = lap.type === "LOST" ? "badge-hilang" : "badge-ditemukan";
  const lokasi = lap.locationDetail
    ? namaLokasi + " · " + lap.locationDetail
    : namaLokasi;

  return `
    <a class="kartu" href="detail.html?id=${aman(lap.id)}">
      <img class="kartu-foto" src="${aman(foto)}" alt="Foto ${aman(lap.itemName)}"
           onerror="this.onerror=null; this.src='${FOTO_CADANGAN}'">
      <div class="kartu-isi">
        <span class="badge ${kelasBadge}">${label}</span>
        <h3 class="kartu-judul">${aman(lap.itemName.trim())}</h3>
        <p class="kartu-meta">${aman(namaKategori)}</p>
        <p class="kartu-meta">📍 ${aman(lokasi)}</p>
        <p class="kartu-meta">📅 ${formatTanggal(lap.incidentDate)}</p>
      </div>
    </a>`;
}

// ===== 5. Fungsi utama: ambil data, saring, tampilkan =====
async function tampilkanBeranda() {
  try {
    // Ambil 3 file sekaligus
    const [laporan, kategori, lokasi] = await Promise.all([
      ambilJSON(URL_LAPORAN),
      ambilJSON(URL_KATEGORI),
      ambilJSON(URL_LOKASI),
    ]);

    // Saring: cuma yang OPEN dan belum lewat expiresAt, lalu urutkan terbaru dulu
    const sekarang = new Date();
    const aktif = laporan
      .filter((lap) => lap.status === "OPEN" && new Date(lap.expiresAt) > sekarang)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // Kalau kosong
    if (aktif.length === 0) {
      info.textContent = "Belum ada laporan aktif. Jadi yang pertama melapor, yuk!";
      return;
    }

    // Ubah tiap laporan jadi kartu, lalu gabungkan semuanya
    wadah.innerHTML = aktif
      .map((lap) =>
        buatKartu(lap, cariNama(kategori, lap.categoryId), cariNama(lokasi, lap.locationId))
      )
      .join("");

    info.textContent = "Menampilkan " + aktif.length + " laporan";
  } catch (error) {
    console.error(error);
    info.textContent =
      "Gagal memuat data. Pastikan halaman dibuka lewat server lokal (http://localhost:8000).";
  }
}

// ===== 6. Jalankan! =====
tampilkanBeranda();