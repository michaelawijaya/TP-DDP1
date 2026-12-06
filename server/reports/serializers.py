from django.contrib.auth import authenticate
from django.utils import timezone
from rest_framework import serializers

from .models import Category, ContactMethod, Location, Report, ReportStatus, ReportType, User
from .validators import validate_contact_value, validate_uploaded_photo


# --- Account / Auth Serializers ---

class UserProfileSerializer(serializers.ModelSerializer):
    fullName = serializers.CharField(source="full_name", max_length=100)
    contactMethod = serializers.ChoiceField(
        source="contact_method",
        choices=ContactMethod.choices,
    )
    contactValue = serializers.CharField(source="contact_value", max_length=100)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "fullName",
            "faculty",
            "contactMethod",
            "contactValue",
        ]
        read_only_fields = ["id", "username"]

    def validate(self, attrs):
        method = attrs.get(
            "contact_method",
            self.instance.contact_method if self.instance else None,
        )
        value = attrs.get(
            "contact_value",
            self.instance.contact_value if self.instance else None,
        )
        if method and value is not None:
            validate_contact_value(method, value)
        return attrs


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    fullName = serializers.CharField(source="full_name", max_length=100)
    faculty = serializers.CharField(max_length=100)
    contactMethod = serializers.ChoiceField(
        source="contact_method",
        choices=ContactMethod.choices,
    )
    contactValue = serializers.CharField(source="contact_value", max_length=100)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "password",
            "fullName",
            "faculty",
            "contactMethod",
            "contactValue",
        ]
        read_only_fields = ["id"]

    def validate(self, attrs):
        validate_contact_value(attrs["contact_method"], attrs["contact_value"])
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = authenticate(
            username=attrs.get("username"),
            password=attrs.get("password"),
        )
        if not user:
            raise serializers.ValidationError("Invalid username or password.")
        attrs["user"] = user
        return attrs


# --- Supporting Model Serializers ---

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name"]


class LocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = ["id", "name"]


# --- Report Serializers ---

class ReportListSerializer(serializers.ModelSerializer):
    """Untuk GET /reports (tanpa data pelapor/kontak, status, atau expiresAt)."""

    itemName = serializers.CharField(source="item_name")
    category = CategorySerializer(read_only=True)
    location = LocationSerializer(read_only=True)
    locationDetail = serializers.CharField(source="location_detail", allow_null=True)
    incidentDate = serializers.DateField(source="incident_date")
    imageUrl = serializers.SerializerMethodField()
    createdAt = serializers.DateTimeField(source="created_at")

    class Meta:
        model = Report
        fields = [
            "id",
            "type",
            "itemName",
            "description",
            "category",
            "location",
            "locationDetail",
            "incidentDate",
            "imageUrl",
            "createdAt",
        ]

    def get_imageUrl(self, obj):
        if not obj.photo:
            return None
        if obj.photo.name.startswith(("http://", "https://")):
            return obj.photo.name
        return obj.photo.url


class ReportDetailSerializer(ReportListSerializer):
    """Untuk GET /reports/:id (menyertakan info kontak dari akun pengunggah)."""

    reporterName = serializers.CharField(source="author.full_name", read_only=True)
    faculty = serializers.CharField(source="author.faculty", read_only=True)
    contactMethod = serializers.CharField(source="author.contact_method", read_only=True)
    contactValue = serializers.CharField(source="author.contact_value", read_only=True)
    isOwner = serializers.SerializerMethodField()

    class Meta(ReportListSerializer.Meta):
        fields = ReportListSerializer.Meta.fields + [
            "reporterName",
            "faculty",
            "contactMethod",
            "contactValue",
            "isOwner",
        ]

    def get_isOwner(self, obj):
        request = self.context.get("request")
        if request and request.user and request.user.is_authenticated:
            return obj.author_id == request.user.id
        return False


class OwnerReportSerializer(ReportDetailSerializer):
    """Untuk dashboard laporan milik sendiri dan respons admin (menyertakan status & expiresAt)."""

    expiresAt = serializers.DateTimeField(source="expires_at", read_only=True)

    class Meta(ReportDetailSerializer.Meta):
        fields = ReportDetailSerializer.Meta.fields + ["status", "expiresAt"]


class ReportWriteSerializer(serializers.ModelSerializer):
    """Untuk POST /reports dan PATCH /reports/:id oleh pemilik akun."""

    type = serializers.ChoiceField(choices=ReportType.choices)
    itemName = serializers.CharField(source="item_name", max_length=100)
    description = serializers.CharField(max_length=1000)
    categoryId = serializers.PrimaryKeyRelatedField(
        source="category",
        queryset=Category.objects.all(),
        error_messages={
            "does_not_exist": "Category does not exist.",
            "incorrect_type": "Must be a positive integer.",
        },
    )
    locationId = serializers.PrimaryKeyRelatedField(
        source="location",
        queryset=Location.objects.all(),
        error_messages={
            "does_not_exist": "Location does not exist.",
            "incorrect_type": "Must be a positive integer.",
        },
    )
    locationDetail = serializers.CharField(
        source="location_detail",
        max_length=255,
        required=False,
        allow_null=True,
        allow_blank=True,
    )
    incidentDate = serializers.DateField(source="incident_date", input_formats=["%Y-%m-%d"])
    photo = serializers.FileField(required=False, allow_null=True)

    class Meta:
        model = Report
        fields = [
            "type",
            "itemName",
            "description",
            "categoryId",
            "locationId",
            "locationDetail",
            "incidentDate",
            "photo",
        ]

    def validate_itemName(self, value):
        if not value.strip():
            raise serializers.ValidationError("Item name cannot be empty.")
        return value.strip()

    def validate_description(self, value):
        if not value.strip():
            raise serializers.ValidationError("Description cannot be empty.")
        return value.strip()

    def validate_incidentDate(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Incident date cannot be in the future.")
        return value

    def validate_photo(self, value):
        if value is None:
            return None
        ext = validate_uploaded_photo(value)
        self._detected_photo_ext = ext
        return value

    def create(self, validated_data):
        report = Report(**validated_data)
        if hasattr(self, "_detected_photo_ext"):
            report._photo_ext = self._detected_photo_ext
        report.save()
        return report

    def update(self, instance, validated_data):
        old_photo = instance.photo if "photo" in validated_data else None
        if hasattr(self, "_detected_photo_ext"):
            instance._photo_ext = self._detected_photo_ext

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        # Hapus file lama dari storage jika foto diganti atau dihapus
        if old_photo and old_photo != instance.photo:
            if not old_photo.name.startswith(("http://", "https://")):
                old_photo.delete(save=False)

        return instance


class AdminReportUpdateSerializer(ReportWriteSerializer):
    """Admin boleh mengubah field apa saja termasuk status dan expiresAt."""

    status = serializers.ChoiceField(choices=ReportStatus.choices, required=False)
    expiresAt = serializers.DateTimeField(source="expires_at", required=False)

    class Meta(ReportWriteSerializer.Meta):
        fields = ReportWriteSerializer.Meta.fields + ["status", "expiresAt"]