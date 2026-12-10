"""python manage.py seed_demo — cuentas y publicaciones de ejemplo, con fechas relativas a hoy.

Personas ficticias. Correos con el prefijo "demo." para no confundirlos con reales.
Se puede correr varias veces: borra y vuelve a crear lo que creó.

Valeria Rojas Peña (demo.vrojas) es el perfil de referencia y tiene todas las funciones, igual que
Camilo: tutora activa con materias y disponibilidad, dos tutorías realizadas y una programada como
tutora, una oferta abierta a futuro, una tutoría programada como aprendiz, una postulación suya
pendiente, una postulación recibida pendiente en una solicitud suya y una solicitud directa pendiente
recibida.

Si existe la cuenta real clagosm@unal.edu.co (Camilo), también la enriquece para mostrar todas las
funciones: perfil de tutor, oferta abierta, tutorías realizadas y programada, postulaciones y
solicitudes directas. Nunca la crea. Correr de nuevo reemplaza solo lo sembrado.
"""
from datetime import timedelta

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import Account, AvailabilitySlot, TutorProfile
from catalog.models import Category, Subject
from tutoring import services, synthetic
from tutoring.models import Post, PostResponse, SessionParticipant, TutoringSession

# Perfil de Camilo (cuenta real). Solo se aplica si su cuenta existe; no la crea.
CAMILO_NAME = 'Camilo Alejandro Lagos Malaver'
CAMILO_FACULTY = 'Ingeniería'
CAMILO_PROGRAM = 'Ingeniería de Sistemas y Computación'
CAMILO_SEMESTER = 8
CAMILO_INTERESTS = ['Académico', 'Deportivo']
CAMILO_SUBJECTS = ['Programación', 'Cálculo diferencial', 'Cálculo integral', 'Álgebra lineal']
CAMILO_BIO = (
    'Estudiante de Ingeniería en la Nacional y tutor de Programación y de Cálculo. Cada sesión empieza '
    'con un ejercicio corto que resuelves tú, con el código a la vista. Luego revisamos los errores más '
    'comunes del tema y practicamos un problema parecido al de tu próxima evaluación. Si traes tus '
    'intentos, aunque estén mal, avanzamos más rápido.'
)
# Días desde hoy, hora inicio y hora fin.
CAMILO_AVAILABILITY = [(1, 9, 13), (4, 8, 12), (6, 15, 18), (9, 9, 12)]

PEOPLE = [
    ('demo.vrojas', 'Valeria Rojas Peña', 'Ingeniería',
     'Monitora de Programación de Computadores y de Álgebra lineal. Explico con ejercicios cortos, '
     'mucho papel y ejemplos de la vida diaria. Me gusta que cada sesión termine con un problema '
     'resuelto por quien aprende, no por mí. Antes de cada tutoría pido que traigan el taller con '
     'los intentos, aunque estén mal: de ahí sale lo que hay que repasar.',
     ['Programación', 'Álgebra lineal', 'Cálculo diferencial']),
    ('demo.jcastano', 'Julián Castaño', 'Ciencias',
     'Estudiante de Matemáticas, noveno semestre. Tres semestres como monitor de Cálculo.',
     ['Cálculo diferencial', 'Cálculo integral', 'Álgebra lineal']),
    ('demo.mospina', 'Mariana Ospina', 'Artes', 'Música, énfasis en guitarra.', ['Guitarra']),
    ('demo.smora', 'Sebastián Mora', 'Ciencias', 'Físico en formación. Resolvemos parciales viejos juntos.',
     ['Física mecánica', 'Probabilidad y estadística', 'Ajedrez']),
    ('demo.aquintero', 'Andrés Quintero', 'Ingeniería', None, []),
    ('demo.lbenitez', 'Laura Benítez', 'Ciencias Humanas', None, []),
]

# Programa y semestre de las cuentas demo que los tienen. Ninguna cuenta demo tiene teléfono.
ACADEMIC = {'demo.vrojas': ('Ingeniería de Sistemas y Computación', 6)}

# Franjas de disponibilidad: (días desde hoy, hora inicio, hora fin). Por defecto, dos días.
DEFAULT_AVAILABILITY = [(1, 14, 18), (3, 8, 12)]
AVAILABILITY = {'demo.vrojas': [(1, 14, 18), (3, 8, 12), (6, 14, 17)]}

INTERESTS = {'demo.vrojas': ['Académico', 'Deportivo']}


def at(days: int, hour: int, minute: int = 0):
    now = timezone.localtime()
    return (now + timedelta(days=days)).replace(hour=hour, minute=minute, second=0, microsecond=0)


def record_past_session(post: Post, tutor: Account, learners: list[Account], message: str) -> None:
    """Tutoría ya realizada. Se escribe directo porque los servicios solo agendan fechas futuras."""
    session = TutoringSession.objects.create(post=post, place_or_link=post.place,
                                             status=TutoringSession.Status.COMPLETED)
    SessionParticipant.objects.create(session=session, account=tutor, role=SessionParticipant.Role.TUTOR)
    for learner in learners:
        PostResponse.objects.create(post=post, responder=learner, message=message,
                                    status=PostResponse.Status.ACCEPTED,
                                    responded_at=post.starts_at - timedelta(days=1))
        SessionParticipant.objects.create(session=session, account=learner,
                                          role=SessionParticipant.Role.LEARNER)
    post.status = Post.Status.FULL
    post.save(update_fields=['status'])


class Command(BaseCommand):
    help = 'Crea datos de ejemplo para probar la plataforma.'

    @transaction.atomic
    def handle(self, *args, **options):
        call_command('loaddata', 'catalog', verbosity=0)
        synthetic.disable()
        subject = {s.name: s for s in Subject.objects.all()}
        people = {}
        for user, name, faculty, bio, subjects in PEOPLE:
            email = f'{user}@unal.edu.co'
            program, semester = ACADEMIC.get(user, ('', None))
            a = Account(username=email, email=email, full_name=name, faculty=faculty, program=program,
                        semester=semester, data_consent_at=timezone.now())
            a.set_unusable_password()
            a.save()
            people[user] = a
            if INTERESTS.get(user):
                a.interest_categories.set(Category.objects.filter(name__in=INTERESTS[user]))
            if bio:
                tp = TutorProfile.objects.create(account=a, bio=bio, active=True)
                tp.subjects.set([subject[s] for s in subjects])
                AvailabilitySlot.objects.bulk_create(
                    AvailabilitySlot(tutor_profile=tp, starts_at=at(d, h1), ends_at=at(d, h2))
                    for d, h1, h2 in AVAILABILITY.get(user, DEFAULT_AVAILABILITY))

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
        p4 = post('demo.smora', type='OFFER', subject='Física mecánica',
             title='Dinámica: diagramas de cuerpo libre',
             description='Problemas tipo parcial. Cupo pequeño para que todos pasen al tablero.',
             modality='IN_PERSON', place='Edificio 405, salón 112', price=12000, capacity=6,
             starts_at=at(5, 14), ends_at=at(5, 16))

        services.respond(people['demo.jcastano'], p1.pk,
                         'Fui monitor de Integral el semestre pasado. Llevo el taller 4 corregido para comparar.')
        services.respond(people['demo.vrojas'], p1.pk,
                         'Me queda bien la hora. La sustitución trigonométrica la explico con triángulos dibujados.')
        services.respond(people['demo.lbenitez'], p2.pk, '')

        self.seed_valeria(people, subject, p2)
        self.seed_camilo(people, subject, p1, p4)

        self.stdout.write(self.style.SUCCESS(
            f'Listo: {len(people)} cuentas demo.*@unal.edu.co y '
            f'{Post.objects.filter(author__email__startswith="demo.").count()} publicaciones.'))

    def seed_valeria(self, people: dict[str, Account], subject: dict[str, Subject], p2: Post) -> None:
        valeria = people['demo.vrojas']

        # Dos tutorías realizadas (publicaciones pasadas con sus aprendices).
        past_a = Post.objects.create(
            author=valeria, type=Post.Type.OFFER, subject=subject['Programación'],
            title='Taller: funciones y listas en Python', description='Ejercicios de la guía 2, en parejas.',
            modality=Post.Modality.IN_PERSON, place='Edificio 404, sala de cómputo 3', price=15000, capacity=2,
            starts_at=at(-12, 10), ends_at=at(-12, 12), status=Post.Status.OPEN)
        record_past_session(past_a, valeria, [people['demo.aquintero'], people['demo.lbenitez']],
                            'Llevo la guía 2 hecha; quiero revisar las listas anidadas.')
        past_b = Post.objects.create(
            author=valeria, type=Post.Type.OFFER, subject=subject['Álgebra lineal'],
            title='Matrices y sistemas de ecuaciones: repaso', description='Eliminación gaussiana con ejemplos.',
            modality=Post.Modality.VIRTUAL, place='', price=12000, capacity=1,
            starts_at=at(-5, 15), ends_at=at(-5, 16, 30), status=Post.Status.OPEN)
        record_past_session(past_b, valeria, [people['demo.smora']],
                            'Me sirve repasar la reducción por filas antes del parcial.')

        # Tutoría programada: Andrés le pidió una solicitud directa y Valeria la aceptó (HU-08, HU-10).
        direct = services.create_direct_request(people['demo.aquintero'], valeria, {
            'subject': subject['Cálculo diferencial'],
            'title': 'Límites y derivadas: ejercicios del parcial',
            'description': 'Quiero practicar regla de la cadena con los ejercicios del parcial anterior.',
            'modality': 'VIRTUAL', 'place': '', 'price': 20000,
            'starts_at': at(1, 15), 'ends_at': at(1, 16),
        })
        services.answer_direct_request(valeria, direct.pk, True)

        # Oferta abierta a futuro, sin inscritos: aparece en la cartelera y no agenda nada.
        services.create_post(valeria, {
            'type': Post.Type.OFFER, 'subject': subject['Programación'],
            'title': 'Programación para principiantes: primer programa en Python',
            'description': 'Variables, condicionales y ciclos con ejercicios cortos. No necesitas experiencia.',
            'modality': Post.Modality.IN_PERSON, 'place': 'Edificio 404, sala de cómputo 3', 'price': 12000,
            'capacity': 6, 'starts_at': at(3, 9), 'ends_at': at(3, 11),
        })

        # Experiencia como aprendiz: Valeria se inscribe a la oferta de Julián (se agenda al instante).
        services.respond(valeria, p2.pk, 'Llevo el parcial del semestre pasado; quiero comparar mis pasos con los tuyos.')

        # Solicitud abierta propia con una postulación pendiente de un tutor demo. Una oferta
        # confirmaría al instante, así que la pendiente recibida va en una solicitud.
        request = services.create_post(valeria, {
            'type': Post.Type.REQUEST, 'subject': subject['Cálculo integral'],
            'title': 'Integrales impropias: criterios de convergencia',
            'description': 'Quiero saber cuándo una integral impropia converge antes de usarla en el parcial.',
            'modality': Post.Modality.VIRTUAL, 'place': '', 'price': 25000, 'capacity': 1,
            'starts_at': at(8, 16), 'ends_at': at(8, 18),
        })
        services.respond(people['demo.jcastano'], request.pk,
                         'Tengo ejercicios de criterios de comparación con solución paso a paso.')

        # Solicitud directa pendiente recibida: Laura le pide a Valeria un tema de su materia.
        services.create_direct_request(people['demo.lbenitez'], valeria, {
            'subject': subject['Programación'], 'title': 'Funciones en Python: ejercicios del taller',
            'description': 'Quiero practicar funciones con retorno antes de la práctica.',
            'modality': 'VIRTUAL', 'place': '', 'price': 15000,
            'starts_at': at(6, 15), 'ends_at': at(6, 16),
        })

    def seed_camilo(self, people: dict[str, Account], subject: dict[str, Subject], p1: Post, p4: Post) -> None:
        """Enriquece la cuenta real de Camilo (clagosm@unal.edu.co). Si no existe, no hace nada.

        Usa los servicios de negocio para lo futuro (así se respetan BR-06 a BR-10) y escribe
        directo solo las tutorías ya realizadas, que los servicios no aceptan.
        """
        camilo = Account.objects.filter(email=synthetic.CAMILO_EMAIL).first()
        if camilo is None:
            self.stdout.write(self.style.WARNING(f'No existe {synthetic.CAMILO_EMAIL}: no se enriquece.'))
            return
        titles = synthetic.CAMILO_SEED_TITLES

        camilo.full_name = CAMILO_NAME
        camilo.faculty = CAMILO_FACULTY
        camilo.program = CAMILO_PROGRAM
        camilo.semester = CAMILO_SEMESTER
        camilo.save(update_fields=['full_name', 'faculty', 'program', 'semester'])
        camilo.interest_categories.set(Category.objects.filter(name__in=CAMILO_INTERESTS))

        profile, _ = TutorProfile.objects.update_or_create(
            account=camilo, defaults={'bio': CAMILO_BIO, 'active': True})
        profile.subjects.set([subject[name] for name in CAMILO_SUBJECTS])
        profile.availability.all().delete()
        AvailabilitySlot.objects.bulk_create(
            AvailabilitySlot(tutor_profile=profile, starts_at=at(d, h1), ends_at=at(d, h2))
            for d, h1, h2 in CAMILO_AVAILABILITY)
        camilo = Account.objects.get(pk=camilo.pk)  # relee el perfil de tutor ya guardado

        # Oferta propia abierta a futuro, sin inscritos.
        services.create_post(camilo, {
            'type': Post.Type.OFFER, 'subject': subject['Programación'], 'title': titles[0],
            'description': 'Condicionales, ciclos for y while con ejercicios cortos. Trae tu computador.',
            'modality': Post.Modality.VIRTUAL, 'place': '', 'price': 12000, 'capacity': 4,
            'starts_at': at(9, 10), 'ends_at': at(9, 12),
        })

        # Dos tutorías realizadas como tutor, con aprendices demo.
        past_a = Post.objects.create(
            author=camilo, type=Post.Type.OFFER, subject=subject['Cálculo integral'], title=titles[1],
            description='Ejercicios de sustitución e integración por partes del taller 4.',
            modality=Post.Modality.IN_PERSON, place='Biblioteca Central, sala grupal 1', price=15000, capacity=2,
            starts_at=at(-15, 10), ends_at=at(-15, 12), status=Post.Status.OPEN)
        record_past_session(past_a, camilo, [people['demo.aquintero'], people['demo.lbenitez']],
                            'Quiero ver cómo elegir la sustitución antes de integrar.')
        past_b = Post.objects.create(
            author=camilo, type=Post.Type.OFFER, subject=subject['Álgebra lineal'], title=titles[2],
            description='Determinantes por expansión y por reducción de filas.',
            modality=Post.Modality.VIRTUAL, place='', price=12000, capacity=1,
            starts_at=at(-6, 16), ends_at=at(-6, 17, 30), status=Post.Status.OPEN)
        record_past_session(past_b, camilo, [people['demo.smora']],
                            'Me sirve repasar determinantes antes del parcial.')

        # Solicitud propia abierta con postulaciones pendientes de tutores demo. Las ofertas
        # confirman la inscripción al instante (BR), así que la pendiente va en una solicitud.
        request = services.create_post(camilo, {
            'type': Post.Type.REQUEST, 'subject': subject['Álgebra lineal'], 'title': titles[3],
            'description': 'Entiendo las operaciones, pero no sé demostrar que un subconjunto es subespacio.',
            'modality': Post.Modality.VIRTUAL, 'place': '', 'price': 25000, 'capacity': 1,
            'starts_at': at(7, 14), 'ends_at': at(7, 16),
        })
        services.respond(people['demo.vrojas'], request.pk,
                         'Tengo el taller de subespacios resuelto; lo explico con ejemplos de R2 y R3.')
        services.respond(people['demo.jcastano'], request.pk,
                         'Llevo Álgebra lineal junto con Cálculo; puedo usar ejemplos gráficos en R2 y R3.')

        # Postulación de Camilo, pendiente, a una solicitud demo.
        services.respond(camilo, p1.pk,
                         'Puedo revisar integrales por partes con tu taller 4 y ver en qué paso te equivocas.')

        # Tutoría programada como tutor: solicitud directa de Laura que Camilo aceptó.
        direct = services.create_direct_request(people['demo.lbenitez'], camilo, {
            'subject': subject['Programación'], 'title': 'Listas y ciclos for: primer taller',
            'description': 'Quiero entender cómo recorrer una lista antes de la práctica.',
            'modality': 'VIRTUAL', 'place': '', 'price': 15000,
            'starts_at': at(4, 10), 'ends_at': at(4, 11, 30),
        })
        services.answer_direct_request(camilo, direct.pk, True)

        # Solicitud directa pendiente de Andrés: aparece en el aviso de pendientes de Camilo.
        services.create_direct_request(people['demo.aquintero'], camilo, {
            'subject': subject['Cálculo diferencial'], 'title': 'Regla de la cadena: ejercicios del parcial',
            'description': 'Ya intenté los ejercicios 1 al 5; quiero comparar mis pasos con los tuyos.',
            'modality': 'VIRTUAL', 'place': '', 'price': 20000,
            'starts_at': at(6, 16), 'ends_at': at(6, 17),
        })

        # Experiencia como aprendiz: Camilo se inscribe a la oferta de Sebastián (se agenda al instante).
        services.respond(camilo, p4.pk, 'Quiero llegar al parcial con los diagramas de cuerpo libre claros.')
