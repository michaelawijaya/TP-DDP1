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
    contact_value: "Kontak",
  };

  // [Fitur: Validasi format kontak sesuai jenisnya]
  // Tiap cara kontak punya placeholder, jenis keyboard HP, pola format, dan pesan error.
  // Kalau spek formatnya beda, ubah pola (regex) dan pesannya di sini.
  const CONTACTS = {
    // Email: ada teks sebelum dan sesudah "@", domain berakhiran minimal 2 huruf.
    email: {
      placeholder: "nama@email.com",
      inputMode: "email",
      test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v),
      message: "Format email tidak valid. Contoh: nama@email.com",
    },
    // Nomor HP Indonesia: diawali 08, 628, atau +628, total 10–13 digit.
    phone: {
      placeholder: "08123456789",
      inputMode: "tel",
      test: (v) => /^(\+62|62|0)8\d{8,11}$/.test(v),
      message: "Nomor HP tidak valid. Pakai format 08xxxxxxxxxx atau +628xxxxxxxxxx.",
    },
    // ID LINE: 4–20 karakter huruf, angka, titik, strip, atau garis bawah.
    line: {
      placeholder: "ID LINE kamu",
      inputMode: "text",
      test: (v) => /^[A-Za-z0-9._-]{4,20}$/.test(v),
      message: "ID LINE tidak valid. Isi 4–20 karakter: huruf, angka, titik, strip, atau garis bawah.",
    },
    // Discord: username baru (2–32 karakter huruf kecil/angka/titik/garis bawah, tanpa dua titik
    // berurutan) atau format lama "nama#1234".
    discord: {
      placeholder: "username",
      inputMode: "text",
      test: (v) => /^(?!.*\.\.)[a-z0-9_.]{2,32}$/.test(v) || /^[^#]{2,32}#\d{4}$/.test(v),
      message:
        "Username Discord tidak valid. Pakai 2–32 karakter huruf kecil, angka, titik, atau garis bawah (atau format lama nama#1234).",
    },
  };

  // [Fitur: Tombol "Sudah kembali/Diklaim"]
  // Teks tombol & status mengikuti jenis laporan.
  const TYPE_TEXT = {
    lost: { resolveLabel: "Sudah kembali", resolvedText: "Sudah kembali ke pemiliknya" },
    found: { resolveLabel: "Sudah diklaim", resolvedText: "Sudah diklaim pemiliknya" },
  };

  // Urutan isian di form: dipakai saat memvalidasi semuanya dan untuk memindahkan
  // fokus ke isian pertama yang salah. Isian yang tidak ada di halaman otomatis dilewati.
  const FIELD_ORDER = [
    "type",
    "item_name",
    "description",
    "category",
    "location",
    "location_detail",
    "date",
    "photo",
    "reporter_name",
    "contact_method",
    "contact_value",
  ];

  // ------------------------------------------------------------
  // HELPER KECIL
  // ------------------------------------------------------------
  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  // [Fitur: Pesan berhasil / gagal] Kotak pesan; kirim teks kosong untuk menyembunyikan.
  // Gayanya (.alert, .alert-error, .alert-success) ada di bagian tambahan style.css.
  function makeAlert() {
    const box = document.createElement("div");
    box.setAttribute("role", "alert");
    box.hidden = true;
    return box;
  }
  function showAlert(box, text, kind) {
    box.textContent = text || "";
    box.className = "alert alert-" + (kind || "error");
    box.hidden = !text;
  }

  // ------------------------------------------------------------
  // [Fitur: Kirim ke backend] Semua panggilan ke API lewat satu fungsi
  // ------------------------------------------------------------
  // Error khusus dari API. status = kode HTTP (0 = gagal terhubung).
  // fieldErrors = pesan per isian kalau server menolak data (HTTP 422).
  class ApiError extends Error {
    constructor(message, status, fieldErrors) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.fieldErrors = fieldErrors || null;
    }
  }

  // Server boleh mengirim { item_name: "..." } atau { item_name: ["...", "..."] }.
  function toFieldErrors(errors) {
    if (!errors || typeof errors !== "object" || Array.isArray(errors)) return null;
    const result = {};
    Object.keys(errors).forEach((key) => {
      const value = errors[key];
      result[key] = Array.isArray(value) ? String(value[0]) : String(value);
    });
    return result;
  }

  async function request(url, init) {
    const options = Object.assign({}, init);
    // Accept: JSON supaya backend (mis. Laravel) membalas error validasi sebagai JSON, bukan redirect.
    // Content-Type sengaja tidak diisi untuk FormData: browser menambahkan boundary-nya sendiri.
    options.headers = Object.assign({ Accept: "application/json" }, options.headers);

    let response;
    try {
      response = await fetch(url, options);
    } catch (err) {
      throw new ApiError("Tidak bisa terhubung ke server. Periksa koneksi internetmu lalu coba lagi.", 0);
    }

    const data = await response.json().catch(() => null); // 204 / body kosong → null
    if (!response.ok) {
      throw new ApiError(
        (data && data.message) || "Permintaan gagal (kode " + response.status + ").",
        response.status,
        toFieldErrors(data && data.errors)
      );
    }
    return data;
  }

  const api = {
    // POST /reports — buat laporan baru (multipart/form-data karena ada foto)
    create: (formData) => request(REPORTS_URL, { method: "POST", body: formData }),
    // GET /reports/:id — ambil satu laporan (untuk mengisi form edit)
    get: (id) => request(reportUrl(id)),
    // PUT /reports/:id — simpan perubahan laporan
    update: (id, formData) => request(reportUrl(id), { method: "PUT", body: formData }),
    // PATCH /reports/:id — tandai selesai (Sudah kembali / Sudah diklaim)
    resolve: (id) =>
      request(reportUrl(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "resolved" }),
      }),
    // DELETE /reports/:id — hapus laporan permanen
    remove: (id) => request(reportUrl(id), { method: "DELETE" }),
  };
  
  function initReportForm(form) {
    // [Fitur: Halaman edit — pakai ulang form yang sama]
    // Mode edit dikenali dari input tersembunyi _method=PUT yang ada di edit.html.
    const isEdit = Boolean($('input[name="_method"][value="PUT"]', form));
    const reportId = isEdit ? new URLSearchParams(location.search).get("id") : null; // edit.html?id=123

    const ctl = (name) => form.elements.namedItem(name); // null kalau isian tidak ada di halaman
    const controls = (name) => $$('[name="' + name + '"]', form);
    const fieldNames = FIELD_ORDER.filter((name) => ctl(name));