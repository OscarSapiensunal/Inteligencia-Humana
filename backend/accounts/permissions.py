from rest_framework import permissions


class IsPlatformAdmin(permissions.BasePermission):
    """Solo cuentas con `is_admin`. Sin sesión, DRF responde 401; con sesión sin permiso, 403."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_admin)
