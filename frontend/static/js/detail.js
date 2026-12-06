// ===== 1. Pengaturan =====
// Nanti kalau backend udah jadi, ganti ke API, misalnya "/api/reports/" + id
const URL_LAPORAN = "../../mock-data/reports.json";
const URL_KATEGORI = "../../mock-data/categories.json";
const URL_LOKASI = "../../mock-data/locations.json";
const FOTO_CADANGAN = "../static/img/placeholder.svg";

// ===== 2. Elemen yang mau diisi =====
const wadah = document.getElementById("isi-detail");

// ===== 3. Fungsi-fungsi bantuan (sama seperti di beranda.js) =====
async function ambilJSON(url) {
  const jawaban = await fetch(url);
  if (!jawaban.ok) {
    throw new Error("Gagal mengambil " + url);
  }
  return jawaban.json();
}

function aman(teks) {
  if (teks === null || teks === undefined) return "";
  return String(teks)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// "2026-11-15T09:30:00.000Z" -> "Minggu, 15 November 2026"
function formatTanggalPanjang(iso) {
  return new Date(iso).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// "2026-11-15T09:30:00.000Z" -> "16.30" (jam WIB/lokal)
function formatJam(iso) {
  return new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function cariNama(daftar, id) {
  const ketemu = daftar.find((item) => item.id === id);
  return ketemu ? ketemu.name : "Lainnya";
}

// Ubah nomor HP jadi format WhatsApp: "0812-..." / "+62 812..." -> "62812..."
function nomorWA(nomor) {
  let angka = String(nomor).replace(/\D/g, ""); // buang semua yang bukan angka
  if (angka.startsWith("0")) angka = "62" + angka.slice(1);
  return angka;
}

// ===== 4. Tampilan pesan (dipakai untuk 404, laporan nonaktif, dan error) =====
function tampilkanPesan(ikon, judul, teks) {
  wadah.innerHTML = `
    <div class="kotak-pesan">
      <div class="kotak-pesan-ikon">${ikon}</div>
      <h1>${aman(judul)}</h1>
      <p>${aman(teks)}</p>
      <a href="index.html" class="tombol tombol-aksen">Lihat laporan lain</a>
    </div>`;
}

// ===== 5. Bikin bagian kontak sesuai cara kontaknya =====
function buatKontak(lap) {
  const cara = lap.contactMethod;
  const nilai = lap.contactValue;
  const namaBarang = lap.itemName.trim();
  const pesan =
    "Halo, aku lihat laporan \"" + namaBarang + "\" di Lost & Found UI. ";

  // Setiap cara kontak punya label & link sendiri
  let label = cara;
  let link = "";
  let teksTombol = "";

  if (cara === "WHATSAPP") {
    label = "WhatsApp";
    link = "https://wa.me/" + nomorWA(nilai) + "?text=" + encodeURIComponent(pesan);
    teksTombol = "Chat di WhatsApp";
  } else if (cara === "PHONE") {
    label = "Telepon / SMS";
    link = "tel:" + String(nilai).replace(/[^\d+]/g, "");
    teksTombol = "Telepon";
  } else if (cara === "EMAIL") {
    label = "Email";
    link = "mailto:" + nilai + "?subject=" + encodeURIComponent("Lost & Found UI: " + namaBarang);
    teksTombol = "Kirim email";
  } else if (cara === "LINE") {
    label = "LINE";
    link = "https://line.me/ti/p/~" + encodeURIComponent(nilai);
    teksTombol = "Buka di LINE";
  } else if (cara === "DISCORD") {
    label = "Discord";
    // Discord nggak punya link langsung ke username, jadi cuma bisa disalin
  }

  const tombolLink = link
    ? `<a class="tombol tombol-aksen" href="${aman(link)}" target="_blank" rel="noopener">${teksTombol}</a>`
    : "";

  return `
    <div class="kontak">
      <h2>Hubungi pelapor</h2>
      <p class="kontak-nama">${aman(lap.reporterName)}</p>
      <p class="kontak-cara">${aman(label)}: <strong id="nilai-kontak">${aman(nilai)}</strong></p>
      <div class="kontak-tombol">
        ${tombolLink}
        <button type="button" class="tombol tombol-garis" id="tombol-salin">Salin kontak</button>
      </div>
      <p class="kontak-tips">
        💡 ${lap.type === "FOUND"
          ? "Siapkan bukti kalau barang ini punyamu (misal ciri khusus atau foto lama)."
          : "Jelaskan di mana dan kapan kamu menemukan barangnya."}
        Ketemuan di tempat ramai di kampus, ya.
      </p>
    </div>`;
}

// ===== 6. Bikin HTML halaman detail =====
function buatDetail(lap, namaKategori, namaLokasi) {
  const foto = lap.imagePath ? lap.imagePath : FOTO_CADANGAN;
  const label = lap.type === "LOST" ? "Hilang" : "Ditemukan";
  const kelasBadge = lap.type === "LOST" ? "badge-hilang" : "badge-ditemukan";
  const lokasi = lap.locationDetail
    ? namaLokasi + " · " + lap.locationDetail
    : namaLokasi;
  const teksTanggal = lap.type === "LOST" ? "Hilang pada" : "Ditemukan pada";

  return `
    <article class="detail">
      <img class="detail-foto" src="${aman(foto)}" alt="Foto ${aman(lap.itemName)}"
           onerror="this.onerror=null; this.src='${FOTO_CADANGAN}'">

      <div class="detail-isi">
        <span class="badge ${kelasBadge}">${label}</span>
        <h1 class="detail-judul">${aman(lap.itemName.trim())}</h1>

        <dl class="detail-info">
          <dt>Kategori</dt>
          <dd>${aman(namaKategori)}</dd>

          <dt>Lokasi</dt>
          <dd>📍 ${aman(lokasi)}</dd>

          <dt>${teksTanggal}</dt>
          <dd>📅 ${formatTanggalPanjang(lap.incidentDate)}, sekitar pukul ${formatJam(lap.incidentDate)}</dd>

          <dt>Dilaporkan</dt>
          <dd>${formatTanggalPanjang(lap.createdAt)}</dd>
        </dl>

        <h2 class="detail-subjudul">Deskripsi</h2>
        <p class="detail-deskripsi">${aman(lap.description)}</p>

        ${buatKontak(lap)}
      </div>
    </article>`;
}

// ===== 7. Tombol "Salin kontak" =====
function pasangTombolSalin() {
  const tombol = document.getElementById("tombol-salin");
  const nilai = document.getElementById("nilai-kontak").textContent;

  tombol.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(nilai);
      tombol.textContent = "✓ Tersalin!";
    } catch (error) {
      tombol.textContent = "Gagal menyalin";
    }
    // Balikin tulisan tombol setelah 2 detik
    setTimeout(() => {
      tombol.textContent = "Salin kontak";
    }, 2000);
  });
}

// ===== 8. Fungsi utama =====
async function mulaiDetail() {
  // Ambil id dari alamat: detail.html?id=3  ->  "3"
  const params = new URLSearchParams(window.location.search);
  const id = Number(params.get("id"));

  // Kalau id kosong atau bukan angka -> langsung 404
  if (!id) {
    tampilkanPesan("🔍", "Laporan tidak ditemukan",
      "Alamat halaman ini kurang lengkap. Coba buka laporan dari beranda, ya.");
    return;
  }

  try {
    const [laporan, kategori, lokasi] = await Promise.all([
      ambilJSON(URL_LAPORAN),
      ambilJSON(URL_KATEGORI),
      ambilJSON(URL_LOKASI),
    ]);

    const lap = laporan.find((item) => item.id === id);

    // Id nggak ada di data -> 404
    if (!lap) {
      tampilkanPesan("🔍", "Laporan tidak ditemukan",
        "Mungkin laporannya sudah dihapus, atau alamatnya salah ketik.");
      return;
    }

    // Laporan ada tapi sudah nggak aktif -> jangan tampilkan kontak
    const sudahLewat = new Date(lap.expiresAt) <= new Date();
    if (lap.status === "RETURNED") {
      tampilkanPesan("🎉", "Barang ini sudah kembali ke pemiliknya",
        "Laporan \"" + lap.itemName.trim() + "\" sudah selesai. Terima kasih sudah membantu!");
      return;
    }
    if (lap.status !== "OPEN" || sudahLewat) {
      tampilkanPesan("⏳", "Laporan ini sudah tidak aktif",
        "Laporan ini sudah kedaluwarsa atau ditutup oleh pelapornya.");
      return;
    }

    // Semua aman -> tampilkan detail
    document.title = lap.itemName.trim() + " · Lost & Found UI";
    wadah.innerHTML = buatDetail(
      lap,
      cariNama(kategori, lap.categoryId),
      cariNama(lokasi, lap.locationId)
    );
    pasangTombolSalin();
  } catch (error) {
    console.error(error);
    tampilkanPesan("⚠️", "Gagal memuat laporan",
      "Pastikan halaman dibuka lewat server lokal (http://localhost:8000), lalu coba muat ulang.");
  }
}

// ===== 9. Jalankan! =====
mulaiDetail();