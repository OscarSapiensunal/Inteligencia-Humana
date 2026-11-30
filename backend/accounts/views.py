from datetime import datetime, time

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from config.errors import DomainError

from . import services
from .models import Account, AvailabilitySlot, TutorProfile
from .serializers import (
    AccountSerializer, SignUpSerializer, TutorCardSerializer, TutorProfileSerializer,
)


class GoogleSignIn(APIView):
    """POST /auth/google/ {credential} → tokens o datos para completar el registro."""
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email, name = services.verify_google_credential(request.data.get('credential', ''))
        return Response(services.start_sign_in(email, name))


class EmailSignIn(APIView):
    """POST /auth/email/ {email}. Solo en desarrollo: no verifica que el correo sea tuyo."""
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        if not settings.ALLOW_EMAIL_LOGIN:
            raise DomainError('DISABLED', 'El ingreso por correo está desactivado.', status.HTTP_404_NOT_FOUND)
        return Response(services.start_sign_in(request.data.get('email', '')))


class Register(APIView):
    """POST /accounts/register/ → crea la cuenta con consentimiento (HU-01)."""
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        s = SignUpSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        account = services.complete_sign_up(
            sign_up_token=s.validated_data['sign_up_token'],
            full_name=s.validated_data['full_name'],
            faculty=s.validated_data.get('faculty'),
            interest_categories=s.validated_data.get('interest_category_ids'),
            consent=s.validated_data['consent'],
        )
        return Response(services.tokens_for(account), status=status.HTTP_201_CREATED)


class Me(generics.RetrieveUpdateAPIView):
    """GET y PATCH /accounts/me/ (HU-02 y cambio de rol activo)."""
    serializer_class = AccountSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ['get', 'patch']

    def get_object(self):
        return self.request.user


class MyTutorProfile(APIView):
    """PUT /accounts/me/tutor-profile/ — materias, presentación y disponibilidad (HU-03, 04, 05)."""
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def put(self, request):
        s = TutorProfileSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = s.validated_data
        profile, _ = TutorProfile.objects.get_or_create(account=request.user)
        profile.bio = data.get('bio', '')
        profile.active = data['active']
        profile.save()
        profile.subjects.set(data['subjects'])
        profile.availability.all().delete()
        AvailabilitySlot.objects.bulk_create(
            AvailabilitySlot(tutor_profile=profile, **slot) for slot in data['availability'])
        if not profile.active and request.user.active_role == Account.Role.TUTOR:
            request.user.active_role = Account.Role.LEARNER
            request.user.save(update_fields=['active_role'])
        return Response(AccountSerializer(request.user).data)


class PublicAccount(generics.RetrieveAPIView):
    """GET /accounts/<id>/ — perfil público, con su perfil de tutor si lo tiene (HU-07)."""
    serializer_class = TutorCardSerializer
    permission_classes = [permissions.AllowAny]
    queryset = Account.objects.filter(is_active=True)


class TutorSearch(generics.ListAPIView):
    """GET /tutors/?subject_id=&text=&date=yyyy-mm-dd (HU-06)."""
    serializer_class = TutorCardSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = (Account.objects.filter(is_active=True, tutor_profile__active=True)
              .select_related('tutor_profile')
              .prefetch_related('tutor_profile__subjects', 'tutor_profile__availability'))
        p = self.request.query_params
        if p.get('subject_id'):
            qs = qs.filter(tutor_profile__subjects__id=p['subject_id'])
        for word in p.get('text', '').split():
            qs = qs.filter(Q(full_name__icontains=word) | Q(tutor_profile__bio__icontains=word)
                           | Q(tutor_profile__subjects__name__icontains=word))
        if p.get('date'):
            day = datetime.strptime(p['date'], '%Y-%m-%d').date()
            tz = timezone.get_current_timezone()
            start = datetime.combine(day, time.min, tz)
            end = datetime.combine(day, time.max, tz)
            qs = qs.filter(tutor_profile__availability__starts_at__lte=end,
                           tutor_profile__availability__ends_at__gte=start)
        return qs.distinct().order_by('full_name')


def get_tutor(account_id) -> Account:
    tutor = get_object_or_404(Account, pk=account_id, is_active=True)
    if not tutor.is_active_tutor:
        raise DomainError('NOT_TUTOR', 'Esa persona no tiene un perfil de tutor activo.')
    return tutor
