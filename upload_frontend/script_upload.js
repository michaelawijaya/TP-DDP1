(function () {
  "use strict";

  // ------------------------------------------------------------
  // PENGATURAN — semua yang mungkin perlu kamu ubah ada di sini
  // ------------------------------------------------------------

  // [Fitur: Kirim form ke POST /reports]
  // Alamat dasar API. Kosongkan ("") kalau halaman & backend satu domain.
  // Kalau beda domain, isi misalnya "http://localhost:3000".
  const API_BASE = "";
  const REPORTS_URL = API_BASE + "/reports";
  const reportUrl = (id) => REPORTS_URL + "/" + encodeURIComponent(id);

  // [Fitur: Dropdown dari JSON] file sumber isi dropdown Kategori & Lokasi.
  const OPTIONS_URL = "options.json";

  // Nama halaman tujuan.
  const SUCCESS_PAGE = "success.html"; // setelah laporan terkirim
  const EDIT_PAGE = "edit.html"; // tautan "Edit laporan ini"
  const HOME_PAGE = "index.html"; // setelah laporan dihapus

  // [Fitur: Validasi foto] hanya JPG/PNG/WebP, maksimal 5 MB.
  const PHOTO_RULES = {
    types: ["image/jpeg", "image/png", "image/webp"],
    label: "JPG, PNG, atau WebP",
    maxBytes: 5 * 1024 * 1024,
  };

  // [Fitur: Validasi batas karakter]
  // Nama isian untuk pesan error. Batas min/max dan "wajib diisi" TIDAK ditulis di sini:
  // dibaca langsung dari atribut HTML (minlength, maxlength, required), jadi
  // cukup ubah angkanya di HTML.
  const FIELD_LABELS = {
    item_name: "Nama barang",
    description: "Deskripsi",
    location_detail: "Detail lokasi",
    reporter_name: "Nama",
    reporter_email: "Email",
  };