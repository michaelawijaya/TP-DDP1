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
  const OPTIONS_URL = "Library_upload.json";

  // Nama halaman tujuan.
  const SUCCESS_PAGE = "UploadSuccess_html.html"; // setelah laporan terkirim
  const EDIT_PAGE = "editUpload_html.html"; // tautan "Edit laporan ini"
  const HOME_PAGE = "upload_html.html"; // setelah laporan dihapus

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

    const submitBtn = $('button[type="submit"]', form);
    const submitLabel = submitBtn.textContent.trim();
    let busy = false;

    // Kotak pesan: satu di dalam form (error kirim), satu di atas form (berhasil disimpan, dsb.)
    const formAlert = makeAlert();
    form.prepend(formAlert);
    const pageAlert = makeAlert();
    form.before(pageAlert);

    // Validasi bawaan browser dimatikan supaya pesan error tampil di bawah kolom (bukan gelembung).
    // Aturannya tetap sama: dibaca dari atribut HTML.
    form.noValidate = true;

    // ----------------------------------------------------------
    // [Fitur: Pesan error di bawah tiap isian]
    // Teks pesan ditaruh di <p id="NAMA-error"> yang sudah ada di HTML; class "has-error"
    // pada .field membuat CSS menampilkannya dan memerahkan kolom.
    // ----------------------------------------------------------
    function setError(name, message) {
      const box = document.getElementById(name + "-error");
      const field = (box || ctl(name) || form).closest(".field");
      if (box && message) box.textContent = message;
      if (field) field.classList.toggle("has-error", Boolean(message));
      controls(name).forEach((el) => el.setAttribute("aria-invalid", message ? "true" : "false"));
    }
    function hasError(name) {
      const field = (document.getElementById(name + "-error") || ctl(name) || form).closest(".field");
      return Boolean(field && field.classList.contains("has-error"));
    }

    // ----------------------------------------------------------
    // [Fitur: Validasi] Aturan tiap isian. Tiap fungsi mengembalikan teks error, atau "" kalau benar.
    // ----------------------------------------------------------

    // [Fitur: Validasi batas jumlah karakter]
    // Wajib diisi / minimal / maksimal karakter, dibaca dari atribut required, minlength, maxlength.
    function lengthError(name, value, el) {
      const label = FIELD_LABELS[name];
      const text = value.trim();
      if (!text) return el.required ? label + " wajib diisi." : "";
      if (el.minLength > 0 && text.length < el.minLength) {
        return label + " minimal " + el.minLength + " karakter (sekarang " + text.length + ").";
      }
      if (el.maxLength > 0 && text.length > el.maxLength) {
        return label + " maksimal " + el.maxLength + " karakter (sekarang " + text.length + ").";
      }
      return "";
    }

    // [Fitur: Tanggal tidak boleh di masa depan]
    // Tanggal hari ini menurut jam perangkat, format YYYY-MM-DD (sama dengan nilai <input type="date">).
    function todayString() {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
    }
    function dateError(value) {
      if (!value) return "Tanggal wajib diisi.";
      // Pastikan benar-benar tanggal yang ada (31 Februari ditolak).
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      const y = m ? Number(m[1]) : 0;
      const mo = m ? Number(m[2]) : 0;
      const d = m ? Number(m[3]) : 0;
      const parsed = m ? new Date(y, mo - 1, d) : null;
      const real = parsed && parsed.getFullYear() === y && parsed.getMonth() === mo - 1 && parsed.getDate() === d;
      if (!real) return "Format tanggal tidak valid.";
      if (value > todayString()) return "Tanggal tidak boleh di masa depan.";
      return "";
    }

        function photoError(file) {
      if (!file) return "";
      if (PHOTO_RULES.types.indexOf(file.type) === -1) return "Format foto harus " + PHOTO_RULES.label + ".";
      if (file.size === 0) return "File foto kosong. Pilih file lain.";
      if (file.size > PHOTO_RULES.maxBytes) {
        const mb = (file.size / (1024 * 1024)).toFixed(1).replace(".", ",");
        return "Ukuran foto maksimal " + PHOTO_RULES.maxBytes / (1024 * 1024) + " MB (file ini " + mb + " MB).";
      }
      return "";
    }

    // [Fitur: Format kontak sesuai jenisnya]
    // Nomor HP dirapikan dulu: spasi, strip, titik, dan kurung dibuang ("0812-3456 7890" → "081234567890").
    function normalizeContact(method, value) {
      const text = String(value || "").trim();
      return method === "phone" ? text.replace(/[\s\-().]/g, "") : text;
    }
    function contactError() {
      const method = ctl("contact_method") ? ctl("contact_method").value : "";
      const el = ctl("contact_value");
      const value = normalizeContact(method, el.value);
      const general = lengthError("contact_value", value, el); // wajib diisi & panjang
      if (general) return general;
      const format = CONTACTS[method];
      return format && !format.test(value) ? format.message : "";
    }
    // Validasi satu isian berdasarkan namanya.
    function validateField(name) {
      const el = ctl(name);
      if (!el) return "";
      switch (name) {
        case "type":
          return $('input[name="type"]:checked', form) ? "" : "Pilih jenis laporan: hilang atau ditemukan.";
        case "item_name":
        case "description":
        case "location_detail":
        case "reporter_name":
          return lengthError(name, el.value, el);
        case "category":
          return el.value ? "" : "Pilih kategori barang.";
        case "location":
          return el.value ? "" : "Pilih lokasi.";
        case "date":
          return dateError(el.value);
        case "photo":
          return photoError(el.files && el.files[0]);
        case "contact_method":
          return CONTACTS[el.value] ? "" : "Pilih cara kontak.";
        case "contact_value":
          return contactError();
        default:
          return "";
      }
    }
    function validate(name) {
      const message = validateField(name);
      setError(name, message);
      return message;
    }

    // Validasi semua isian sekaligus (saat tombol kirim ditekan).
    // Hasil: { namaIsian: "pesan error" }, hanya berisi isian yang salah.
    function validateAll() {
      const errors = {};
      fieldNames.forEach((name) => {
        const message = validate(name);
        if (message) errors[name] = message;
      });
      return errors;
    }
    function focusFirstInvalid(errors) {
      const first = fieldNames.find((name) => errors[name]);
      const el = first && controls(first)[0];
      if (el) el.focus();
    }

    // ----------------------------------------------------------
    // [Fitur: Dropdown dari JSON]
    // Isi Kategori & Lokasi diambil dari options.json. Kalau gagal dimuat (mis. halaman dibuka
    // dari file tanpa server), pilihan bawaan yang sudah ada di HTML tetap dipakai.
    // ----------------------------------------------------------
    function fillSelect(select, items) {
      if (!select || !Array.isArray(items)) return;
      const current = select.value;
      const placeholder =
        Array.from(select.options).find((o) => o.value === "") || new Option("Pilih…", "");
      const options = items
        .filter((item) => item && item.id != null && item.label)
        .map((item) => new Option(item.label, item.id));
      select.replaceChildren(placeholder, ...options);
      setSelectValue(select, current); // pertahankan pilihan yang sudah ada (halaman edit)
    }
    // Mengatur nilai <select> hanya kalau opsinya ada (kalau tidak, kembali ke "Pilih…").
    function setSelectValue(select, value) {
      const exists = Array.from(select.options).some((o) => o.value === String(value));
      select.value = exists ? String(value) : "";
    }
    async function loadOptions() {
      try {
        const response = await fetch(OPTIONS_URL);
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        fillSelect(ctl("category"), data.categories);
        fillSelect(ctl("location"), data.locations);
      } catch (err) {
        console.warn("options.json tidak bisa dimuat, memakai pilihan bawaan di HTML.", err);
      }
    }

    // ----------------------------------------------------------
    // [Fitur: Format kontak sesuai jenisnya] Placeholder & jenis keyboard ikut cara kontak yang dipilih.
    // ----------------------------------------------------------
    function updateContactInput() {
      const value = ctl("contact_value");
      if (!value) return;
      const method = CONTACTS[ctl("contact_method") ? ctl("contact_method").value : ""];
      value.placeholder = method ? method.placeholder : "Pilih cara kontak dulu";
      value.inputMode = method ? method.inputMode : "text";
    }

    // ----------------------------------------------------------
    // [Fitur: Preview foto sebelum dikirim]
    // Foto yang dipilih langsung tampil di kotak .photo-preview. Di halaman edit, kotak itu
    // menampilkan foto lama dari server sampai pengguna memilih foto baru.
    // ----------------------------------------------------------
    const photoInput = ctl("photo");
    const previewBox = $("#photo-preview");
    const previewImg = $("#photo-preview-img");
    const removeBox = ctl("remove_photo"); // kotak centang "Hapus foto ini" (hanya di halaman edit)
    let objectUrl = null; // alamat sementara untuk preview file baru
    let savedPhotoSrc = previewBox && !previewBox.hidden && previewImg ? previewImg.getAttribute("src") || "" : "";

    function showPreview(src) {
      if (!previewBox || !previewImg) return;
      previewImg.src = src;
      previewBox.hidden = false;
    }
    function hidePreview() {
      if (!previewBox || !previewImg) return;
      previewImg.removeAttribute("src");
      previewBox.hidden = true;
    }
    function revokeObjectUrl() {
      if (objectUrl) URL.revokeObjectURL(objectUrl); // bebaskan memori
      objectUrl = null;
    }
    // Tampilkan foto lama dari server (kalau ada dan tidak ditandai untuk dihapus), kalau tidak sembunyikan.
    function showSavedPhoto() {
      if (savedPhotoSrc && !(removeBox && removeBox.checked)) showPreview(savedPhotoSrc);
      else hidePreview();
    }
    // Dipanggil setiap pengguna memilih (atau membatalkan) file.
    function onPhotoChange() {
      revokeObjectUrl();
      const file = photoInput.files && photoInput.files[0];
      const message = validate("photo");
      if (file && !message) {
        objectUrl = URL.createObjectURL(file);
        showPreview(objectUrl);
        if (removeBox) removeBox.checked = false; // foto baru menggantikan foto lama
      } else {
        showSavedPhoto(); // tidak ada file / file ditolak → kembali ke foto lama (atau kosong)
      }
    }
    // [Halaman edit] Kotak centang "Hapus foto ini": kosongkan pilihan file dan sembunyikan preview.
    function onRemovePhotoToggle() {
      if (removeBox.checked) {
        photoInput.value = "";
        revokeObjectUrl();
        setError("photo", "");
      }
      showSavedPhoto();
    }
    // [Halaman edit] Mengatur foto lama dari server (url kosong = laporan tidak punya foto).
    function setSavedPhoto(url) {
      savedPhotoSrc = url || "";
      if (photoInput) photoInput.value = "";
      revokeObjectUrl();
      if (removeBox) {
        removeBox.checked = false;
        const wrap = removeBox.closest("label");
        if (wrap) wrap.hidden = !savedPhotoSrc; // tidak ada foto lama → tidak ada yang bisa dihapus
      }
      showSavedPhoto();
    }

    // ----------------------------------------------------------
    // [Fitur: Kirim form ke POST /reports]
    // Mengumpulkan isi form menjadi FormData (multipart, karena ada foto).
    // ----------------------------------------------------------
    function buildFormData() {
      const data = new FormData(form);
      data.delete("_method"); // method asli (PUT) dikirim lewat fetch, bukan lewat field ini
      ["item_name", "description", "location_detail", "reporter_name"].forEach((name) => {
        if (ctl(name)) data.set(name, ctl(name).value.trim());
      });
      const method = ctl("contact_method").value;
      data.set("contact_value", normalizeContact(method, ctl("contact_value").value)); // HP dirapikan
      const file = photoInput.files && photoInput.files[0];
      if (!file) data.delete("photo"); // jangan kirim bagian file yang kosong
      if (file) data.delete("remove_photo"); // foto baru menang atas "hapus foto"
      return data;
    }

    function setBusy(on) {
      busy = on;
      submitBtn.disabled = on;
      submitBtn.textContent = on ? (isEdit ? "Menyimpan…" : "Mengirim…") : submitLabel;
      form.setAttribute("aria-busy", on ? "true" : "false");
    }

    // Menampilkan error dari server. Pesan untuk isian yang ada di halaman tampil di bawah
    // kolomnya; sisanya digabung ke kotak pesan di atas form.
    function showServerError(err) {
      const leftovers = [];
      if (err.fieldErrors) {
        Object.keys(err.fieldErrors).forEach((name) => {
          if (ctl(name) && document.getElementById(name + "-error")) setError(name, err.fieldErrors[name]);
          else leftovers.push(name + ": " + err.fieldErrors[name]);
        });
        const firstShown = fieldNames.find((name) => hasError(name));
        if (firstShown) controls(firstShown)[0].focus();
      }
      if (err.fieldErrors && !leftovers.length) {
        showAlert(formAlert, "Server menolak sebagian isian. Periksa pesan di bawah kolom yang ditandai.", "error");
      } else {
        showAlert(formAlert, [err.message].concat(leftovers).join(" "), "error");
        formAlert.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return; // cegah kirim ganda

      showAlert(formAlert, "");
      showAlert(pageAlert, "");

      // [Fitur: Validasi] cek semua isian; kalau ada yang salah, tampilkan error & berhenti.
      const errors = validateAll();
      if (Object.keys(errors).length) {
        focusFirstInvalid(errors);
        return;
      }

      setBusy(true);
      try {
        if (isEdit) {
          await api.update(reportId, buildFormData());
          await afterSave();
        } else {
          const created = await api.create(buildFormData());
          // [Fitur: Halaman "berhasil"] arahkan ke success.html, bawa ID laporan baru untuk tautan edit.
          const id = created && created.id != null ? "?id=" + encodeURIComponent(created.id) : "";
          location.href = SUCCESS_PAGE + id;
          return; // tombol dibiarkan terkunci selama pindah halaman
        }
      } catch (err) {
        showServerError(err);
      }
      setBusy(false);
    });
    // ----------------------------------------------------------
    // [Fitur: Validasi langsung saat mengisi]
    // ----------------------------------------------------------
    // Cek sebuah kolom begitu selesai diisi (blur). Radio & file dicek saat dipilih.
    form.addEventListener("focusout", (event) => {
      const el = event.target;
      if (!fieldNames.includes(el.name) || el.type === "radio" || el.type === "file") return;
      validate(el.name);
    });
    // Saat mengetik: kalau kolom sedang error, cek ulang supaya pesannya hilang begitu isiannya benar.
    form.addEventListener("input", (event) => {
      const el = event.target;
      if (fieldNames.includes(el.name) && el.type !== "file" && hasError(el.name)) validate(el.name);
    });
    // Perubahan pilihan: jenis laporan, dropdown, tanggal, cara kontak, foto.
    form.addEventListener("change", (event) => {
      const el = event.target;
      if (el.name === "photo") return onPhotoChange();
      if (el.name === "remove_photo") return onRemovePhotoToggle();
      if (el.name === "contact_method") {
        updateContactInput();
        validate("contact_method");
        // Format isi kontak bergantung pada jenisnya, jadi cek ulang kalau sudah terisi.
        if (ctl("contact_value").value || hasError("contact_value")) validate("contact_value");
        return;
      }
      if (fieldNames.includes(el.name)) validate(el.name);
    });

    // ----------------------------------------------------------
    // [Fitur: Halaman edit — isian sudah terisi]
    // Mengisi form dari data laporan yang diambil dari server.
    // ----------------------------------------------------------
    function fillForm(report) {
      controls("type").forEach((radio) => {
        radio.checked = radio.value === report.type;
      });
      ["item_name", "description", "location_detail", "reporter_name", "contact_value"].forEach((name) => {
        if (ctl(name)) ctl(name).value = report[name] == null ? "" : report[name];
      });
      ["category", "location", "contact_method"].forEach((name) => {
        if (ctl(name)) setSelectValue(ctl(name), report[name] == null ? "" : report[name]);
      });
      if (ctl("date")) ctl("date").value = String(report.date || "").slice(0, 10); // buang jam kalau ada

      setSavedPhoto(report.photo_url);
      fieldNames.forEach((name) => setError(name, "")); // bersihkan error lama
      updateContactInput();
    }

    // ----------------------------------------------------------
    // Persiapan awal
    // ----------------------------------------------------------
    // [Fitur: Tanggal tidak boleh di masa depan] kalender browser ikut menonaktifkan tanggal setelah hari ini.
    if (ctl("date")) ctl("date").max = todayString();
    updateContactInput();

    // [Halaman edit] Setelah perubahan tersimpan: tampilkan pesan, lalu muat ulang data supaya foto terbaru tampil.
    // (Fungsi ini dipanggil dari event submit di atas, setelah semua bagian di bawah ini siap.)
    let editApi = null;
    async function afterSave() {
      showAlert(pageAlert, "Perubahan berhasil disimpan.", "success");
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (editApi) await editApi.reloadAfterSave();
    }

    // Halaman edit: dropdown dimuat dulu, baru data laporan (supaya pilihan yang tersimpan bisa terpilih).
    if (isEdit) editApi = initEditActions({ form, reportId, pageAlert, fillForm, loadOptions });
    else loadOptions();
  }

  // ============================================================
  // HALAMAN EDIT — tombol "Sudah kembali/Diklaim" dan "Hapus"
  // ============================================================
  function initEditActions(ctx) {
    const { form, reportId, pageAlert, fillForm, loadOptions } = ctx;

    const actionsCard = $(".actions");
    const resolveForm = $('input[name="_method"][value="PATCH"]') && $('input[name="_method"][value="PATCH"]').closest("form");
    const deleteForm = $('input[name="_method"][value="DELETE"]') && $('input[name="_method"][value="DELETE"]').closest("form");
    const resolveBtn = resolveForm && $('button[type="submit"]', resolveForm);
    const deleteBtn = deleteForm && $('button[type="submit"]', deleteForm);
    const badge = $(".actions .badge");
    const details = $("details.confirm");
    const cancelLink = $(".confirm-box a.btn");

    // Kotak pesan khusus untuk aksi (error gagal tandai selesai / hapus), di atas deretan tombol.
    const actionAlert = makeAlert();
    const actionsRow = $(".actions .actions-row");
    if (actionsRow) actionsRow.before(actionAlert);

    // Data laporan yang sedang diedit (jenis & status dipakai untuk tombol dan lencana).
    const checkedType = $('input[name="type"]:checked', form);
    let report = { type: checkedType ? checkedType.value : "", status: "active" };

    // ----------------------------------------------------------
    // [Fitur: Tombol "Sudah kembali/Diklaim"] tampilan status & tombol
    // ----------------------------------------------------------
    function renderStatus() {
      const text = TYPE_TEXT[report.type];
      const resolved = report.status === "resolved";
      // Teks tombol mengikuti jenis laporan: Lost → "Sudah kembali", Found → "Sudah diklaim".
      if (resolveBtn) {
        resolveBtn.textContent = text ? text.resolveLabel : "Sudah kembali / diklaim";
        resolveBtn.disabled = resolved; // sudah selesai → tidak perlu ditekan lagi
      }
      if (badge) {
        badge.textContent = resolved ? (text ? text.resolvedText : "Selesai") : "Masih aktif";
        badge.classList.toggle("badge-done", resolved);
      }
    }

    // Kunci seluruh halaman (dipakai kalau laporan tidak bisa dimuat), supaya data contoh/yang
    // salah tidak sengaja disimpan atau menghapus laporan lain.
    function lockPage() {
      [form, actionsCard].forEach((el) => {
        if (!el) return;
        el.inert = true;
        el.style.opacity = "0.6";
      });
    }

    // Menjalankan aksi dengan tombol terkunci selama proses dan pesan error yang jelas kalau gagal.
    async function runAction(task) {
      showAlert(actionAlert, "");
      if (resolveBtn) resolveBtn.disabled = true;
      if (deleteBtn) deleteBtn.disabled = true;
      try {
        await task();
      } catch (err) {
        showAlert(actionAlert, err.message || "Aksi gagal. Coba lagi.", "error");
      } finally {
        if (deleteBtn) deleteBtn.disabled = false;
        renderStatus();
      }
    }

    // [Fitur: Tombol "Sudah kembali/Diklaim"]
    // Minta konfirmasi, lalu ubah status laporan menjadi selesai lewat PATCH /reports/:id.
    if (resolveForm) {
      resolveForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const text = TYPE_TEXT[report.type];
        const label = text ? text.resolveLabel : "selesai";
        if (!confirm('Tandai laporan ini sebagai "' + label + '"?')) return;
        runAction(async () => {
          await api.resolve(reportId);
          report.status = "resolved";
          renderStatus();
          showAlert(pageAlert, "Laporan ditandai selesai.", "success");
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });
    }

    // [Fitur: Tombol "Hapus"]
    // Konfirmasinya sudah ada di panel <details> (tombol "Ya, hapus" baru muncul setelah "Hapus laporan"
    // diklik). Di sini permintaan hapusnya: DELETE /reports/:id, lalu tampilkan pesan "Laporan dihapus".
    if (deleteForm) {
      deleteForm.addEventListener("submit", (event) => {
        event.preventDefault();
        runAction(async () => {
          await api.remove(reportId);
          showDeleted();
        });
      });
    }
    // Tombol "Batal": cukup tutup panel konfirmasi (tanpa pindah halaman).
    if (cancelLink && details) {
      cancelLink.addEventListener("click", (event) => {
        event.preventDefault();
        details.open = false;
      });
    }

    // Pesan setelah laporan dihapus: gantikan isi halaman dengan kartu "Laporan dihapus".
    function showDeleted() {
      const card = document.createElement("section");
      card.className = "card success";
      card.tabIndex = -1;

      const mark = document.createElement("div");
      mark.className = "success-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = "✓";

      const title = document.createElement("h1");
      title.textContent = "Laporan dihapus";
      const text = document.createElement("p");
      text.textContent = "Laporan ini sudah dihapus dan tidak akan tampil lagi.";

      const row = document.createElement("div");
      row.className = "actions-row";
      const link = document.createElement("a");
      link.className = "btn btn-primary";
      link.href = HOME_PAGE;
      link.textContent = "Buat laporan baru";
      row.appendChild(link);

      card.append(mark, title, text, row);
      $("main").replaceChildren(card);
      window.scrollTo({ top: 0 });
      card.focus(); // pindahkan fokus supaya pembaca layar langsung membacakan pesannya
    }

    // ----------------------------------------------------------
    // [Fitur: Halaman edit — memuat data laporan]
    // ----------------------------------------------------------
    // Setelah simpan: ambil ulang data dari server (supaya foto terbaru tampil). Kalau gagal,
    // perubahan tetap sudah tersimpan, jadi cukup perbarui jenis dari isi form.
    async function reloadAfterSave() {
      try {
        report = await api.get(reportId);
        fillForm(report);
      } catch (err) {
        const type = $('input[name="type"]:checked', form);
        report.type = type ? type.value : report.type;
      }
      renderStatus();
    }

    (async function load() {
      if (!reportId) {
        showAlert(pageAlert, "ID laporan tidak ada di alamat halaman. Contoh yang benar: edit.html?id=123", "error");
        lockPage();
        renderStatus();
        return;
      }
      form.setAttribute("aria-busy", "true");
      await loadOptions(); // dropdown dulu, baru isi form
      try {
        report = await api.get(reportId);
        fillForm(report);
      } catch (err) {
        showAlert(
          pageAlert,
          err.status === 404
            ? "Laporan tidak ditemukan. Mungkin sudah dihapus."
            : "Laporan tidak bisa dimuat: " + err.message,
          "error"
        );
        lockPage();
      }
      form.removeAttribute("aria-busy");
      renderStatus();
    })();

    return { reloadAfterSave: reloadAfterSave };
  }

  // ============================================================
  // HALAMAN BERHASIL (success.html)
  // [Fitur: Halaman "berhasil"] Tautan "Edit laporan ini" memakai ID dari alamat halaman: success.html?id=123
  // ============================================================
  function initSuccessPage() {
    const link = $('a[href^="' + EDIT_PAGE + '"]');
    if (!link) return;
    const id = new URLSearchParams(location.search).get("id");
    if (id) link.href = EDIT_PAGE + "?id=" + encodeURIComponent(id);
    else link.hidden = true; // tanpa ID, tautan edit tidak bisa dibuat dengan benar
  }

  // ------------------------------------------------------------
  // Mulai: kenali halaman yang sedang dibuka
  // ------------------------------------------------------------
  const reportForm = $("#report-form");
  if (reportForm) initReportForm(reportForm);
  else initSuccessPage();
})();
