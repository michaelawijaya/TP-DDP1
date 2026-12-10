# Lost & Found UI

Website **Lost & Found** untuk seluruh civitas akademika Universitas Indonesia. Di sini kamu bisa melaporkan barang yang **hilang** (LOST) atau **ditemukan** (FOUND), mencari laporan orang lain, lalu menghubungi pelapornya langsung.

> Tugas Proyek Dasar-Dasar Pemrograman 1 (DDP1), Kelompok 19.

---

## Daftar Isi
- [Latar Belakang](#latar-belakang)
- [Fitur](#fitur)
- [Teknologi yang Digunakan](#teknologi-yang-digunakan)
- [Arsitektur](#arsitektur)
- [Struktur Folder](#struktur-folder)
- [Cara Menjalankan](#cara-menjalankan)
- [Dokumentasi API](#dokumentasi-api)
- [Anggota Kelompok](#anggota-kelompok)

---

## Latar Belakang

Di UI belum ada satu tempat resmi yang terpusat untuk melaporkan barang hilang atau temuan. Biasanya informasi hanya diumumkan lewat grup chat atau server Discord masing-masing angkatan, fakultas, atau kelas, sehingga hanya terlihat oleh anggota grup itu saja. Sebagai contoh, di channel **#lost-and-found** pada server Discord angkatan kami (Fasilkom), dalam Oktober–November 2026 saja ada laporan pen stylus, jaket, tumbler, headphone, charger laptop, dan remote proyektor. Cara ini punya beberapa masalah:

- **Tersebar di banyak tempat.** Setiap fakultas, angkatan, dan kelas punya grupnya sendiri. Bahkan di satu server pun ada lebih dari satu channel lost-and-found. Barang yang hilang di gedung fakultas lain hampir mustahil ditemukan lewat grup sendiri.
- **Informasi tidak lengkap.** Banyak pesan hanya berisi foto dan lokasi singkat (misalnya *"Di A1.02 ya"*) tanpa nama barang, deskripsi, atau kontak.
- **Keberadaan barang tidak jelas.** Pada salah satu laporan, pemilik barang harus bertanya ulang *"di satpam mana ya kak?"* karena barangnya belum ada di tempat yang disebutkan.
- **Tidak ada status.** Tidak ada penanda apakah barang sudah kembali ke pemiliknya, dan pesan lama makin tenggelam oleh pesan baru.

Masalah ini juga terjadi di luar Fasilkom. Karena tidak ada tempat resmi, banyak mahasiswa terpaksa mengumumkan kehilangan lewat akun media sosial pribadi (X/Twitter) sambil berharap di-*retweet*. Contohnya tas berisi KTP, KTM, dan SIM yang hilang di **FIB**, laptop yang hilang di musala **FMIPA**, kartu e-money yang tertinggal di **FIB**, dan buku pinjaman **Perpustakaan Pusat** yang tertinggal di **halte Stasiun UI**. Jangkauan pengumuman seperti ini bergantung pada jumlah pengikut pemilik akun.

<p align="center">
  <img src="docs/bukti/bukti-1.png" width="23%">
  <img src="docs/bukti/bukti-2.png" width="23%">
  <img src="docs/bukti/bukti-3.png" width="23%">
  <img src="docs/bukti/bukti-4.png" width="23%">
</p>
<p align="center"><i>Pengumuman barang hilang/temuan di Discord angkatan Fasilkom.</i></p>

<p align="center">
  <img src="docs/bukti/bukti-5.png" width="23%">
  <img src="docs/bukti/bukti-6.png" width="23%">
  <img src="docs/bukti/bukti-7.png" width="23%">
  <img src="docs/bukti/bukti-8.png" width="23%">
</p>
<p align="center"><i>Pengumuman barang hilang di X/Twitter dari FIB, FMIPA, dan sekitar Stasiun UI. Nama dan data pribadi disamarkan.</i></p>

**Pengguna sasaran:** seluruh mahasiswa, dosen, dan staf UI dari semua fakultas yang kehilangan atau menemukan barang di lingkungan kampus.

**Solusi kami:** satu tempat terpusat untuk semua laporan barang hilang dan ditemukan. Setiap laporan wajib berisi nama barang, deskripsi, kategori, lokasi, tanggal, dan kontak pelapor. Laporan bisa dicari dan difilter, dan pemilik laporan bisa menandainya selesai.

---

## Fitur

**Untuk semua pengunjung**
- **Beranda**: daftar laporan dalam bentuk kartu, dengan pencarian nama barang, filter (jenis LOST/FOUND, kategori, lokasi, rentang tanggal), dan pagination.
- **Detail laporan**: deskripsi lengkap, foto, lokasi, tanggal kejadian, fakultas pelapor, dan kontak pelapor (WhatsApp, LINE, telepon, email, atau Discord).
- Tampilan khusus untuk laporan yang tidak ditemukan (404).

**Untuk pengguna yang login**
- **Daftar akun dan login** dengan autentikasi berbasis token.
- **Buat laporan** dengan unggah foto (JPG/PNG/WebP, maks. 5 MB).
- **Laporan Saya**: daftar semua laporan milik sendiri.
- **Edit laporan** milik sendiri.
- **Tandai selesai**: *Returned* untuk barang hilang yang sudah kembali, *Claimed* untuk barang temuan yang sudah diambil pemiliknya. Laporan yang sudah selesai hilang dari beranda.
- **Hapus laporan** milik sendiri.

**Otomatis**
- Laporan **kedaluwarsa setelah 30 hari** dan tidak lagi tampil di beranda.
- Validasi input di sisi frontend dan backend (format kontak sesuai metodenya, ukuran dan tipe foto, panjang deskripsi).

---

## Teknologi yang Digunakan

| Bagian | Teknologi | Alasan dipilih |
|---|---|---|
| Backend | **Django 5** | Framework web Python yang sudah lengkap: ORM, migrasi database, sistem user, dan halaman admin bawaan. |
| API | **Django REST Framework** | Memudahkan pembuatan REST API (serializer, validasi, permission) sehingga frontend dan backend bisa dikerjakan terpisah. |
| Autentikasi | **DRF Token Authentication** | Login menghasilkan token yang disimpan di `localStorage`, lalu dikirim di header `Authorization` untuk aksi yang butuh login. |
| Database | **SQLite** (melalui Django ORM) | Ringan, tidak perlu server database terpisah, cukup untuk skala proyek ini. |
| Unggah gambar | **Pillow** | Memeriksa bahwa file yang diunggah benar-benar gambar yang valid, bukan sekadar berekstensi `.jpg`. |
| CORS | **django-cors-headers** | Mengizinkan frontend (domain atau port berbeda) memanggil API. |
| Frontend | **HTML, CSS, JavaScript (Fetch API)** | Halaman statis yang mengambil data dari API secara asinkron dengan `fetch()`, tanpa memuat ulang halaman. |
| Deployment | **PythonAnywhere & Vercel** | Hosting gratis untuk menjalankan backend dan frontend agar bisa diakses online. |

**Konsep di luar materi kelas:** pemrograman web dengan framework, arsitektur client-server, REST API dan format JSON, database relasional dengan ORM, autentikasi token, penanganan file upload, pemrograman asinkron di JavaScript, serta deployment ke server.

---

## Arsitektur

```
┌────────────────────────┐   HTTP + JSON (fetch)    ┌──────────────────────────┐
│  Frontend              │ ───────────────────────► │  Backend (Django + DRF)  │
│  HTML / CSS / JS       │ ◄─────────────────────── │  /api/v1/...             │
│  (browser)             │   Token di header        │                          │
└────────────────────────┘   Authorization          └────────────┬─────────────┘
                                                                  │ Django ORM
                                                         ┌────────▼────────┐
                                                         │  SQLite         │
                                                         │  + folder       │
                                                         │    uploads/     │
                                                         └─────────────────┘
```

- **Frontend** hanya menampilkan data. Semua data diambil dan dikirim melalui API.
- **Backend** mengurus validasi, autentikasi, hak akses (hanya pemilik yang bisa mengubah atau menghapus laporan), penyimpanan data, dan foto.
- **Model data utama:** `User` (dengan nama lengkap, fakultas, dan kontak), `Category`, `Location`, dan `Report` (jenis, nama barang, deskripsi, kategori, lokasi, tanggal kejadian, foto, status, tanggal kedaluwarsa).

---

## Struktur Folder

```
TP-DDP1/
├── frontend/
│   ├── templates/            # Halaman HTML
│   │   ├── index.html        # Beranda
│   │   ├── detail.html       # Detail laporan
│   │   ├── login.html        # Masuk
│   │   ├── daftar.html       # Daftar akun
│   │   ├── laporan-saya.html # Laporan milik sendiri
│   │   ├── upload.html       # Buat laporan
│   │   ├── editup.html       # Edit laporan
│   │   └── upsucces.html     # Laporan berhasil dikirim
│   └── static/
│       ├── css/              # style.css, upload2_css.css
│       ├── js/               # Satu file JS per halaman + navbar.js
│       └── img/              # Gambar placeholder
├── server/
│   ├── config/               # Pengaturan proyek Django (settings, urls)
│   ├── reports/              # App utama: models, views, serializers,
│   │   │                     # validators, tests, dll.
│   │   └── management/commands/seed_mock_data.py
│   ├── manage.py
│   └── requirements.txt
├── mock-data/                # Data awal (kategori, lokasi, contoh laporan)
├── docs/bukti/               # Screenshot bukti masalah
└── README.md
```

---

## Cara Menjalankan

### Opsi A: Pakai frontend dan backend online

Frontend dapat dikunjungi di **https://tp-ddp1-lost-and-found.vercel.app/templates/index.html** yang terhubung dengan backend di **https://bliss54321.pythonanywhere.com**.

### Prasyarat langkah-langkah selanjutnya
- Python 3.12 atau lebih baru
- Git
- VS Code dengan ekstensi **Live Server** (atau web server statis lain)

### Opsi B: Pakai backend online

Backend sudah berjalan di **https://bliss54321.pythonanywhere.com**, dan frontend secara default sudah terhubung ke sana.

```bash
git clone https://github.com/michaelawijaya/TP-DDP1.git
cd TP-DDP1
```

Buka folder `TP-DDP1` di VS Code, klik kanan `frontend/templates/index.html`, lalu pilih **Open with Live Server**. Website akan terbuka di `http://127.0.0.1:5500/...`.

### Opsi C: Jalankan backend sendiri (lokal)

1. **Masuk ke folder server dan buat virtual environment**
   ```bash
   cd server
   python -m venv .venv
   # Windows
   .venv\Scripts\activate
   # macOS / Linux
   source .venv/bin/activate
   ```
2. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```
3. **Buat database dan isi data awal**
   ```bash
   python manage.py migrate
   python manage.py seed_mock_data --dir ../mock-data
   ```
4. **Jalankan server**
   ```bash
   $env:ADMIN_PASSWORD="Password"; python manage.py runserver
   ```
   API tersedia di `http://127.0.0.1:8000/api/v1/`.
5. **Arahkan frontend ke server lokal.** Ganti alamat `https://bliss54321.pythonanywhere.com` menjadi `http://127.0.0.1:8000` di file-file `frontend/static/js/` (`beranda.js`, `detail.js`, `login.js`, `daftar.js`, `laporan-saya.js`, `navbar.js`, `script_upload.js`).
6. **Buka frontend** dengan Live Server seperti pada Opsi A.

> Port Live Server (`5500`) sudah diizinkan di pengaturan CORS (`server/config/settings.py`).

### Variabel lingkungan (opsional)

| Nama | Default | Kegunaan |
|---|---|---|
| `DJANGO_SECRET_KEY` | kunci development | Wajib diganti saat deploy |
| `DJANGO_DEBUG` | `True` | Set `False` saat deploy |
| `ADMIN_PASSWORD` | kosong | Password untuk endpoint `/api/v1/admin/...` |

### Menjalankan tes
```bash
cd server
python manage.py test reports -v 2
```

---

## Dokumentasi API

Semua endpoint diawali `/api/v1/`. Endpoint bertanda 🔒 membutuhkan header `Authorization: Token <token>`.

| Method | Endpoint | Keterangan |
|---|---|---|
| POST | `auth/register` | Daftar akun baru |
| POST | `auth/login` | Login, mengembalikan token |
| POST | `auth/logout` 🔒 | Logout (menghapus token) |
| GET/PATCH | `auth/me` 🔒 | Lihat atau ubah data akun yang sedang login |
| GET | `categories` | Daftar kategori barang |
| GET | `locations` | Daftar lokasi |
| GET | `reports` | Daftar laporan aktif. Query: `q`, `type`, `categoryId`, `locationId`, `dateFrom`, `dateTo`, `page` |
| POST | `reports` 🔒 | Buat laporan (multipart, dengan foto) |
| GET | `reports/<id>` | Detail laporan |
| PATCH | `reports/<id>` 🔒 | Edit laporan (hanya pemilik) |
| DELETE | `reports/<id>` 🔒 | Hapus laporan (hanya pemilik) |
| POST | `reports/<id>/return` 🔒 | Tandai laporan selesai |
| GET | `my-reports` 🔒 | Laporan milik sendiri |
| PATCH/DELETE | `admin/reports/<id>` | Moderasi laporan (header `Authorization: Bearer <ADMIN_PASSWORD>`) |

---

## Anggota Kelompok

| Nama | NPM | Peran |
|---|---|---|
| Michael Andrew Wijaya | 2606805922 | Backend: Django, REST API, database, deployment |
| Cut Ghaniya Nasyatha | 2606859036 | Frontend: navbar & footer, beranda (cari, filter, pagination), detail laporan, login, daftar akun, laporan saya |
| M. Januar Adam | 2606748572 | Frontend: buat laporan (upload foto), edit laporan, halaman sukses |
