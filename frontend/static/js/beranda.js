// ===== 1. Pengaturan =====
// Alamat backend Django (Michael). TANPA garis miring di akhir.
const API = "https://bliss54321.pythonanywhere.com/api/v1";
const SERVER = "https://bliss54321.pythonanywhere.com"; // buat foto yang alamatnya "/uploads/..."
const FOTO_CADANGAN = "../static/img/placeholder.svg";
const PER_HALAMAN = 6;   // jumlah kartu per halaman
const JEDA_CARI = 300;   // tunggu 300 ms setelah berhenti ngetik, baru cari

// ===== 2. Ambil elemen HTML yang mau dipakai =====
const wadah = document.getElementById("daftar-laporan");
const info = document.getElementById("info-laporan");
const formFilter = document.getElementById("form-filter");
const inputCari = document.getElementById("filter-cari");
const tombolJenis = document.querySelectorAll(".chip");
const pilihKategori = document.getElementById("filter-kategori");
const pilihLokasi = document.getElementById("filter-lokasi");
const inputDari = document.getElementById("filter-dari");
const inputSampai = document.getElementById("filter-sampai");
const wadahHalaman = document.getElementById("pagination");

// ===== 3. "Ingatan" halaman =====
let jenisDipilih = "SEMUA"; // "SEMUA", "LOST", atau "FOUND"
let halamanSekarang = 1;
let timerCari = null;       // buat debounce kotak cari
let nomorPermintaan = 0;    // buat buang jawaban server yang udah "basi"

// ===== 4. Fungsi-fungsi bantuan =====

// Ambil JSON dari API. Kalau server jawab error, lempar pesan error-nya.
async function ambilJSON(url) {
  const jawaban = await fetch(url);
  if (!jawaban.ok) {
    // Format error dari server: { error: "...", details: {...} }
    let pesan = "Server menjawab " + jawaban.status;
    try {
      const isi = await jawaban.json();
      if (isi.error) pesan = isi.error;
    } catch (e) {
      // isinya bukan JSON, pakai pesan default aja
    }
    throw new Error(pesan);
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

// Ubah "2026-11-15" jadi "15 Nov 2026"
// (ditambah "T00:00:00" supaya dibaca sebagai jam lokal, nggak geser hari)
function formatTanggal(tanggal) {
  return new Date(tanggal + "T00:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Tentukan alamat foto sesuai aturan API:
// null -> placeholder, "/uploads/..." -> tambah alamat server, "https://..." -> pakai langsung
function alamatFoto(imageUrl) {
  if (!imageUrl) return FOTO_CADANGAN;
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) return imageUrl;
  return SERVER + imageUrl;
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

// Ada filter yang lagi dipakai nggak?
function adaFilter() {
  return (
    inputCari.value.trim() !== "" ||
    jenisDipilih !== "SEMUA" ||
    pilihKategori.value !== "" ||
    pilihLokasi.value !== "" ||
    inputDari.value !== "" ||
    inputSampai.value !== ""
  );
}

// ===== 5. Bikin HTML satu kartu laporan =====
function buatKartu(lap) {
  const foto = alamatFoto(lap.imageUrl);
  const label = lap.type === "LOST" ? "Hilang" : "Ditemukan";
  const kelasBadge = lap.type === "LOST" ? "badge-hilang" : "badge-ditemukan";
  const namaKategori = lap.category ? lap.category.name : "Lainnya";
  const namaLokasi = lap.location ? lap.location.name : "-";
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

// ===== 6. Susun alamat API sesuai filter =====
// Contoh hasil: .../reports?type=LOST&categoryId=2&page=1&limit=6
function buatAlamatLaporan() {
  const params = new URLSearchParams();

  const kataCari = inputCari.value.trim();
  if (kataCari) params.set("q", kataCari);
  if (jenisDipilih !== "SEMUA") params.set("type", jenisDipilih);
  if (pilihKategori.value) params.set("categoryId", pilihKategori.value);
  if (pilihLokasi.value) params.set("locationId", pilihLokasi.value);
  if (inputDari.value) params.set("dateFrom", inputDari.value);
  if (inputSampai.value) params.set("dateTo", inputSampai.value);
  params.set("page", halamanSekarang);
  params.set("limit", PER_HALAMAN);

  return API + "/reports?" + params.toString();
}

// ===== 7. Ambil laporan dari server, lalu tampilkan =====
async function muatLaporan() {
  // Cek tanggal dulu: server bakal nolak kalau "sampai" lebih awal dari "dari"
  if (inputDari.value && inputSampai.value && inputSampai.value < inputDari.value) {
    wadah.innerHTML = "";
    wadahHalaman.innerHTML = "";
    info.textContent = "Tanggal \"sampai\" nggak boleh lebih awal dari tanggal \"dari\".";
    return;
  }

  // Kasih nomor ke permintaan ini. Kalau user ganti filter cepat-cepat,
  // cuma jawaban dari permintaan TERAKHIR yang ditampilkan.
  nomorPermintaan++;
  const nomorIni = nomorPermintaan;

  info.textContent = "Memuat laporan…";

  try {
    const hasil = await ambilJSON(buatAlamatLaporan());
    if (nomorIni !== nomorPermintaan) return; // udah ada permintaan baru, buang yang ini

    const laporan = hasil.data;
    const { total, totalPages } = hasil.pagination;

    // Kalau halaman yang diminta kelewatan (misal datanya berkurang), mundur ke halaman terakhir
    if (totalPages > 0 && halamanSekarang > totalPages) {
      halamanSekarang = totalPages;
      return muatLaporan();
    }

    // Nggak ada yang cocok
    if (total === 0) {
      wadah.innerHTML = "";
      wadahHalaman.innerHTML = "";
      info.textContent = adaFilter()
        ? "Nggak ada laporan yang cocok dengan filter ini. Coba ubah atau reset filternya."
        : "Belum ada laporan aktif. Jadi yang pertama melapor, yuk!";
      return;
    }

    wadah.innerHTML = laporan.map(buatKartu).join("");
    info.textContent =
      total + " laporan ditemukan · Halaman " + halamanSekarang + " dari " + totalPages;
    buatPagination(totalPages);
  } catch (error) {
    if (nomorIni !== nomorPermintaan) return;
    console.error(error);
    wadah.innerHTML = "";
    wadahHalaman.innerHTML = "";
    info.textContent =
      "Gagal memuat laporan. Pastikan server backend jalan di https://bliss54321.pythonanywhere.com, lalu muat ulang halaman.";
  }
}

// Filter berubah -> balik ke halaman 1, lalu muat ulang
function filterBerubah() {
  halamanSekarang = 1;
  muatLaporan();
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
  // Ngetik di kotak cari -> tunggu 300 ms setelah berhenti ngetik, baru cari
  inputCari.addEventListener("input", () => {
    clearTimeout(timerCari);
    timerCari = setTimeout(filterBerubah, JEDA_CARI);
  });

  // Tekan Enter di kotak cari -> jangan reload halaman, langsung cari
  formFilter.addEventListener("submit", (e) => {
    e.preventDefault();
    clearTimeout(timerCari);
    filterBerubah();
  });

  // Klik tombol Semua / Hilang / Ditemukan
  tombolJenis.forEach((tombol) => {
    tombol.addEventListener("click", () => {
      tombolJenis.forEach((t) => t.classList.remove("aktif"));
      tombol.classList.add("aktif");
      jenisDipilih = tombol.dataset.jenis;
      filterBerubah();
    });
  });

  // Ganti kategori / lokasi / tanggal
  [pilihKategori, pilihLokasi, inputDari, inputSampai].forEach((el) => {
    el.addEventListener("change", filterBerubah);
  });

  // Tombol "Reset filter"
  formFilter.addEventListener("reset", () => {
    // Tunggu sebentar sampai browser selesai mengosongkan isian
    setTimeout(() => {
      clearTimeout(timerCari);
      tombolJenis.forEach((t) => t.classList.remove("aktif"));
      tombolJenis[0].classList.add("aktif");
      jenisDipilih = "SEMUA";
      filterBerubah();
    }, 0);
  });

  // Klik tombol halaman (satu pendengar untuk semua tombol)
  wadahHalaman.addEventListener("click", (e) => {
    const tombol = e.target.closest(".halaman-btn");
    if (!tombol || tombol.disabled) return;
    halamanSekarang = Number(tombol.dataset.halaman);
    muatLaporan();
    // Gulir ke atas daftar laporan
    document.getElementById("laporan").scrollIntoView({ behavior: "smooth" });
  });
}

// ===== 10. Fungsi utama =====
async function mulaiBeranda() {
  pasangEvent();

  // Isi dropdown kategori & lokasi (kalau gagal, daftar laporan tetap dicoba)
  try {
    const [kategori, lokasi] = await Promise.all([
      ambilJSON(API + "/categories"),
      ambilJSON(API + "/locations"),
    ]);
    isiDropdown(pilihKategori, kategori);
    isiDropdown(pilihLokasi, lokasi);
  } catch (error) {
    console.error("Gagal memuat kategori/lokasi:", error);
  }

  muatLaporan();
}

// ===== 11. Jalankan! =====
mulaiBeranda();
