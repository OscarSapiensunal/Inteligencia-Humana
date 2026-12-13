"""HU-21 (confirmación de asistencia) y RF-34 (bloqueo por inasistencias repetidas).

Reglas (issue #19):
- Cada parte responde por la otra: el tutor dice si cada aprendiz asistió y el aprendiz dice si el
  tutor asistió. Nadie responde por sí mismo ni por otro aprendiz.
- Se puede responder desde la hora de inicio hasta 48 horas después de la hora de fin.
- Cada respuesta se da una sola vez y no se cambia.
- Si nadie responde no pasa nada: la tutoría se cierra sola como siempre y no cuenta como inasistencia.
- Decir "sí asistió" es también confirmar que la tutoría se hizo (lifecycle.record_confirmation).
- Una inasistencia cuenta cuando alguien dijo "no asistió" y nadie en esa tutoría dijo "sí asistió" de
  esa misma persona. En una clase grupal, un aprendiz no basta para marcar ausente al tutor si otro lo vio.
- RF-34: con 3 inasistencias en los últimos 30 días no se pueden agendar tutorías nuevas (publicar,
  postularse, tomar cupos, pedir ni aceptar) hasta que la más antigua de esas tres cumpla 30 días.
  Lo que ya estaba agendado sigue igual y se puede cancelar.

Frontend: frontend/src/domain/attendance.ts (mismos valores).
"""
from datetime import datetime, timedelta

from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef
from django.utils import timezone
from rest_framework import status

from accounts.models import Account
from config.errors import DomainError

from . import lifecycle
from .models import AttendanceReport, Post, TutoringSession

REPORT_WINDOW_AFTER_END = timedelta(hours=48)
ABSENCE_LIMIT = 3
ABSENCE_PERIOD = timedelta(days=30)

MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre',
          'noviembre', 'diciembre']


def window_closes_at(post: Post) -> datetime:
    """Hasta cuándo se puede responder por la asistencia de esta tutoría."""
    return post.ends_at + REPORT_WINDOW_AFTER_END


def _first_name(account: Account) -> str:
    return (account.full_name or '').split()[0] if (account.full_name or '').split() else 'esa persona'


@transaction.atomic
def report_attendance(actor: Account, session_id: int, attendee_id: int, attended: bool) -> AttendanceReport:
    """`actor` dice si `attendee_id` asistió a la tutoría."""
    session = (TutoringSession.objects.select_for_update().select_related('post')
               .filter(pk=session_id, participants__account=actor).first())
    if session is None:
        raise DomainError('FORBIDDEN', 'No participas en esta tutoría.', status.HTTP_403_FORBIDDEN)
    if session.status == TutoringSession.Status.CANCELLED:
        raise DomainError('STATE', 'Esta tutoría fue cancelada.', status.HTTP_409_CONFLICT)
    people = {p.account_id: p for p in session.participants.select_related('account')}
    me, other = people[actor.pk], people.get(attendee_id)
    if other is None or other.role == me.role:
        raise DomainError('INVALID', 'Solo puedes responder por la otra parte de la tutoría.')
    now = timezone.now()
    if now < session.post.starts_at:
        raise DomainError('TOO_EARLY', 'Podrás responder cuando empiece la tutoría.', status.HTTP_409_CONFLICT)
    if now > window_closes_at(session.post):
        raise DomainError('WINDOW_CLOSED', 'Ya pasó el plazo: se puede responder hasta 48 horas después de la tutoría.',
                          status.HTTP_409_CONFLICT)
    already = DomainError('DUPLICATE', f'Ya respondiste si {_first_name(other.account)} asistió.',
                          status.HTTP_409_CONFLICT)
    if AttendanceReport.objects.filter(session=session, reporter=actor, attendee_id=attendee_id).exists():
        raise already
    try:
        with transaction.atomic():
            report = AttendanceReport.objects.create(session=session, reporter=actor, attendee_id=attendee_id,
                                                     attended=attended)
    except IntegrityError:  # dos envíos casi al mismo tiempo: el segundo choca con la restricción única
        raise already from None
    if attended and session.status == TutoringSession.Status.SCHEDULED:
        lifecycle.record_confirmation(session, me)
    return report


def was_absent(session_id: int, account_id: int) -> bool:
    """En esta tutoría alguien dijo que la persona no asistió y nadie dijo que sí."""
    about = AttendanceReport.objects.filter(session_id=session_id, attendee_id=account_id)
    return about.filter(attended=False).exists() and not about.filter(attended=True).exists()


def absence_starts(account_id: int, since: datetime) -> list[datetime]:
    """Inicio de cada tutoría desde `since` en la que la persona cuenta como ausente, de la más reciente a la más antigua."""
    someone_saw_them = AttendanceReport.objects.filter(session=OuterRef('session'), attendee_id=account_id,
                                                       attended=True)
    rows = (AttendanceReport.objects
            .filter(attendee_id=account_id, attended=False, session__post__starts_at__gte=since)
            .exclude(Exists(someone_saw_them))
            .values_list('session_id', 'session__post__starts_at')
            .distinct()
            .order_by('-session__post__starts_at'))
    return [starts_at for _, starts_at in rows]


def standing(account_id: int, now: datetime | None = None) -> dict:
    """Inasistencias recientes y, si aplica, hasta cuándo no puede agendar tutorías nuevas."""
    now = now or timezone.now()
    starts = absence_starts(account_id, now - ABSENCE_PERIOD)
    # El bloqueo dura mientras haya ABSENCE_LIMIT dentro del periodo: termina cuando sale la más antigua de ellas.
    blocked_until = starts[ABSENCE_LIMIT - 1] + ABSENCE_PERIOD if len(starts) >= ABSENCE_LIMIT else None
    return {'absences': len(starts), 'limit': ABSENCE_LIMIT, 'period_days': ABSENCE_PERIOD.days,
            'blocked_until': blocked_until}


def _day_and_hour(dt: datetime) -> str:
    dt = timezone.localtime(dt)
    clock = f"{(dt.hour % 12) or 12}:{dt.minute:02d} {'a. m.' if dt.hour < 12 else 'p. m.'}"
    return f'{dt.day} de {MONTHS[dt.month - 1]} a las {clock}'


def schedule_blocker(account: Account, who: str = 'Tú') -> DomainError | None:
    """RF-34: por qué esta persona no puede agendar tutorías nuevas ahora, o None si puede.

    `who` distinto de 'Tú' es la otra parte (p. ej. el tutor que se eligió): a ella no se le cuentan
    las inasistencias de nadie, solo que esa persona no puede agendar por ahora.
    """
    until = standing(account.pk)['blocked_until']
    if until is None:
        return None
    if who != 'Tú':
        return DomainError('ABSENCE_BLOCK', f'{who} no puede agendar tutorías nuevas por ahora. Elige a otra persona.',
                           status.HTTP_409_CONFLICT)
    return DomainError(
        'ABSENCE_BLOCK',
        f'Tienes {ABSENCE_LIMIT} inasistencias en los últimos {ABSENCE_PERIOD.days} días. '
        f'Podrás agendar tutorías nuevas desde el {_day_and_hour(until)}.',
        status.HTTP_403_FORBIDDEN,
    )


def assert_can_schedule(account: Account, who: str = 'Tú') -> None:
    error = schedule_blocker(account, who)
    if error:
        raise error


def reports_by_session(session_ids) -> dict[int, list[AttendanceReport]]:
    """Registros de varias tutorías en una consulta (para la agenda)."""
    out: dict[int, list[AttendanceReport]] = {}
    for r in AttendanceReport.objects.filter(session_id__in=list(session_ids)):
        out.setdefault(r.session_id, []).append(r)
    return out

