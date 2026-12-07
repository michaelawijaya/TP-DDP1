(function () {
  "use strict";

  // ------------------------------------------------------------
  // KONFIGURASI API (Sesuai Dokumentasi Backend)
  // ------------------------------------------------------------
  const API_ORIGIN = "http://127.0.0.1:8000";
  const API_BASE = API_ORIGIN + "/api/v1";

  const REPORTS_URL = API_BASE + "/reports";
  const reportUrl = (id) => REPORTS_URL + "/" + encodeURIComponent(id);

  const SUCCESS_PAGE = "uploadsuccesshtml.html";
  const EDIT_PAGE = "edituploadhtml.html";
  const HOME_PAGE = "uploadhtml.html";

  const PHOTO_RULES = {
    types: ["image/jpeg", "image/png", "image/webp"],
    label: "JPG, PNG, atau WebP",
    maxBytes: 5 * 1024 * 1024,
  };

  const FIELD_LABELS = {
    itemName: "Nama barang",
    description: "Deskripsi",
    locationDetail: "Detail lokasi",
  };

  // Sesuai dokumentasi: label "Returned" untuk LOST, "Claimed" untuk FOUND
  const TYPE_TEXT = {
    LOST: { resolveLabel: "Returned", resolvedText: "Sudah kembali (Returned)" },
    FOUND: { resolveLabel: "Claimed", resolvedText: "Sudah diklaim (Claimed)" },
  };

  const FIELD_ORDER = [
    "type",
    "itemName",
    "description",
    "categoryId",
    "locationId",
    "locationDetail",
    "incidentDate",
    "photo",
  ];

  // ------------------------------------------------------------
  // HELPER
  // ------------------------------------------------------------
  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  function authHeaders() {
    const token = localStorage.getItem("token");
    return token ? { Authorization: "Token " + token } : {};
  }

  function resolveImageUrl(imageUrl) {
    if (!imageUrl) return "";
    if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
      return imageUrl;
    }
    return API_ORIGIN + imageUrl;
  }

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
  // KOMUNIKASI API
  // ------------------------------------------------------------
  class ApiError extends Error {
    constructor(message, status, fieldErrors) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.fieldErrors = fieldErrors || null;
    }
  }

  function toFieldErrors(details) {
    if (!details || typeof details !== "object" || Array.isArray(details)) return null;
    const result = {};
    Object.keys(details).forEach((key) => {
      const value = details[key];
      result[key] = Array.isArray(value) ? String(value[0]) : String(value);
    });
    return result;
  }

  async function request(url, init) {
    const options = Object.assign({}, init);
    options.headers = Object.assign({ Accept: "application/json" }, authHeaders(), options.headers);

    let response;
    try {
      response = await fetch(url, options);
    } catch (err) {
      throw new ApiError("Tidak bisa terhubung ke server. Periksa koneksi atau status backend.", 0);
    }

    if (response.status === 204) return null;

    const data = await response.json().catch(() => null);

    if (response.status === 401) {
      localStorage.removeItem("token");
      throw new ApiError("Sesi login habis atau kamu belum login. Silakan login terlebih dahulu.", 401);
    }

    if (!response.ok) {
      let defaultMsg = "Permintaan gagal (kode " + response.status + ").";
      if (response.status === 413) defaultMsg = "Ukuran foto melebihi batas maksimal 5 MB.";
      if (response.status === 415) defaultMsg = "Format foto tidak didukung. Gunakan JPEG, PNG, atau WebP.";
      throw new ApiError(
        (data && data.error) || defaultMsg,
        response.status,
        toFieldErrors(data && data.details)
      );
    }

    return data;
  }

  const api = {
    getCategories: () => request(API_BASE + "/categories"),
    getLocations: () => request(API_BASE + "/locations"),
    create: (formData) => request(REPORTS_URL, { method: "POST", body: formData }),
    get: (id) => request(reportUrl(id)),
    update: (id, formData) => request(reportUrl(id), { method: "PATCH", body: formData }),
    resolve: (id) => request(reportUrl(id) + "/return", { method: "POST" }),
    remove: (id) => request(reportUrl(id), { method: "DELETE" }),
  };

  // ------------------------------------------------------------
  // FORM BUAT & EDIT LAPORAN
  // ------------------------------------------------------------
  function initReportForm(form) {
    const isEdit = form.dataset.mode === "edit";
    const reportId = isEdit ? new URLSearchParams(location.search).get("id") : null;

    const ctl = (name) => form.elements.namedItem(name);
    const controls = (name) => $$('[name="' + name + '"]', form);
    const fieldNames = FIELD_ORDER.filter((name) => ctl(name));

    const submitBtn = $('button[type="submit"]', form);
    const submitLabel = submitBtn.textContent.trim();
    let busy = false;

    const formAlert = makeAlert();
    form.prepend(formAlert);
    const pageAlert = makeAlert();
    form.before(pageAlert);

    form.noValidate = true;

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

    function lengthError(name, value, el) {
      const label = FIELD_LABELS[name] || name;
      const text = value.trim();
      if (!text) return el.required ? label + " wajib diisi." : "";
      if (el.minLength > 0 && text.length < el.minLength) {
        return label + " minimal " + el.minLength + " karakter.";
      }
      if (el.maxLength > 0 && text.length > el.maxLength) {
        return label + " maksimal " + el.maxLength + " karakter (sekarang " + text.length + ").";
      }
      return "";
    }

    function todayString() {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
    }

    function dateError(value) {
      if (!value) return "Tanggal wajib diisi.";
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
        return "Ukuran foto maksimal 5 MB (file ini " + mb + " MB).";
      }
      return "";
    }

    function validateField(name) {
      const el = ctl(name);
      if (!el) return "";
      switch (name) {
        case "type":
          return $('input[name="type"]:checked', form) ? "" : "Pilih jenis laporan: hilang atau ditemukan.";
        case "itemName":
        case "description":
        case "locationDetail":
          return lengthError(name, el.value, el);
        case "categoryId":
          return el.value ? "" : "Pilih kategori barang.";
        case "locationId":
          return el.value ? "" : "Pilih lokasi.";
        case "incidentDate":
          return dateError(el.value);
        case "photo":
          return photoError(el.files && el.files[0]);
        default:
          return "";
      }
    }

    function validate(name) {
      const message = validateField(name);
      setError(name, message);
      return message;
    }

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
    // DROPDOWN KATEGORI & LOKASI DARI API
    // ----------------------------------------------------------
    function extractList(res, key) {
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.data)) return res.data;
      if (res && Array.isArray(res[key])) return res[key];
      return [];
    }

    function fillSelect(select, items, placeholderText) {
      if (!select || !Array.isArray(items)) return;
      const current = select.value;
      const placeholder = new Option(placeholderText, "");
      const options = items
        .filter((item) => item && item.id != null && (item.name || item.label || item.nama))
        .map((item) => new Option(item.name || item.label || item.nama, String(item.id)));
      select.replaceChildren(placeholder, ...options);
      setSelectValue(select, current);
    }

    function setSelectValue(select, value) {
      const exists = Array.from(select.options).some((o) => o.value === String(value));
      select.value = exists ? String(value) : "";
    }

    async function loadOptions() {
      try {
        const [catRes, locRes] = await Promise.all([
          api.getCategories(),
          api.getLocations(),
        ]);
        console.log("Categories:", catRes, "Locations:", locRes);
        fillSelect(ctl("categoryId"), extractList(catRes, "categories"), "Pilih kategori…");
        fillSelect(ctl("locationId"), extractList(locRes, "locations"), "Pilih lokasi…");
      } catch (err) {
        showAlert(pageAlert, "Gagal memuat daftar kategori/lokasi dari server: " + err.message, "error");
      }
    }

    // ----------------------------------------------------------
    // PREVIEW FOTO
    // ----------------------------------------------------------
    const photoInput = ctl("photo");
    const previewBox = $("#photo-preview");
    const previewImg = $("#photo-preview-img");
    let objectUrl = null;
    let savedPhotoSrc = "";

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
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }

    function showSavedPhoto() {
      if (savedPhotoSrc) showPreview(savedPhotoSrc);
      else hidePreview();
    }

    function onPhotoChange() {
      revokeObjectUrl();
      const file = photoInput.files && photoInput.files[0];
      const message = validate("photo");
      if (file && !message) {
        objectUrl = URL.createObjectURL(file);
        showPreview(objectUrl);
      } else {
        showSavedPhoto();
      }
    }

    function setSavedPhoto(url) {
      savedPhotoSrc = resolveImageUrl(url);
      if (photoInput) photoInput.value = "";
      revokeObjectUrl();
      showSavedPhoto();
    }

    // ----------------------------------------------------------
    // KIRIM FORM (POST /reports & PATCH /reports/:id)
    // ----------------------------------------------------------
    function buildFormData() {
      const data = new FormData();
      const checkedType = $('input[name="type"]:checked', form);
      if (checkedType) data.append("type", checkedType.value);

      data.append("itemName", ctl("itemName").value.trim());
      data.append("description", ctl("description").value.trim());
      data.append("categoryId", String(ctl("categoryId").value));
      data.append("locationId", String(ctl("locationId").value));

      const locDetail = ctl("locationDetail").value.trim();
      if (locDetail || isEdit) data.append("locationDetail", locDetail);

      data.append("incidentDate", ctl("incidentDate").value);

      const file = photoInput.files && photoInput.files[0];
      if (file) data.append("photo", file);

      return data;
    }

    function setBusy(on) {
      busy = on;
      submitBtn.disabled = on;
      submitBtn.textContent = on ? (isEdit ? "Menyimpan…" : "Mengirim…") : submitLabel;
      form.setAttribute("aria-busy", on ? "true" : "false");
    }

    function showServerError(err) {
      const leftovers = [];
      if (err.fieldErrors) {
        Object.keys(err.fieldErrors).forEach((name) => {
          if (ctl(name) && document.getElementById(name + "-error")) {
            setError(name, err.fieldErrors[name]);
          } else {
            leftovers.push(name + ": " + err.fieldErrors[name]);
          }
        });
        const firstShown = fieldNames.find((name) => hasError(name));
        if (firstShown) controls(firstShown)[0].focus();
      }
      if (err.fieldErrors && !leftovers.length) {
        showAlert(formAlert, "Server menolak sebagian isian. Periksa kolom yang ditandai.", "error");
      } else {
        showAlert(formAlert, [err.message].concat(leftovers).join(" "), "error");
        formAlert.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;

      showAlert(formAlert, "");
      showAlert(pageAlert, "");

      const errors = validateAll();
      if (Object.keys(errors).length) {
        focusFirstInvalid(errors);
        return;
      }

      setBusy(true);
      try {
        if (isEdit) {
          const updated = await api.update(reportId, buildFormData());
          await afterSave(updated);
        } else {
          const created = await api.create(buildFormData());
          const id = created && created.id != null ? "?id=" + encodeURIComponent(created.id) : "";
          location.href = SUCCESS_PAGE + id;
          return;
        }
      } catch (err) {
        showServerError(err);
      }
      setBusy(false);
    });

    form.addEventListener("focusout", (event) => {
      const el = event.target;
      if (!fieldNames.includes(el.name) || el.type === "radio" || el.type === "file") return;
      validate(el.name);
    });

    form.addEventListener("input", (event) => {
      const el = event.target;
      if (fieldNames.includes(el.name) && el.type !== "file" && hasError(el.name)) validate(el.name);
    });

    form.addEventListener("change", (event) => {
      const el = event.target;
      if (el.name === "photo") return onPhotoChange();
      if (fieldNames.includes(el.name)) validate(el.name);
    });

    function fillForm(report) {
      controls("type").forEach((radio) => {
        radio.checked = radio.value === report.type;
      });
      ctl("itemName").value = report.itemName || "";
      ctl("description").value = report.description || "";
      ctl("locationDetail").value = report.locationDetail || "";
      setSelectValue(ctl("categoryId"), report.category ? report.category.id : "");
      setSelectValue(ctl("locationId"), report.location ? report.location.id : "");
      ctl("incidentDate").value = String(report.incidentDate || "").slice(0, 10);

      setSavedPhoto(report.imageUrl);
      fieldNames.forEach((name) => setError(name, ""));
    }

    if (ctl("incidentDate")) ctl("incidentDate").max = todayString();

    let editApi = null;
    async function afterSave(updatedReport) {
      showAlert(pageAlert, "Perubahan berhasil disimpan.", "success");
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (editApi) editApi.applyUpdated(updatedReport);
    }

    if (isEdit) {
      editApi = initEditActions({ form, reportId, pageAlert, fillForm, loadOptions });
    } else {
      loadOptions();
    }
  }

  // ------------------------------------------------------------
  // HALAMAN EDIT — TANDAI RETURNED/CLAIMED & HAPUS
  // ------------------------------------------------------------
  function initEditActions(ctx) {
    const { form, reportId, pageAlert, fillForm, loadOptions } = ctx;

    const actionsCard = $(".actions");
    const resolveForm = $("#resolve-form");
    const deleteForm = $("#delete-form");
    const resolveBtn = resolveForm && $('button[type="submit"]', resolveForm);
    const deleteBtn = deleteForm && $('button[type="submit"]', deleteForm);
    const badge = $(".actions .badge");
    const details = $("details.confirm");
    const cancelLink = $("#cancel-delete");

    const actionAlert = makeAlert();
    const actionsRow = $(".actions .actions-row");
    if (actionsRow) actionsRow.before(actionAlert);

    let report = { type: "LOST", status: "OPEN" };

    function renderStatus() {
      const text = TYPE_TEXT[report.type] || TYPE_TEXT.LOST;
      const isReturned = report.status === "RETURNED";
      if (resolveBtn) {
        resolveBtn.textContent = text.resolveLabel;
        resolveBtn.disabled = isReturned;
      }
      if (badge) {
        badge.textContent = isReturned ? text.resolvedText : "Masih aktif (OPEN)";
        badge.classList.toggle("badge-done", isReturned);
      }
    }

    function lockPage() {
      [form, actionsCard].forEach((el) => {
        if (!el) return;
        el.inert = true;
        el.style.opacity = "0.6";
      });
    }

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

    if (resolveForm) {
      resolveForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const text = TYPE_TEXT[report.type] || TYPE_TEXT.LOST;
        if (!confirm('Tandai laporan ini sebagai "' + text.resolveLabel + '"?')) return;
        runAction(async () => {
          const updated = await api.resolve(reportId);
          report = updated || Object.assign({}, report, { status: "RETURNED" });
          renderStatus();
          showAlert(pageAlert, "Laporan berhasil ditandai selesai.", "success");
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });
    }

    if (deleteForm) {
      deleteForm.addEventListener("submit", (event) => {
        event.preventDefault();
        runAction(async () => {
          await api.remove(reportId);
          showDeleted();
        });
      });
    }

    if (cancelLink && details) {
      cancelLink.addEventListener("click", (event) => {
        event.preventDefault();
        details.open = false;
      });
    }

    function showDeleted() {
      const card = document.createElement("section");
      card.className = "card success";
      card.tabIndex = -1;

      card.innerHTML =
        '<div class="success-mark" aria-hidden="true">✓</div>' +
        "<h1>Laporan dihapus</h1>" +
        "<p>Laporan ini sudah dihapus dari daftar publik.</p>" +
        '<div class="actions-row"><a class="btn btn-primary" href="' + HOME_PAGE + '">Buat laporan baru</a></div>';

      $("main").replaceChildren(card);
      window.scrollTo({ top: 0 });
      card.focus();
    }

    function applyUpdated(updatedReport) {
      if (updatedReport) {
        report = updatedReport;
        fillForm(report);
      }
      renderStatus();
    }

    (async function load() {
      if (!reportId) {
        showAlert(pageAlert, "ID laporan tidak ada di URL. Contoh: " + EDIT_PAGE + "?id=12", "error");
        lockPage();
        return;
      }
      form.setAttribute("aria-busy", "true");
      await loadOptions();
      try {
        report = await api.get(reportId);
        if (report.isOwner === false) {
          showAlert(pageAlert, "Kamu bukan pemilik laporan ini, sehingga tidak dapat mengeditnya.", "error");
          lockPage();
        } else {
          fillForm(report);
        }
      } catch (err) {
        showAlert(
          pageAlert,
          err.status === 404
            ? "Laporan tidak ditemukan, sudah selesai, atau sudah kedaluwarsa."
            : "Laporan tidak bisa dimuat: " + err.message,
          "error"
        );
        lockPage();
      }
      form.removeAttribute("aria-busy");
      renderStatus();
    })();

    return { applyUpdated };
  }

  // ------------------------------------------------------------
  // HALAMAN BERHASIL (UploadSuccess_html.html)
  // ------------------------------------------------------------
  function initSuccessPage() {
    const link = $("#edit-report-link");
    if (!link) return;
    const id = new URLSearchParams(location.search).get("id");
    if (id) link.href = EDIT_PAGE + "?id=" + encodeURIComponent(id);
    else link.hidden = true;
  }

  // ------------------------------------------------------------
  // INISIALISASI
  // ------------------------------------------------------------
  const reportForm = $("#report-form");
  if (reportForm) initReportForm(reportForm);
  else initSuccessPage();
})();