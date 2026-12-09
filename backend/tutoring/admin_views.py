"""Administración: datos sintéticos de prueba (solo cuentas con is_admin)."""
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsPlatformAdmin

from . import synthetic
from .serializers import SyntheticDataSerializer


class SyntheticData(APIView):
    """GET y PATCH /api/admin/synthetic-data/ {enabled} → estado de las cuentas demo."""
    permission_classes = [IsPlatformAdmin]

    def get(self, request):
        return Response(SyntheticDataSerializer(synthetic.status()).data)

    def patch(self, request):
        s = SyntheticDataSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if s.validated_data['enabled']:
            synthetic.enable()
        else:
            synthetic.disable()
        return Response(SyntheticDataSerializer(synthetic.status()).data)
