import uuid
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class ReportType(models.TextChoices):
    LOST = "LOST", "Lost"
    FOUND = "FOUND", "Found"


class ContactMethod(models.TextChoices):
    LINE = "LINE", "LINE"
    PHONE = "PHONE", "Phone"
    WHATSAPP = "WHATSAPP", "WhatsApp"
    EMAIL = "EMAIL", "Email"
    DISCORD = "DISCORD", "Discord"


class ReportStatus(models.TextChoices):
    OPEN = "OPEN", "Open"
    RETURNED = "RETURNED", "Returned"
    EXPIRED = "EXPIRED", "Expired"
    REMOVED = "REMOVED", "Removed"


class User(AbstractUser):
    """Custom account model dengan Nama, Fakultas, Jenis Kontak, dan Detail Kontak."""

    full_name = models.CharField(max_length=100)
    faculty = models.CharField(max_length=100)
    contact_method = models.CharField(
        max_length=20,
        choices=ContactMethod.choices,
        default=ContactMethod.EMAIL,
    )
    contact_value = models.CharField(max_length=100)

    REQUIRED_FIELDS = ["full_name", "faculty", "contact_method", "contact_value"]

    def __str__(self):
        return f"{self.username} ({self.full_name})"


class Category(models.Model):
    name = models.CharField(max_length=100, unique=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name


class Location(models.Model):
    name = models.CharField(max_length=100, unique=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name


def default_expires_at():
    return timezone.now() + timedelta(days=30)


def report_image_upload_to(instance, filename):
    # Mengabaikan nama file asli; gunakan UUID acak + ekstensi hasil deteksi Pillow
    ext = getattr(instance, "_photo_ext", None)
    if not ext and "." in filename:
        ext = filename.rsplit(".", 1)[-1].lower()
    ext = ext or "jpg"
    return f"{uuid.uuid4().hex}.{ext}"


class Report(models.Model):
    type = models.CharField(max_length=10, choices=ReportType.choices)
    item_name = models.CharField(max_length=100)
    description = models.TextField(max_length=1000)
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="reports",
    )
    location = models.ForeignKey(
        Location,
        on_delete=models.PROTECT,
        related_name="reports",
    )
    location_detail = models.CharField(max_length=255, null=True, blank=True)
    incident_date = models.DateField()
    photo = models.ImageField(
        upload_to=report_image_upload_to,
        max_length=500,
        null=True,
        blank=True,
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="reports",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=10,
        choices=ReportStatus.choices,
        default=ReportStatus.OPEN,
    )
    expires_at = models.DateTimeField(default=default_expires_at)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["status", "expires_at"]),
        ]

    @property
    def is_publicly_visible(self):
        return self.status == ReportStatus.OPEN and self.expires_at > timezone.now()

    def __str__(self):
        return f"[{self.type}] {self.item_name} (#{self.id})"