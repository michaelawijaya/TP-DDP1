import hmac

from django.conf import settings
from django.contrib.auth.models import AnonymousUser
from rest_framework import authentication
from rest_framework.exceptions import AuthenticationFailed


class EnvAdminAuthentication(authentication.BaseAuthentication):
    """
    Autentikasi endpoint admin melalui header `Authorization: Bearer <ADMIN_PASSWORD>`
    menggunakan constant-time comparison (hmac.compare_digest).
    """

    def authenticate(self, request):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            raise AuthenticationFailed("Missing or invalid admin credentials.")

        provided_token = auth_header[len("Bearer ") :].strip()
        expected_password = settings.ADMIN_PASSWORD

        if not expected_password or not hmac.compare_digest(
            provided_token.encode("utf-8"),
            expected_password.encode("utf-8"),
        ):
            raise AuthenticationFailed("Invalid admin password.")

        return (AnonymousUser(), "admin")

    def authenticate_header(self, request):
        return "Bearer"