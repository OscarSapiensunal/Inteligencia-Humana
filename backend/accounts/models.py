from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models

from catalog.models import Category, Subject

# Teléfono opcional: dígitos con prefijo + opcional, espacios, guiones o paréntesis.
PHONE_VALIDATOR = RegexValidator(
    regex=r'^\+?[0-9 ()-]{7,20}$',
    message='Escribe un teléfono válido, con 7 a 20 caracteres (dígitos, espacios, guiones o paréntesis).',
)


class Account(AbstractUser):
    """Cuenta institucional. Una por estudiante, aunque también sea tutor (BR-01).

    Se reutiliza el usuario de Django para tener admin, permisos y JWT gratis.
    `username` guarda el mismo correo; no hay contraseña propia (se entra con Google).
    """

    class Role(models.TextChoices):
        LEARNER = 'LEARNER', 'Aprendo'
        TUTOR = 'TUTOR', 'Enseño'

    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=120)
    faculty = models.CharField(max_length=80, blank=True)
    program = models.CharField(max_length=120, blank=True, help_text='Programa académico, p. ej. Ingeniería de Sistemas.')
    semester = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(20)],
        help_text='Semestre que cursa, de 1 a 20. Vacío si no lo indica.')
    # Privado: solo lo ve la propia persona y, en tutorías programadas, la contraparte.
    phone = models.CharField(max_length=30, blank=True, validators=[PHONE_VALIDATOR])
    active_role = models.CharField(max_length=7, choices=Role.choices, default=Role.LEARNER)
    interest_categories = models.ManyToManyField(Category, blank=True)
    data_consent_at = models.DateTimeField(null=True, blank=True)  # Ley 1581 de 2012
    is_admin = models.BooleanField(default=False, help_text='Puede activar datos sintéticos y otras tareas de administración.')

    class Meta:
        verbose_name = 'cuenta'

    def __str__(self):
        return f'{self.full_name} <{self.email}>'

    @property
    def is_active_tutor(self) -> bool:
        profile = getattr(self, 'tutor_profile', None)
        return bool(profile and profile.active)


class TutorProfile(models.Model):
    """Se activa sobre la misma cuenta (BR-02)."""
    account = models.OneToOneField(Account, on_delete=models.CASCADE, related_name='tutor_profile')
    bio = models.TextField(max_length=600, blank=True)
    active = models.BooleanField(default=False)
    subjects = models.ManyToManyField(Subject, blank=True, related_name='tutors')

    class Meta:
        verbose_name = 'perfil de tutor'
        verbose_name_plural = 'perfiles de tutor'

    def __str__(self):
        return f'Tutor: {self.account.full_name}'


class AvailabilitySlot(models.Model):
    """Franja en la que el tutor puede dar tutorías (HU-05)."""
    tutor_profile = models.ForeignKey(TutorProfile, on_delete=models.CASCADE, related_name='availability')
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()

    class Meta:
        verbose_name = 'franja de disponibilidad'
        verbose_name_plural = 'franjas de disponibilidad'
        ordering = ['starts_at']
        constraints = [
            models.CheckConstraint(condition=models.Q(ends_at__gt=models.F('starts_at')), name='slot_end_after_start'),
        ]
