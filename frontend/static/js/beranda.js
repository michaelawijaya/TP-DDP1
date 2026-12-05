// ===== 1. Pengaturan =====
// Nanti kalau backend udah jadi, cukup ganti alamat-alamat ini ke API.
const URL_LAPORAN = "../../mock-data/reports.json";
const URL_KATEGORI = "../../mock-data/categories.json";
const URL_LOKASI = "../../mock-data/locations.json";
const FOTO_CADANGAN = "../static/img/placeholder.svg";
const PER_HALAMAN = 6; // jumlah kartu per halaman

// ===== 2. Ambil elemen HTML yang mau dipakai =====
const wadah = document.getElementById("daftar-laporan");
const info = document.getElementById("info-laporan");
const formFilter = document.getElementById("form-filter");
const tombolJenis = document.querySelectorAll(".chip");
const pilihKategori = document.getElementById("filter-kategori");
const pilihLokasi = document.getElementById("filter-lokasi");
const inputDari = document.getElementById("filter-dari");
const inputSampai = document.getElementById("filter-sampai");
const wadahHalaman = document.getElementById("pagination");

// ===== 3. "Ingatan" halaman =====
// Data disimpan di sini setelah diambil, biar nggak fetch ulang tiap ganti filter.
let semuaAktif = [];   // laporan OPEN & belum expired, sudah urut terbaru
let daftarKategori = [];
let daftarLokasi = [];
let jenisDipilih = "SEMUA"; // "SEMUA", "LOST", atau "FOUND"
let halamanSekarang = 1;

// ===== 4. Fungsi-fungsi bantuan =====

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

// Ubah tanggal ISO jadi "2026-11-15" (pakai jam lokal/WIB),
// supaya bisa dibandingkan dengan isi <input type="date">
function tanggalLokal(iso) {
  const d = new Date(iso);
  const bulan = String(d.getMonth() + 1).padStart(2, "0");
  const hari = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + bulan + "-" + hari;
}

// Cari nama dari id (misal categoryId 1 -> "Electronics")
function cariNama(daftar, id) {
  const ketemu = daftar.find((item) => item.id === id);
  return ketemu ? ketemu.name : "Lainnya";
}

// Isi <select> dengan pilihan dari data (kategori / lokasi)
function isiDropdown(select, daftar) {
  daftar.forEach((item) => {
    const opsi = document.createElement("option");
    opsi.value = item.id;
    opsi.textContent = item.name;
    select.appendChild(opsi);
  });
}

// ===== 5. Bikin HTML satu kartu laporan =====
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

// ===== 6. Saring laporan sesuai pilihan filter =====
function saringLaporan() {
  const kategori = pilihKategori.value; // "" artinya semua
  const lokasi = pilihLokasi.value;
  const dari = inputDari.value;         // "" atau "2026-11-15"
  const sampai = inputSampai.value;

  return semuaAktif.filter((lap) => {
    if (jenisDipilih !== "SEMUA" && lap.type !== jenisDipilih) return false;
    if (kategori && lap.categoryId !== Number(kategori)) return false;
    if (lokasi && lap.locationId !== Number(lokasi)) return false;

    const tgl = tanggalLokal(lap.incidentDate);
    if (dari && tgl < dari) return false;     // sebelum "dari" -> buang
    if (sampai && tgl > sampai) return false; // sesudah "sampai" -> buang

    return true; // lolos semua syarat
  });
}

// ===== 7. Tampilkan kartu + pagination =====
function tampilkan() {
  const hasil = saringLaporan();
  const jumlahHalaman = Math.max(1, Math.ceil(hasil.length / PER_HALAMAN));

  // Jaga-jaga halaman nggak lewat batas
  if (halamanSekarang > jumlahHalaman) halamanSekarang = jumlahHalaman;

  // Kalau nggak ada yang cocok
  if (hasil.length === 0) {
    wadah.innerHTML = "";
    wadahHalaman.innerHTML = "";
    info.textContent = semuaAktif.length === 0
      ? "Belum ada laporan aktif. Jadi yang pertama melapor, yuk!"
      : "Nggak ada laporan yang cocok dengan filter ini. Coba ubah atau reset filternya.";
    return;
  }

  // Potong data: halaman 1 -> index 0-5, halaman 2 -> 6-11, dst.
  const mulai = (halamanSekarang - 1) * PER_HALAMAN;
  const potongan = hasil.slice(mulai, mulai + PER_HALAMAN);

  wadah.innerHTML = potongan
    .map((lap) =>
      buatKartu(lap, cariNama(daftarKategori, lap.categoryId), cariNama(daftarLokasi, lap.locationId))
    )
    .join("");

  info.textContent =
    hasil.length + " laporan ditemukan · Halaman " + halamanSekarang + " dari " + jumlahHalaman;

  buatPagination(jumlahHalaman);
}

// ===== 8. Bikin tombol-tombol halaman =====
function buatPagination(jumlahHalaman) {
  // Cuma 1 halaman? Nggak usah ada tombol.
  if (jumlahHalaman <= 1) {
    wadahHalaman.innerHTML = "";
    return;
  }

  let html = `<button class="halaman-btn" data-halaman="${halamanSekarang - 1}"
                ${halamanSekarang === 1 ? "disabled" : ""}>‹ Sebelumnya</button>`;

  for (let i = 1; i <= jumlahHalaman; i++) {
    const aktif = i === halamanSekarang ? "aktif" : "";
    html += `<button class="halaman-btn ${aktif}" data-halaman="${i}">${i}</button>`;
  }

  html += `<button class="halaman-btn" data-halaman="${halamanSekarang + 1}"
             ${halamanSekarang === jumlahHalaman ? "disabled" : ""}>Berikutnya ›</button>`;

  wadahHalaman.innerHTML = html;
}

// ===== 9. Pasang "pendengar" klik & perubahan =====
function pasangEvent() {
  // Klik tombol Semua / Hilang / Ditemukan
  tombolJenis.forEach((tombol) => {
    tombol.addEventListener("click", () => {
      tombolJenis.forEach((t) => t.classList.remove("aktif"));
      tombol.classList.add("aktif");
      jenisDipilih = tombol.dataset.jenis;
      halamanSekarang = 1; // filter berubah -> balik ke halaman 1
      tampilkan();
    });
  });

  // Ganti kategori / lokasi / tanggal
  [pilihKategori, pilihLokasi, inputDari, inputSampai].forEach((el) => {
    el.addEventListener("change", () => {
      halamanSekarang = 1;
      tampilkan();
    });
  });

  // Tombol "Reset filter"
  formFilter.addEventListener("reset", () => {
    // Tunggu sebentar sampai browser selesai mengosongkan isian
    setTimeout(() => {
      tombolJenis.forEach((t) => t.classList.remove("aktif"));
      tombolJenis[0].classList.add("aktif");
      jenisDipilih = "SEMUA";
      halamanSekarang = 1;
      tampilkan();
    }, 0);
  });

  // Klik tombol halaman (satu pendengar untuk semua tombol)
  wadahHalaman.addEventListener("click", (e) => {
    const tombol = e.target.closest(".halaman-btn");
    if (!tombol || tombol.disabled) return;
    halamanSekarang = Number(tombol.dataset.halaman);
    tampilkan();
    // Gulir ke atas daftar laporan
    document.getElementById("laporan").scrollIntoView({ behavior: "smooth" });
  });
}

// ===== 10. Fungsi utama: ambil data sekali, lalu tampilkan =====
async function mulaiBeranda() {
  try {
    // Ambil 3 file sekaligus
    const [laporan, kategori, lokasi] = await Promise.all([
      ambilJSON(URL_LAPORAN),
      ambilJSON(URL_KATEGORI),
      ambilJSON(URL_LOKASI),
    ]);

    daftarKategori = kategori;
    daftarLokasi = lokasi;
    isiDropdown(pilihKategori, kategori);
    isiDropdown(pilihLokasi, lokasi);

    // Cuma yang OPEN dan belum lewat expiresAt, urut terbaru dulu
    const sekarang = new Date();
    semuaAktif = laporan
      .filter((lap) => lap.status === "OPEN" && new Date(lap.expiresAt) > sekarang)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    pasangEvent();
    tampilkan();
  } catch (error) {
    console.error(error);
    info.textContent =
      "Gagal memuat data. Pastikan halaman dibuka lewat server lokal (http://localhost:8000).";
  }
}

// ===== 11. Jalankan! =====
mulaiBeranda();