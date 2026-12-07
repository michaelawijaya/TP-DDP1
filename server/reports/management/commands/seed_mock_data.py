import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.dateparse import parse_date, parse_datetime
from django.utils.text import slugify

from reports.models import Category, Location, Report, User


class Command(BaseCommand):
    help = "Memasukkan data awal dari folder mock-data (categories, locations, reports)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dir",
            type=str,
            default=str(settings.BASE_DIR / "mock-data"),
            help="Path ke direktori mock-data (default: <BASE_DIR>/mock-data)",
        )
        parser.add_argument(
            "--default-password",
            type=str,
            default="password123",
            help="Password default untuk akun mock yang dibuat otomatis",
        )
        parser.add_argument(
            "--default-faculty",
            type=str,
            default="Fasilkom",
            help="Fakultas default karena tidak ada di reports.json lama",
        )

    def _load_json(self, file_path: Path):
        if not file_path.exists():
            self.stdout.write(self.style.WARNING(f"File tidak ditemukan, dilewati: {file_path}"))
            return []
        with file_path.open("r", encoding="utf-8") as f:
            return json.load(f)

    def _parse_iso_date(self, value: str):
        dt = parse_datetime(value)
        if dt:
            return dt.date()
        parsed = parse_date(value)
        if not parsed:
            raise CommandError(f"Format tanggal tidak valid: {value}")
        return parsed

    @transaction.atomic
    def handle(self, *args, **options):
        mock_dir = Path(options["dir"])
        default_password = options["default_password"]
        default_faculty = options["default_faculty"]

        if not mock_dir.exists():
            raise CommandError(f"Direktori tidak ditemukan: {mock_dir}")

        # 1. Seed Categories
        categories_data = self._load_json(mock_dir / "categories.json")
        for item in categories_data:
            Category.objects.update_or_create(
                id=item["id"],
                defaults={"name": item["name"]},
            )
        self.stdout.write(self.style.SUCCESS(f"Categories diproses: {len(categories_data)}"))

        # 2. Seed Locations
        locations_data = self._load_json(mock_dir / "locations.json")
        for item in locations_data:
            Location.objects.update_or_create(
                id=item["id"],
                defaults={"name": item["name"]},
            )
        self.stdout.write(self.style.SUCCESS(f"Locations diproses: {len(locations_data)}"))

        # 3. Seed Reports + Buat Akun User Otomatis
        reports_data = self._load_json(mock_dir / "reports.json")
        created_users = 0

        for item in reports_data:
            reporter_name = item.get("reporterName", "Anonymous")
            contact_method = item.get("contactMethod", "EMAIL")
            contact_value = item.get("contactValue", "unknown@example.com")

            # Buat username deterministik dari nama pelapor (misal: "Muhammad Aulia" -> "muhammad_aulia")
            base_username = slugify(reporter_name).replace("-", "_") or f"user_{item['id']}"

            user, user_created = User.objects.get_or_create(
                username=base_username,
                defaults={
                    "full_name": reporter_name,
                    "faculty": default_faculty,
                    "contact_method": contact_method,
                    "contact_value": contact_value,
                },
            )
            if user_created:
                user.set_password(default_password)
                user.save(update_fields=["password"])
                created_users += 1

            report, _ = Report.objects.update_or_create(
                id=item["id"],
                defaults={
                    "type": item["type"],
                    "item_name": item["itemName"],
                    "description": item["description"],
                    "category_id": item["categoryId"],
                    "location_id": item["locationId"],
                    "location_detail": item.get("locationDetail"),
                    "incident_date": self._parse_iso_date(item["incidentDate"]),
                    "photo": item.get("imagePath") or None,
                    "author": user,
                    "status": item.get("status", "OPEN"),
                    "expires_at": parse_datetime(item["expiresAt"]),
                    # manageTokenHash sengaja diabaikan
                },
            )

            # Pertahankan createdAt dari JSON (karena auto_now_add=True mengabaikan input saat create)
            if item.get("createdAt"):
                created_at = parse_datetime(item["createdAt"])
                if created_at:
                    Report.objects.filter(pk=report.pk).update(created_at=created_at)

        self.stdout.write(
            self.style.SUCCESS(
                f"Selesai! {len(reports_data)} reports diproses, {created_users} akun baru dibuat "
                f"(password default: '{default_password}')."
            )
        )