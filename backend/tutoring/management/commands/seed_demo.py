"""python manage.py seed_demo — cuentas y publicaciones de ejemplo, con fechas relativas a hoy.

Personas ficticias. Correos con el prefijo "demo." para no confundirlos con reales.
Se puede correr varias veces: borra y vuelve a crear lo que creó.
"""
from datetime import timedelta

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import Account, AvailabilitySlot, TutorProfile
from catalog.models import Subject
from tutoring import services
from tutoring.models import Post

PEOPLE = [
    ('demo.vrojas', 'Valeria Rojas Peña', 'Ingeniería',
     'Monitora de Programación de Computadores. Explico con ejercicios cortos y mucho papel.', ['Programación', 'Álgebra lineal']),
    ('demo.jcastano', 'Julián Castaño', 'Ciencias',
     'Estudiante de Matemáticas, noveno semestre. Tres semestres como monitor de Cálculo.',
     ['Cálculo diferencial', 'Cálculo integral', 'Álgebra lineal']),
    ('demo.mospina', 'Mariana Ospina', 'Artes', 'Música, énfasis en guitarra.', ['Guitarra']),
    ('demo.smora', 'Sebastián Mora', 'Ciencias', 'Físico en formación. Resolvemos parciales viejos juntos.',
     ['Física mecánica', 'Probabilidad y estadística', 'Ajedrez']),
    ('demo.aquintero', 'Andrés Quintero', 'Ingeniería', None, []),
    ('demo.lbenitez', 'Laura Benítez', 'Ciencias Humanas', None, []),
]


def at(days: int, hour: int, minute: int = 0):
    now = timezone.localtime()
    return (now + timedelta(days=days)).replace(hour=hour, minute=minute, second=0, microsecond=0)


class Command(BaseCommand):
    help = 'Crea datos de ejemplo para probar la plataforma.'

    @transaction.atomic
    def handle(self, *args, **options):
        call_command('loaddata', 'catalog', verbosity=0)
        Account.objects.filter(email__startswith='demo.').delete()
        subject = {s.name: s for s in Subject.objects.all()}
        people = {}
        for user, name, faculty, bio, subjects in PEOPLE:
            email = f'{user}@unal.edu.co'
            a = Account(username=email, email=email, full_name=name, faculty=faculty, data_consent_at=timezone.now())
            a.set_unusable_password()
            a.save()
            people[user] = a
            if bio:
                tp = TutorProfile.objects.create(account=a, bio=bio, active=True)
                tp.subjects.set([subject[s] for s in subjects])
                AvailabilitySlot.objects.bulk_create([
                    AvailabilitySlot(tutor_profile=tp, starts_at=at(1, 14), ends_at=at(1, 18)),
                    AvailabilitySlot(tutor_profile=tp, starts_at=at(3, 8), ends_at=at(3, 12)),
                ])

        def post(author, **data):
            data['subject'] = subject[data['subject']]
            data.setdefault('capacity', 1)
            data.setdefault('place', '')
            return services.create_post(people[author], data)

        p1 = post('demo.aquintero', type='REQUEST', subject='Cálculo integral',
                  title='Integrales por partes antes del segundo parcial',
                  description='Llevo el taller 4 resuelto a medias; necesito ver en qué me equivoco.',
                  modality='IN_PERSON', place='Biblioteca Central, sala grupal 2', price=35000,
                  starts_at=at(2, 15), ends_at=at(2, 17))
        p2 = post('demo.jcastano', type='OFFER', subject='Cálculo diferencial',
                  title='Repaso grupal de límites y derivadas',
                  description='Resolvemos el parcial del semestre pasado paso a paso.',
                  modality='IN_PERSON', place='Edificio 404, salón 205', price=15000, capacity=8,
                  starts_at=at(3, 14), ends_at=at(3, 16))
        post('demo.lbenitez', type='REQUEST', subject='Lectura y escritura académica',
             title='Revisión de un ensayo argumentativo de 5 páginas',
             description='Busco ayuda con la estructura y las citas en APA.',
             modality='VIRTUAL', price=25000, starts_at=at(1, 18), ends_at=at(1, 19, 30))
        post('demo.mospina', type='OFFER', subject='Guitarra',
             title='Guitarra desde cero: acordes abiertos y primer ritmo',
             description='Trae tu guitarra; si no tienes, avísame en el mensaje.',
             modality='IN_PERSON', place='Facultad de Artes, plazoleta del Conservatorio', price=10000, capacity=5,
             starts_at=at(4, 16), ends_at=at(4, 17, 30))
        post('demo.smora', type='OFFER', subject='Física mecánica',
             title='Dinámica: diagramas de cuerpo libre',
             description='Problemas tipo parcial. Cupo pequeño para que todos pasen al tablero.',
             modality='IN_PERSON', place='Edificio 405, salón 112', price=12000, capacity=6,
             starts_at=at(5, 14), ends_at=at(5, 16))

        services.respond(people['demo.jcastano'], p1.pk,
                         'Fui monitor de Integral el semestre pasado. Llevo el taller 4 corregido para comparar.')
        services.respond(people['demo.vrojas'], p1.pk,
                         'Me queda bien la hora. La sustitución trigonométrica la explico con triángulos dibujados.')
        services.respond(people['demo.lbenitez'], p2.pk, '')

        self.stdout.write(self.style.SUCCESS(
            f'Listo: {len(people)} cuentas demo.*@unal.edu.co y {Post.objects.filter(author__email__startswith="demo.").count()} publicaciones.'))
