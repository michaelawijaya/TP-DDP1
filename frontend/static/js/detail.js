// ===== 1. Pengaturan =====
// Alamat backend Django (Michael). TANPA garis miring di akhir.
const API = "https://bliss54321.pythonanywhere.com/api/v1";
const SERVER = "https://bliss54321.pythonanywhere.com"; // buat foto yang alamatnya "/uploads/..."
const FOTO_CADANGAN = "../static/img/placeholder.svg";
const KUNCI_TOKEN = "token"; // nama tempat token disimpan di localStorage (dipakai juga di login.html nanti)

// ===== 2. Elemen yang mau diisi =====
const wadah = document.getElementById("isi-detail");

// ===== 3. Fungsi-fungsi bantuan =====

// --- Token login (disimpan di browser setelah login) ---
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

// Kirim permintaan ke API. Kalau ada token, ikut dikirim di header.
// Hasilnya objek jawaban mentah (Response), biar status-nya bisa dicek sendiri.
function panggilAPI(alamat, pilihan = {}, pakaiToken = true) {
  const header = {};
  const token = ambilToken();
  if (pakaiToken && token) {
    header["Authorization"] = "Token " + token; // "Token", bukan "Bearer"
  }
  return fetch(API + alamat, { ...pilihan, headers: header });
}

// Ambil pesan error dari jawaban server: { error: "...", details: {...} }
async function pesanError(jawaban) {
  try {
    const isi = await jawaban.json();
    if (isi.error) return isi.error;
  } catch (e) {
    // isinya bukan JSON
  }
  return "Server menjawab " + jawaban.status;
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

// "2026-11-15" atau "2026-11-15T09:30:00Z" -> "Minggu, 15 November 2026"
function formatTanggalPanjang(tanggal) {
  // Tanggal tanpa jam ditambah "T00:00:00" supaya dibaca jam lokal (nggak geser hari)
  const teks = tanggal.length === 10 ? tanggal + "T00:00:00" : tanggal;
  return new Date(teks).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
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

// Ubah nomor HP jadi format WhatsApp: "0812-..." / "+62 812..." -> "62812..."
function nomorWA(nomor) {
  let angka = String(nomor).replace(/\D/g, ""); // buang semua yang bukan angka
  if (angka.startsWith("0")) angka = "62" + angka.slice(1);
  return angka;
}

// ===== 4. Tampilan pesan (dipakai untuk 404, selesai, dan error) =====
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

// ===== 6. Kotak khusus pemilik laporan (muncul kalau isOwner === true) =====
function buatKotakPemilik(lap) {
  // LOST -> "Returned" (barangnya udah balik), FOUND -> "Claimed" (udah diambil pemiliknya)
  const teksSelesai = lap.type === "LOST"
    ? "Tandai sudah kembali (Returned)"
    : "Tandai sudah diklaim (Claimed)";

  return `
    <div class="kontak">
      <h2>Ini laporan kamu</h2>
      <p class="kontak-tips">
        Orang lain melihat kontakmu di kotak ini. Kalau barangnya sudah beres,
        tandai selesai supaya laporan hilang dari beranda.
      </p>
      <div class="kontak-tombol">
        <a class="tombol tombol-garis" href="editup.html?id=${encodeURIComponent(lap.id)}">Edit laporan</a>
        <button type="button" class="tombol tombol-aksen" id="tombol-selesai">${teksSelesai}</button>
        <button type="button" class="tombol tombol-bahaya" id="tombol-hapus">Hapus laporan</button>
      </div>
      <p class="kontak-tips" id="pesan-aksi" role="status"></p>
    </div>`;
}

// ===== 7. Bikin HTML halaman detail =====
function buatDetail(lap) {
  const foto = alamatFoto(lap.imageUrl);
  const label = lap.type === "LOST" ? "Hilang" : "Ditemukan";
  const kelasBadge = lap.type === "LOST" ? "badge-hilang" : "badge-ditemukan";
  const namaKategori = lap.category ? lap.category.name : "Lainnya";
  const namaLokasi = lap.location ? lap.location.name : "-";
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
          <dd>📅 ${formatTanggalPanjang(lap.incidentDate)}</dd>

          <dt>Fakultas pelapor</dt>
          <dd>🎓 ${aman(lap.faculty || "-")}</dd>

          <dt>Dilaporkan</dt>
          <dd>${formatTanggalPanjang(lap.createdAt)}</dd>
        </dl>

        <h2 class="detail-subjudul">Deskripsi</h2>
        <p class="detail-deskripsi">${aman(lap.description)}</p>

        ${lap.isOwner === true ? buatKotakPemilik(lap) : buatKontak(lap)}
      </div>
    </article>`;
}

// ===== 8. Tombol "Salin kontak" =====
function pasangTombolSalin() {
  const tombol = document.getElementById("tombol-salin");
  if (!tombol) return; // pemilik laporan nggak punya tombol ini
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

// ===== 9. Tombol-tombol pemilik (selesai & hapus) =====
function pasangTombolPemilik(lap) {
  const tombolSelesai = document.getElementById("tombol-selesai");
  const tombolHapus = document.getElementById("tombol-hapus");
  const pesanAksi = document.getElementById("pesan-aksi");
  if (!tombolSelesai) return; // bukan pemilik

  // Jalankan satu aksi ke server, urus error-nya di satu tempat
  async function jalankanAksi(tombol, alamat, metode) {
    tombolSelesai.disabled = true;
    tombolHapus.disabled = true;
    const teksAsli = tombol.textContent;
    tombol.textContent = "Memproses…";
    pesanAksi.textContent = "";

    try {
      const jawaban = await panggilAPI(alamat, { method: metode });

      // Token kedaluwarsa / nggak valid -> hapus token, suruh login lagi
      if (jawaban.status === 401) {
        hapusToken();
        // Habis login, balik lagi ke laporan ini
        window.location.href = "login.html?kembali=" + encodeURIComponent("detail.html?id=" + lap.id);
        return false;
      }
      if (!jawaban.ok) {
        pesanAksi.textContent = "Gagal: " + (await pesanError(jawaban));
        return false;
      }
      return true; // berhasil (204 dari DELETE nggak punya isi, jadi nggak di-.json())
    } catch (error) {
      console.error(error);
      pesanAksi.textContent = "Gagal terhubung ke server. Coba lagi sebentar.";
      return false;
    } finally {
      tombol.textContent = teksAsli;
      tombolSelesai.disabled = false;
      tombolHapus.disabled = false;
    }
  }

  tombolSelesai.addEventListener("click", async () => {
    const yakin = confirm("Tandai laporan ini sudah selesai? Laporan akan hilang dari beranda.");
    if (!yakin) return;
    const berhasil = await jalankanAksi(tombolSelesai, "/reports/" + lap.id + "/return", "POST");
    if (berhasil) {
      tampilkanPesan("🎉", "Laporan ditandai selesai",
        "\"" + lap.itemName.trim() + "\" sudah ditandai selesai. Terima kasih sudah memakai Lost & Found UI!");
    }
  });

  tombolHapus.addEventListener("click", async () => {
    const yakin = confirm("Yakin mau menghapus laporan ini? Laporan nggak akan tampil lagi.");
    if (!yakin) return;
    const berhasil = await jalankanAksi(tombolHapus, "/reports/" + lap.id, "DELETE");
    if (berhasil) {
      tampilkanPesan("🗑️", "Laporan dihapus",
        "Laporan \"" + lap.itemName.trim() + "\" sudah dihapus.");
    }
  });
}

// ===== 10. Fungsi utama =====
async function mulaiDetail() {
  // Ambil id dari alamat: detail.html?id=3  ->  "3"
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");

  // Kalau id kosong atau bukan angka bulat positif -> langsung 404
  if (!id || !/^[1-9]\d*$/.test(id)) {
    tampilkanPesan("🔍", "Laporan tidak ditemukan",
      "Alamat halaman ini kurang lengkap. Coba buka laporan dari beranda, ya.");
    return;
  }

  try {
    // Kirim token (kalau ada) supaya server tahu kita pemiliknya atau bukan
    let jawaban = await panggilAPI("/reports/" + id);

    // Token basi -> buang, lalu coba lagi tanpa token (halaman ini boleh dilihat tanpa login)
    if (jawaban.status === 401) {
      hapusToken();
      jawaban = await panggilAPI("/reports/" + id, {}, false);
    }

    // 404 = nggak ada, sudah RETURNED, dihapus, atau kedaluwarsa (server nggak bedain)
    if (jawaban.status === 404) {
      tampilkanPesan("🔍", "Laporan tidak ditemukan",
        "Laporan ini mungkin sudah selesai, dihapus, atau kedaluwarsa. Coba cari laporan lain, ya.");
      return;
    }

    if (!jawaban.ok) {
      throw new Error(await pesanError(jawaban));
    }

    const lap = await jawaban.json();

    document.title = lap.itemName.trim() + " · Lost & Found UI";
    wadah.innerHTML = buatDetail(lap);
    pasangTombolSalin();
    pasangTombolPemilik(lap);
  } catch (error) {
    console.error(error);
    tampilkanPesan("⚠️", "Gagal memuat laporan",
      "Pastikan server backend jalan di https://bliss54321.pythonanywhere.com, lalu coba muat ulang.");
  }
}

// ===== 11. Jalankan! =====
mulaiDetail();
