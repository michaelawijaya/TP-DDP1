from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler


class PayloadTooLargeError(APIException):
    status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    default_detail = "Photo exceeds the maximum size of 5 MB."


class UnsupportedMediaTypeUploadError(APIException):
    status_code = status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
    default_detail = "Photo must be a JPEG, PNG, or WebP image."


def _flatten_details(data):
    """Menyeragamkan error detail DRF menjadi dict {field: message}."""
    if isinstance(data, dict):
        result = {}
        for key, value in data.items():
            if isinstance(value, list) and value:
                result[key] = str(value[0])
            elif isinstance(value, dict):
                result[key] = _flatten_details(value)
            else:
                result[key] = str(value)
        return result
    return {"non_field_errors": str(data)}


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return Response(
            {"error": "Internal server error"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if isinstance(exc, ValidationError):
        return Response(
            {
                "error": "Validation failed",
                "details": _flatten_details(response.data),
            },
            status=response.status_code,
        )

    message = (
        str(response.data.get("detail"))
        if isinstance(response.data, dict) and "detail" in response.data
        else str(response.data)
    )
    return Response({"error": message}, status=response.status_code)