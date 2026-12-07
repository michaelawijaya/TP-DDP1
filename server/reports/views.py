import math
from datetime import datetime
from typing import Optional

from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .authentication import EnvAdminAuthentication
from .models import Category, Location, Report, ReportStatus, ReportType
from .serializers import (
    AdminReportUpdateSerializer,
    CategorySerializer,
    LocationSerializer,
    LoginSerializer,
    OwnerReportSerializer,
    RegisterSerializer,
    ReportDetailSerializer,
    ReportListSerializer,
    ReportWriteSerializer,
    UserProfileSerializer,
)


def parse_positive_int(raw_value: str, field_name: str = "id") -> int:
    if not raw_value.isdigit() or int(raw_value) < 1:
        raise ValidationError({field_name: "Must be a positive integer."})
    return int(raw_value)


def parse_search_query(request) -> Optional[str]:
    q_values = request.query_params.getlist("q")
    if len(q_values) > 1:
        raise ValidationError({"q": "Repeated query parameters are not supported."})
    if not q_values:
        return None
    cleaned = q_values[0].strip()
    if len(cleaned) > 100:
        raise ValidationError({"q": "Search query must be at most 100 characters."})
    return cleaned or None


def get_report_or_404(report_id: str) -> Report:
    pk = parse_positive_int(report_id, "id")
    try:
        return Report.objects.select_related("category", "location", "author").get(pk=pk)
    except Report.DoesNotExist:
        return None


# ==========================================
# 1. AUTHENTICATION & ACCOUNT ENDPOINTS
# ==========================================

class RegisterView(APIView):
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserProfileSerializer(request.user).data)

    def patch(self, request):
        serializer = UserProfileSerializer(
            request.user,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


# ==========================================
# 2. SUPPORTING ENDPOINTS
# ==========================================

class CategoryListView(APIView):
    def get(self, request):
        categories = Category.objects.all()
        return Response(CategorySerializer(categories, many=True).data)


class LocationListView(APIView):
    def get(self, request):
        locations = Location.objects.all()
        return Response(LocationSerializer(locations, many=True).data)


# ==========================================
# 3. REPORT ENDPOINTS (PUBLIC & OWNER)
# ==========================================

class ReportListCreateView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method == "POST":
            return [permissions.IsAuthenticated()]
        return [permissions.AllowAny()]

    def get(self, request):
        known_params = [
            "q",
            "type",
            "categoryId",
            "locationId",
            "dateFrom",
            "dateTo",
            "page",
            "limit",
        ]
        # Tolak parameter yang diulang (misal: categoryId=1&categoryId=2)
        for param in known_params:
            if len(request.query_params.getlist(param)) > 1:
                raise ValidationError({param: "Repeated query parameters are not supported."})

        q_search = parse_search_query(request)

        filters = {
            "status": ReportStatus.OPEN,
            "expires_at__gt": timezone.now(),
        }

        report_type = request.query_params.get("type")
        if report_type is not None:
            if report_type not in (ReportType.LOST, ReportType.FOUND):
                raise ValidationError({"type": "Must be LOST or FOUND (uppercase)."})
            filters["type"] = report_type

        category_id = request.query_params.get("categoryId")
        if category_id is not None:
            filters["category_id"] = parse_positive_int(category_id, "categoryId")

        location_id = request.query_params.get("locationId")
        if location_id is not None:
            filters["location_id"] = parse_positive_int(location_id, "locationId")

        date_from_raw = request.query_params.get("dateFrom")
        date_to_raw = request.query_params.get("dateTo")
        date_from = None
        date_to = None

        if date_from_raw is not None:
            try:
                date_from = datetime.strptime(date_from_raw, "%Y-%m-%d").date()
            except ValueError:
                raise ValidationError({"dateFrom": "Must be in YYYY-MM-DD format."})
            filters["incident_date__gte"] = date_from

        if date_to_raw is not None:
            try:
                date_to = datetime.strptime(date_to_raw, "%Y-%m-%d").date()
            except ValueError:
                raise ValidationError({"dateTo": "Must be in YYYY-MM-DD format."})
            filters["incident_date__lte"] = date_to

        if date_from and date_to and date_to < date_from:
            raise ValidationError({"dateTo": "dateTo cannot be earlier than dateFrom."})

        page_raw = request.query_params.get("page")
        page = parse_positive_int(page_raw, "page") if page_raw is not None else 1

        limit_raw = request.query_params.get("limit")
        limit = parse_positive_int(limit_raw, "limit") if limit_raw is not None else 20
        limit = min(limit, 50)  # Batas maksimum 50 (tidak ditolak)

        offset = (page - 1) * limit

        with transaction.atomic():
            base_qs = (
                Report.objects.select_related("category", "location")
                .filter(**filters)
            )
            if q_search:
                for term in q_search.split():
                    base_qs = base_qs.filter(item_name__icontains=term)
            base_qs = base_qs.order_by("-created_at", "-id")
            total = base_qs.count()
            reports = list(base_qs[offset : offset + limit])

        total_pages = math.ceil(total / limit) if total > 0 else 0

        return Response(
            {
                "data": ReportListSerializer(reports, many=True).data,
                "pagination": {
                    "page": page,
                    "limit": limit,
                    "total": total,
                    "totalPages": total_pages,
                },
            }
        )

    def post(self, request):
        serializer = ReportWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report = serializer.save(author=request.user)
        return Response(
            OwnerReportSerializer(report, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class MyReportListView(APIView):
    """Menampilkan seluruh laporan milik akun yang sedang login (semua status)."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        q_search = parse_search_query(request)
        reports = (
            Report.objects.select_related("category", "location", "author")
            .filter(author=request.user)
        )
        if q_search:
            for term in q_search.split():
                reports = reports.filter(item_name__icontains=term)
        reports = reports.order_by("-created_at", "-id")
        return Response(
            OwnerReportSerializer(reports, many=True, context={"request": request}).data
        )


class ReportDetailManageView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method in ("PATCH", "DELETE"):
            return [permissions.IsAuthenticated()]
        return [permissions.AllowAny()]

    def get(self, request, report_id):
        report = get_report_or_404(report_id)
        if not report or not report.is_publicly_visible:
            return Response(
                {"error": "Report not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            ReportDetailSerializer(report, context={"request": request}).data
        )

    def patch(self, request, report_id):
        report = get_report_or_404(report_id)
        if not report:
            return Response(
                {"error": "Report not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if report.author_id != request.user.id:
            return Response(
                {"error": "You can only edit reports uploaded by your own account."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if report.status != ReportStatus.OPEN:
            return Response(
                {"error": "Only reports with status OPEN can be edited."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ReportWriteSerializer(report, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(
            OwnerReportSerializer(updated, context={"request": request}).data
        )

    def delete(self, request, report_id):
        report = get_report_or_404(report_id)
        if not report:
            return Response(
                {"error": "Report not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if report.author_id != request.user.id:
            return Response(
                {"error": "You can only delete reports uploaded by your own account."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if report.status != ReportStatus.OPEN:
            return Response(
                {"error": "Only reports with status OPEN can be removed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Soft delete sesuai siklus status (OPEN -> REMOVED, baris tetap di DB)
        report.status = ReportStatus.REMOVED
        report.save(update_fields=["status"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class ReportMarkReturnedView(APIView):
    """Menandai laporan milik sendiri sebagai RETURNED / Claimed."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, report_id):
        report = get_report_or_404(report_id)
        if not report:
            return Response(
                {"error": "Report not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if report.author_id != request.user.id:
            return Response(
                {"error": "You can only update reports uploaded by your own account."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if report.status != ReportStatus.OPEN:
            return Response(
                {"error": "Only reports with status OPEN can be marked as returned."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        report.status = ReportStatus.RETURNED
        report.save(update_fields=["status"])
        return Response(
            OwnerReportSerializer(report, context={"request": request}).data
        )


# ==========================================
# 4. ADMIN ENDPOINTS
# ==========================================

class AdminReportDetailView(APIView):
    authentication_classes = [EnvAdminAuthentication]
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin"
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request, report_id):
        report = get_report_or_404(report_id)
        if not report:
            return Response(
                {"error": "Report not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = AdminReportUpdateSerializer(report, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(
            OwnerReportSerializer(updated, context={"request": request}).data
        )

    def delete(self, request, report_id):
        report = get_report_or_404(report_id)
        if not report:
            return Response(
                {"error": "Report not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if report.photo:
            if not report.photo.name.startswith(("http://", "https://")):
                report.photo.delete(save=False)
        report.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)