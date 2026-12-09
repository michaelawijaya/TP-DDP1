import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import EmailValidator
from PIL import Image, UnidentifiedImageError
from rest_framework.exceptions import ValidationError

from .exceptions import PayloadTooLargeError, UnsupportedMediaTypeUploadError
from .models import ContactMethod

MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_IMAGE_FORMATS = {
    "JPEG": "jpg",
    "PNG": "png",
    "WEBP": "webp",
}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}

PHONE_REGEX = re.compile(r"^\+?\d{8,15}$")
LINE_REGEX = re.compile(r"^[A-Za-z0-9._-]{4,20}$")
DISCORD_REGEX = re.compile(r"^[A-Za-z0-9._]{1,32}$")
email_validator = EmailValidator()


def validate_contact_value(contact_method: str, contact_value: str):
    if not contact_value or not contact_value.strip():
        raise ValidationError({"contactValue": "Contact value cannot be empty."})

    value = contact_value.strip()

    if contact_method == ContactMethod.EMAIL:
        try:
            email_validator(value)
        except DjangoValidationError:
            raise ValidationError({"contactValue": "Must be a valid email address."})

    elif contact_method in (ContactMethod.PHONE, ContactMethod.WHATSAPP):
        cleaned = re.sub(r"[\s-]+", "", value)
        if not PHONE_REGEX.match(cleaned):
            raise ValidationError(
                {
                    "contactValue": (
                        "Must contain an optional leading '+' followed by 8 to 15 digits."
                    )
                }
            )

    elif contact_method == ContactMethod.LINE:
        if not LINE_REGEX.match(value):
            raise ValidationError(
                {
                    "contactValue": (
                        "LINE ID must be 4-20 characters using letters, digits, '.', '-', or '_'."
                    )
                }
            )

    elif contact_method == ContactMethod.DISCORD:
        if not DISCORD_REGEX.match(value):
            raise ValidationError(
                {
                    "contactValue": (
                        "Discord username must be 1-32 characters using letters, digits, '.', or '_'."
                    )
                }
            )


def validate_uploaded_photo(uploaded_file):
    """
    Validasi ukuran (413), tipe file (415), dan integritas gambar (400).
    Mengembalikan ekstensi resmi hasil deteksi Pillow.
    """
    if uploaded_file.size > MAX_PHOTO_SIZE_BYTES:
        raise PayloadTooLargeError()

    try:
        img = Image.open(uploaded_file)
        img_format = img.format
        img.verify()
    except UnidentifiedImageError:
        content_type = getattr(uploaded_file, "content_type", "")
        if content_type not in ALLOWED_MIME_TYPES:
            raise UnsupportedMediaTypeUploadError()
        raise ValidationError({"photo": "Unreadable or corrupted image file."})
    except Exception:
        raise ValidationError({"photo": "Unreadable or corrupted image file."})
    finally:
        uploaded_file.seek(0)

    if img_format not in ALLOWED_IMAGE_FORMATS:
        raise UnsupportedMediaTypeUploadError()

    return ALLOWED_IMAGE_FORMATS[img_format]