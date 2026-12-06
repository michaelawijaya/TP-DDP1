from django.urls import path

from .views import (
    AdminReportDetailView,
    CategoryListView,
    LocationListView,
    LoginView,
    LogoutView,
    MeView,
    MyReportListView,
    RegisterView,
    ReportDetailManageView,
    ReportListCreateView,
    ReportMarkReturnedView,
)

urlpatterns = [
    # Auth & Account
    path("auth/register", RegisterView.as_view(), name="auth-register"),
    path("auth/login", LoginView.as_view(), name="auth-login"),
    path("auth/logout", LogoutView.as_view(), name="auth-logout"),
    path("auth/me", MeView.as_view(), name="auth-me"),
    # Supporting lists
    path("categories", CategoryListView.as_view(), name="category-list"),
    path("locations", LocationListView.as_view(), name="location-list"),
    # Reports (public & owner)
    path("reports", ReportListCreateView.as_view(), name="report-list-create"),
    path("my-reports", MyReportListView.as_view(), name="my-report-list"),
    path("reports/<str:report_id>", ReportDetailManageView.as_view(), name="report-detail"),
    path(
        "reports/<str:report_id>/return",
        ReportMarkReturnedView.as_view(),
        name="report-return",
    ),
    # Admin
    path(
        "admin/reports/<str:report_id>",
        AdminReportDetailView.as_view(),
        name="admin-report-detail",
    ),
]