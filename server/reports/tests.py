import io
import os
import shutil
import tempfile
from datetime import timedelta
from pathlib import Path

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Category, ContactMethod, Location, Report, ReportStatus, ReportType, User

TEST_ADMIN_PASSWORD = "super-secret-admin-pass"


def make_image_file(
    filename="test.jpg",
    img_format="JPEG",
    content_type="image/jpeg",
    size=(50, 50),
    color=(120, 180, 240),
):
    """Membuat file gambar valid di memori menggunakan Pillow."""
    buffer = io.BytesIO()
    image = Image.new("RGB", size, color)
    image.save(buffer, format=img_format)
    buffer.seek(0)
    return SimpleUploadedFile(filename, buffer.read(), content_type=content_type)


class BaseReportAPITestCase(APITestCase):
    """Base class dengan MEDIA_ROOT sementara, ADMIN_PASSWORD uji, dan helper akun."""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.temp_media_dir = tempfile.mkdtemp(prefix="lost_found_test_media_")
        cls._media_override = override_settings(
            MEDIA_ROOT=cls.temp_media_dir,
            ADMIN_PASSWORD=TEST_ADMIN_PASSWORD,
        )
        cls._media_override.enable()

    @classmethod
    def tearDownClass(cls):
        cls._media_override.disable()
        shutil.rmtree(cls.temp_media_dir, ignore_errors=True)
        super().tearDownClass()

    def setUp(self):
        cache.clear()
        self.cat_electronics = Category.objects.create(name="Electronics")
        self.cat_bags = Category.objects.create(name="Bags")
        self.loc_fasilkom = Location.objects.create(name="Gedung Fasilkom")
        self.loc_library = Location.objects.create(name="Library")

        self.user_a = self._create_user(
            username="alice",
            full_name="Alice Wijaya",
            faculty="Fasilkom",
            contact_method=ContactMethod.LINE,
            contact_value="alice_line99",
        )
        self.user_b = self._create_user(
            username="bob",
            full_name="Bob Santoso",
            faculty="FT",
            contact_method=ContactMethod.WHATSAPP,
            contact_value="+62 812-3456-7890",
        )

    def _create_user(
        self,
        username,
        full_name,
        faculty,
        contact_method,
        contact_value,
        password="password123",
    ):
        user = User(
            username=username,
            full_name=full_name,
            faculty=faculty,
            contact_method=contact_method,
            contact_value=contact_value,
        )
        user.set_password(password)
        user.save()
        return user

    def _login_and_get_token(self, username, password="password123"):
        resp = self.client.post(
            "/api/v1/auth/login",
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        return resp.data["token"]

    def _auth_headers(self, token):
        return {"HTTP_AUTHORIZATION": f"Token {token}"}

    def _admin_headers(self, password=TEST_ADMIN_PASSWORD):
        return {"HTTP_AUTHORIZATION": f"Bearer {password}"}


# =========================================================
# 1. AUTH, AKUN & VALIDASI KONTAK
# =========================================================

class AuthAndAccountTests(BaseReportAPITestCase):
    def test_register_success_and_me_profile_flow(self):
        payload = {
            "username": "charlie",
            "password": "password123",
            "fullName": "Charlie Pratama",
            "faculty": "FEB",
            "contactMethod": "EMAIL",
            "contactValue": "charlie@ui.ac.id",
        }
        res = self.client.post("/api/v1/auth/register", payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIn("token", res.data)
        self.assertEqual(res.data["user"]["fullName"], "Charlie Pratama")
        self.assertEqual(res.data["user"]["faculty"], "FEB")

        token = res.data["token"]

        # GET /auth/me dengan token valid
        me_res = self.client.get("/api/v1/auth/me", **self._auth_headers(token))
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["username"], "charlie")

        # PATCH /auth/me ubah metode & detail kontak
        patch_res = self.client.patch(
            "/api/v1/auth/me",
            {"contactMethod": "DISCORD", "contactValue": "charlie.dev_01"},
            format="json",
            **self._auth_headers(token),
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["contactMethod"], "DISCORD")
        self.assertEqual(patch_res.data["contactValue"], "charlie.dev_01")

        # POST /auth/logout menghapus token
        logout_res = self.client.post("/api/v1/auth/logout", **self._auth_headers(token))
        self.assertEqual(logout_res.status_code, status.HTTP_204_NO_CONTENT)

        # Token lama tidak bisa dipakai lagi
        after_logout = self.client.get("/api/v1/auth/me", **self._auth_headers(token))
        self.assertEqual(after_logout.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_auth_me_requires_authentication(self):
        res = self.client.get("/api/v1/auth/me")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_contact_validation_rules_all_methods(self):
        invalid_cases = [
            ("EMAIL", "bukan-email"),
            ("PHONE", "12345"),  # kurang dari 8 digit
            ("WHATSAPP", "+62abc1234567"),  # ada huruf
            ("LINE", "ab"),  # kurang dari 4 karakter
            ("LINE", "invalid space!"),
            ("DISCORD", "user#name!"),  # karakter tidak diizinkan
        ]
        for idx, (method, value) in enumerate(invalid_cases):
            res = self.client.post(
                "/api/v1/auth/register",
                {
                    "username": f"baduser_{idx}",
                    "password": "password123",
                    "fullName": "Bad Contact",
                    "faculty": "FMIPA",
                    "contactMethod": method,
                    "contactValue": value,
                },
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, f"Gagal pada {method}={value}")
            self.assertEqual(res.data["error"], "Validation failed")
            self.assertIn("contactValue", res.data["details"])


# =========================================================
# 2. SUPPORTING ENDPOINTS (CATEGORIES & LOCATIONS)
# =========================================================

class SupportingModelsTests(BaseReportAPITestCase):
    def test_get_categories_and_locations(self):
        cat_res = self.client.get("/api/v1/categories")
        self.assertEqual(cat_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [c["name"] for c in cat_res.data],
            ["Electronics", "Bags"],
        )

        loc_res = self.client.get("/api/v1/locations")
        self.assertEqual(loc_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [l["name"] for l in loc_res.data],
            ["Gedung Fasilkom", "Library"],
        )


# =========================================================
# 3. PUBLIC LIST, FILTERING, PAGINATION & DETAIL
# =========================================================

class PublicReportListAndDetailTests(BaseReportAPITestCase):
    def setUp(self):
        super().setUp()
        today = timezone.localdate()

        self.open_lost = Report.objects.create(
            type=ReportType.LOST,
            item_name="Charger MacBook",
            description="Charger putih 65W",
            category=self.cat_electronics,
            location=self.loc_fasilkom,
            location_detail="A6.07",
            incident_date=today - timedelta(days=2),
            author=self.user_a,
        )
        self.open_found = Report.objects.create(
            type=ReportType.FOUND,
            item_name="Tas Ransel Hitam",
            description="Ada gantungan kucing",
            category=self.cat_bags,
            location=self.loc_library,
            incident_date=today - timedelta(days=1),
            author=self.user_b,
        )
        self.returned_report = Report.objects.create(
            type=ReportType.LOST,
            item_name="Kunci Motor",
            description="Sudah ketemu",
            category=self.cat_electronics,
            location=self.loc_fasilkom,
            incident_date=today - timedelta(days=3),
            author=self.user_a,
            status=ReportStatus.RETURNED,
        )
        self.removed_report = Report.objects.create(
            type=ReportType.FOUND,
            item_name="Spam Post",
            description="Dihapus",
            category=self.cat_bags,
            location=self.loc_library,
            incident_date=today - timedelta(days=3),
            author=self.user_a,
            status=ReportStatus.REMOVED,
        )
        self.expired_report = Report.objects.create(
            type=ReportType.LOST,
            item_name="Payung Lama",
            description="Sudah lewat 30 hari",
            category=self.cat_bags,
            location=self.loc_library,
            incident_date=today - timedelta(days=35),
            author=self.user_a,
            status=ReportStatus.OPEN,
            expires_at=timezone.now() - timedelta(minutes=1),
        )

    def test_public_list_search_by_item_name(self):
        # Pencarian parsial & case-insensitive ("mac" -> "Charger MacBook")
        res = self.client.get("/api/v1/reports", {"q": "mac"})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in res.data["data"]], [self.open_lost.id])

        # Multi-kata acak ("hitam tas" -> "Tas Ransel Hitam")
        res_multi = self.client.get("/api/v1/reports", {"q": "hitam tas"})
        self.assertEqual(res_multi.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in res_multi.data["data"]], [self.open_found.id])

        # Gabung dengan filter lain yang tidak cocok -> hasil kosong
        res_empty = self.client.get("/api/v1/reports", {"q": "macbook", "type": "FOUND"})
        self.assertEqual(res_empty.status_code, status.HTTP_200_OK)
        self.assertEqual(res_empty.data["data"], [])
        self.assertEqual(res_empty.data["pagination"]["total"], 0)

        # Tidak boleh membocorkan laporan RETURNED / REMOVED / EXPIRED meski namanya cocok
        res_hidden = self.client.get("/api/v1/reports", {"q": "Kunci Motor"})
        self.assertEqual(res_hidden.status_code, status.HTTP_200_OK)
        self.assertEqual(res_hidden.data["data"], [])

        # Parameter kosong / hanya spasi diabaikan (tampil semua laporan publik)
        res_blank = self.client.get("/api/v1/reports", {"q": "   "})
        self.assertEqual(res_blank.status_code, status.HTTP_200_OK)
        self.assertEqual(res_blank.data["pagination"]["total"], 2)

    def test_public_list_search_validation_errors(self):
        # Parameter q berulang -> 400
        res_dup = self.client.get("/api/v1/reports?q=mac&q=tas")
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_dup.data["error"], "Validation failed")
        self.assertIn("q", res_dup.data["details"])

        # Lebih dari 100 karakter -> 400
        res_long = self.client.get("/api/v1/reports", {"q": "a" * 101})
        self.assertEqual(res_long.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("q", res_long.data["details"])

    def test_schema_has_no_manage_token_hash(self):
        field_names = {f.name for f in Report._meta.get_fields()}
        self.assertNotIn("manage_token_hash", field_names)
        self.assertNotIn("manageTokenHash", field_names)

    def test_public_list_visibility_sorting_and_hidden_fields(self):
        res = self.client.get("/api/v1/reports")
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        ids = [item["id"] for item in res.data["data"]]
        # Hanya 2 laporan OPEN & belum expired; terbaru (open_found) muncul lebih dulu
        self.assertEqual(ids, [self.open_found.id, self.open_lost.id])
        self.assertEqual(res.data["pagination"]["total"], 2)

        # Pastikan data privat/kontak/status tidak bocor di list endpoint
        first = res.data["data"][0]
        for forbidden in (
            "reporterName",
            "faculty",
            "contactMethod",
            "contactValue",
            "status",
            "expiresAt",
            "manageTokenHash",
        ):
            self.assertNotIn(forbidden, first)

    def test_public_list_filters_and_limit_cap(self):
        today = timezone.localdate()
        res = self.client.get(
            "/api/v1/reports",
            {
                "type": "LOST",
                "categoryId": self.cat_electronics.id,
                "locationId": self.loc_fasilkom.id,
                "dateFrom": (today - timedelta(days=3)).isoformat(),
                "dateTo": (today - timedelta(days=1)).isoformat(),
                "limit": 100,  # Harus di-cap ke 50, bukan ditolak
                "unknownParam": "ignored",
            },
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["data"]), 1)
        self.assertEqual(res.data["data"][0]["id"], self.open_lost.id)
        self.assertEqual(res.data["pagination"]["limit"], 50)

    def test_public_list_invalid_query_parameters(self):
        bad_urls = [
            "/api/v1/reports?type=lost",  # harus uppercase
            "/api/v1/reports?categoryId=1&categoryId=2",  # parameter berulang
            "/api/v1/reports?categoryId=0",  # bukan integer positif
            "/api/v1/reports?page=abc",
            "/api/v1/reports?dateFrom=2026-12-05&dateTo=2026-12-01",  # dateTo < dateFrom
        ]
        for url in bad_urls:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, f"Harusnya 400 untuk {url}")
            self.assertEqual(res.data["error"], "Validation failed")

    def test_public_detail_endpoint_and_is_owner_flag(self):
        # Anonim -> isOwner False, kontak tampil, status/expiresAt tidak tampil
        res = self.client.get(f"/api/v1/reports/{self.open_lost.id}")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["reporterName"], "Alice Wijaya")
        self.assertEqual(res.data["faculty"], "Fasilkom")
        self.assertEqual(res.data["contactMethod"], "LINE")
        self.assertEqual(res.data["contactValue"], "alice_line99")
        self.assertFalse(res.data["isOwner"])
        self.assertNotIn("status", res.data)
        self.assertNotIn("expiresAt", res.data)

        # Login sebagai pemilik (Alice) -> isOwner True
        token_a = self._login_and_get_token("alice")
        res_owner = self.client.get(
            f"/api/v1/reports/{self.open_lost.id}",
            **self._auth_headers(token_a),
        )
        self.assertEqual(res_owner.status_code, status.HTTP_200_OK)
        self.assertTrue(res_owner.data["isOwner"])

        # ID bukan angka positif -> 400
        bad_id = self.client.get("/api/v1/reports/abc")
        self.assertEqual(bad_id.status_code, status.HTTP_400_BAD_REQUEST)

        # Laporan RETURNED, REMOVED, dan EXPIRED -> 404 di endpoint publik
        for hidden in (self.returned_report, self.removed_report, self.expired_report):
            r = self.client.get(f"/api/v1/reports/{hidden.id}")
            self.assertEqual(r.status_code, status.HTTP_404_NOT_FOUND)


# =========================================================
# 4. CREATE REPORT & UPLOAD FOTO (PERSISTENT FILE STORAGE)
# =========================================================

class ReportCreateAndUploadTests(BaseReportAPITestCase):
    def setUp(self):
        super().setUp()
        self.token_a = self._login_and_get_token("alice")
        self.valid_date = (timezone.localdate() - timedelta(days=1)).isoformat()

    def _base_payload(self, **overrides):
        data = {
            "type": "LOST",
            "itemName": "Tumbler Hitam",
            "description": "Corkcicle hitam dengan stiker bintang",
            "categoryId": str(self.cat_electronics.id),
            "locationId": str(self.loc_fasilkom.id),
            "locationDetail": "Lantai 2",
            "incidentDate": self.valid_date,
        }
        data.update(overrides)
        return data

    def test_create_requires_login(self):
        res = self.client.post("/api/v1/reports", self._base_payload(), format="multipart")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_create_with_valid_photo_saves_uuid_file_to_disk(self):
        photo = make_image_file(filename="my_original_secret_name.png", img_format="PNG", content_type="image/png")
        res = self.client.post(
            "/api/v1/reports",
            self._base_payload(photo=photo),
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["status"], "OPEN")
        self.assertTrue(res.data["isOwner"])
        self.assertNotIn("manageToken", res.data)

        report = Report.objects.get(pk=res.data["id"])
        self.assertEqual(report.author_id, self.user_a.id)

        # Nama file asli dibuang dan diganti UUID + ekstensi .png
        self.assertNotIn("my_original_secret_name", report.photo.name)
        self.assertTrue(report.photo.name.endswith(".png"))

        # File benar-benar tersimpan secara persisten di storage (MEDIA_ROOT)
        saved_path = Path(self.temp_media_dir) / report.photo.name
        self.assertTrue(saved_path.exists())

    def test_create_rejects_future_incident_date(self):
        future_date = (timezone.localdate() + timedelta(days=1)).isoformat()
        res = self.client.post(
            "/api/v1/reports",
            self._base_payload(incidentDate=future_date),
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("incidentDate", res.data["details"])

    def test_upload_rejects_oversized_file_with_413(self):
        oversized = SimpleUploadedFile(
            "huge.jpg",
            b"a" * (5 * 1024 * 1024 + 1),
            content_type="image/jpeg",
        )
        res = self.client.post(
            "/api/v1/reports",
            self._base_payload(photo=oversized),
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res.status_code, status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)

    def test_upload_rejects_unsupported_media_types_with_415(self):
        # PDF bukan gambar
        pdf_file = SimpleUploadedFile("doc.pdf", b"%PDF-1.4 dummy", content_type="application/pdf")
        res_pdf = self.client.post(
            "/api/v1/reports",
            self._base_payload(photo=pdf_file),
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res_pdf.status_code, status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)

        # GIF valid secara gambar tetapi tidak diizinkan (hanya JPEG/PNG/WebP)
        gif_file = make_image_file(filename="anim.gif", img_format="GIF", content_type="image/gif")
        res_gif = self.client.post(
            "/api/v1/reports",
            self._base_payload(photo=gif_file),
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res_gif.status_code, status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)

    def test_upload_rejects_corrupted_jpeg_with_400(self):
        corrupted = SimpleUploadedFile("broken.jpg", b"not-valid-jpeg-bytes", content_type="image/jpeg")
        res = self.client.post(
            "/api/v1/reports",
            self._base_payload(photo=corrupted),
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("photo", res.data["details"])


# =========================================================
# 5. OTORISASI PEMILIK, EDIT, RETURN, SOFT DELETE & MY-REPORTS
# =========================================================

class OwnerAuthorizationAndLifecycleTests(BaseReportAPITestCase):
    def setUp(self):
        super().setUp()
        self.token_a = self._login_and_get_token("alice")
        self.token_b = self._login_and_get_token("bob")

        # Alice membuat laporan dengan foto
        res = self.client.post(
            "/api/v1/reports",
            {
                "type": "FOUND",
                "itemName": "Kunci Kos",
                "description": "Gantungan biru",
                "categoryId": str(self.cat_electronics.id),
                "locationId": str(self.loc_library.id),
                "incidentDate": (timezone.localdate() - timedelta(days=1)).isoformat(),
                "photo": make_image_file("old.jpg", "JPEG", "image/jpeg"),
            },
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.report_id = res.data["id"]

    def test_non_owner_gets_403_on_edit_return_and_delete(self):
        patch_res = self.client.patch(
            f"/api/v1/reports/{self.report_id}",
            {"itemName": "Dibajak Bob"},
            format="json",
            **self._auth_headers(self.token_b),
        )
        self.assertEqual(patch_res.status_code, status.HTTP_403_FORBIDDEN)

        return_res = self.client.post(
            f"/api/v1/reports/{self.report_id}/return",
            **self._auth_headers(self.token_b),
        )
        self.assertEqual(return_res.status_code, status.HTTP_403_FORBIDDEN)

        del_res = self.client.delete(
            f"/api/v1/reports/{self.report_id}",
            **self._auth_headers(self.token_b),
        )
        self.assertEqual(del_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_owner_patch_replaces_photo_and_deletes_old_file(self):
        report_before = Report.objects.get(pk=self.report_id)
        old_path = Path(self.temp_media_dir) / report_before.photo.name
        self.assertTrue(old_path.exists())

        res = self.client.patch(
            f"/api/v1/reports/{self.report_id}",
            {
                "itemName": "Kunci Kos (Diperbarui)",
                "photo": make_image_file("new.webp", "WEBP", "image/webp"),
            },
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["itemName"], "Kunci Kos (Diperbarui)")

        report_after = Report.objects.get(pk=self.report_id)
        new_path = Path(self.temp_media_dir) / report_after.photo.name
        self.assertTrue(new_path.exists())
        self.assertFalse(old_path.exists(), "File foto lama harus terhapus saat diganti.")

    def test_owner_mark_returned_blocks_further_edits(self):
        res = self.client.post(
            f"/api/v1/reports/{self.report_id}/return",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["status"], "RETURNED")

        # Tidak boleh diedit setelah status bukan OPEN
        edit_again = self.client.patch(
            f"/api/v1/reports/{self.report_id}",
            {"itemName": "Edit telat"},
            format="json",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(edit_again.status_code, status.HTTP_400_BAD_REQUEST)

    def test_owner_delete_is_soft_delete_and_visible_in_my_reports(self):
        del_res = self.client.delete(
            f"/api/v1/reports/{self.report_id}",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)

        # Baris tetap ada di database dengan status REMOVED
        report = Report.objects.get(pk=self.report_id)
        self.assertEqual(report.status, ReportStatus.REMOVED)

        # Hilang dari detail publik
        pub_res = self.client.get(f"/api/v1/reports/{self.report_id}")
        self.assertEqual(pub_res.status_code, status.HTTP_404_NOT_FOUND)

        # Tetap muncul di /my-reports untuk pemilik
        my_res = self.client.get("/api/v1/my-reports", **self._auth_headers(self.token_a))
        self.assertEqual(my_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(my_res.data), 1)
        self.assertEqual(my_res.data[0]["status"], "REMOVED")


# =========================================================
# 6. ADMIN ENDPOINTS, HARD DELETE & RATE LIMITING
# =========================================================

class AdminEndpointAndThrottleTests(BaseReportAPITestCase):
    def setUp(self):
        super().setUp()
        self.token_a = self._login_and_get_token("alice")
        res = self.client.post(
            "/api/v1/reports",
            {
                "type": "LOST",
                "itemName": "Dompet Kulit",
                "description": "Warna cokelat tua",
                "categoryId": str(self.cat_bags.id),
                "locationId": str(self.loc_fasilkom.id),
                "incidentDate": (timezone.localdate() - timedelta(days=1)).isoformat(),
                "photo": make_image_file("wallet.jpg", "JPEG", "image/jpeg"),
            },
            format="multipart",
            **self._auth_headers(self.token_a),
        )
        self.report_id = res.data["id"]

    def test_admin_auth_rejects_missing_or_wrong_password(self):
        no_auth = self.client.patch(
            f"/api/v1/admin/reports/{self.report_id}",
            {"status": "REMOVED"},
            format="json",
        )
        self.assertEqual(no_auth.status_code, status.HTTP_401_UNAUTHORIZED)

        wrong_auth = self.client.patch(
            f"/api/v1/admin/reports/{self.report_id}",
            {"status": "REMOVED"},
            format="json",
            **self._admin_headers("password-salah"),
        )
        self.assertEqual(wrong_auth.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_admin_can_restore_removed_report_to_open(self):
        # Alice soft-delete laporannya sendiri
        self.client.delete(
            f"/api/v1/reports/{self.report_id}",
            **self._auth_headers(self.token_a),
        )
        self.assertEqual(Report.objects.get(pk=self.report_id).status, ReportStatus.REMOVED)

        # Admin me-restore kembali ke OPEN
        restore_res = self.client.patch(
            f"/api/v1/admin/reports/{self.report_id}",
            {"status": "OPEN"},
            format="json",
            **self._admin_headers(),
        )
        self.assertEqual(restore_res.status_code, status.HTTP_200_OK)
        self.assertEqual(restore_res.data["status"], "OPEN")

        # Kembali muncul di endpoint publik
        pub_res = self.client.get(f"/api/v1/reports/{self.report_id}")
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)

    def test_admin_delete_permanently_removes_db_row_and_photo_file(self):
        report = Report.objects.get(pk=self.report_id)
        photo_path = Path(self.temp_media_dir) / report.photo.name
        self.assertTrue(photo_path.exists())

        del_res = self.client.delete(
            f"/api/v1/admin/reports/{self.report_id}",
            **self._admin_headers(),
        )
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Report.objects.filter(pk=self.report_id).exists())
        self.assertFalse(os.path.exists(photo_path), "File foto harus ikut terhapus permanen.")

    def test_admin_endpoint_rate_limiting_triggers_429(self):
        # Batas di settings.py adalah "10/minute"
        for i in range(10):
            res = self.client.patch(
                f"/api/v1/admin/reports/{self.report_id}",
                {"itemName": f"Edit {i}"},
                format="json",
                **self._admin_headers(),
            )
            self.assertEqual(res.status_code, status.HTTP_200_OK)

        # Request ke-11 dalam menit yang sama harus ditolak dengan 429
        throttled = self.client.patch(
            f"/api/v1/admin/reports/{self.report_id}",
            {"itemName": "Edit ke-11"},
            format="json",
            **self._admin_headers(),
        )
        self.assertEqual(throttled.status_code, status.HTTP_429_TOO_MANY_REQUESTS)