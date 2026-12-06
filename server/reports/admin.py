from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Category, Location, Report, User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        (
            "Informasi Kampus & Kontak",
            {"fields": ("full_name", "faculty", "contact_method", "contact_value")},
        ),
    )
    list_display = ("username", "full_name", "faculty", "contact_method", "contact_value")


admin.site.register(Category)
admin.site.register(Location)
admin.site.register(Report)