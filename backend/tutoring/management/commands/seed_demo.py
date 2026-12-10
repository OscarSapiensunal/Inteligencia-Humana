"""python manage.py seed_demo — cuentas y publicaciones de ejemplo, con fechas relativas a hoy.

Personas ficticias. Correos con el prefijo "demo." para no confundirlos con reales.
Se puede correr varias veces: borra y vuelve a crear lo que creó.

Hay 12 cuentas demo de 6 facultades, con tutores de materias académicas, artísticas y deportivas,
y 21 publicaciones (15 abiertas a futuro, con postulaciones pendientes y cupos parciales).

Valeria Rojas Peña (demo.vrojas) es el perfil de referencia: cuatro tutorías realizadas como tutora,
una como aprendiza, dos programadas como tutora y dos como aprendiza, además de solicitudes
pendientes, postulaciones y solicitudes directas.

Si existe la cuenta real clagosm@unal.edu.co (Camilo), también la enriquece: perfil de tutor, dos
publicaciones propias abiertas, cuatro tutorías realizadas como tutor, tres programadas, postulaciones
propias y recibidas pendientes, y solicitudes directas. Nunca la crea. Correr de nuevo reemplaza solo
lo sembrado.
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

# Cuentas demo. Las que tienen 'bio' son tutoras; las demás solo aprenden.
# 'availability': (días desde hoy, hora inicio, hora fin).
PEOPLE = [
    {'user': 'demo.vrojas', 'name': 'Valeria Rojas Peña', 'faculty': 'Ingeniería',
     'program': 'Ingeniería de Sistemas y Computación', 'semester': 6, 'interests': ['Académico', 'Deportivo'],
     'bio': 'Monitora de Programación de Computadores y de Álgebra lineal. Explico con ejercicios cortos, '
            'mucho papel y ejemplos de la vida diaria. Me gusta que cada sesión termine con un problema '
            'resuelto por quien aprende, no por mí. Antes de cada tutoría pido que traigan el taller con '
            'los intentos, aunque estén mal: de ahí sale lo que hay que repasar.',
     'subjects': ['Programación', 'Álgebra lineal', 'Cálculo diferencial'],
     'availability': [(1, 14, 18), (3, 8, 12), (6, 14, 17)]},
    {'user': 'demo.jcastano', 'name': 'Julián Castaño', 'faculty': 'Ciencias', 'program': 'Matemáticas',
     'semester': 9, 'interests': ['Académico'],
     'bio': 'Estudiante de Matemáticas, noveno semestre. Tres semestres como monitor de Cálculo.',
     'subjects': ['Cálculo diferencial', 'Cálculo integral', 'Álgebra lineal'],
     'availability': [(3, 12, 18), (7, 8, 12)]},
    {'user': 'demo.mospina', 'name': 'Mariana Ospina', 'faculty': 'Artes', 'program': 'Música',
     'semester': 4, 'interests': ['Artístico'],
     'bio': 'Música, énfasis en guitarra. Clases de acordes, ritmo y lectura de cifrado para principiantes.',
     'subjects': ['Guitarra'], 'availability': [(4, 15, 19), (8, 14, 17)]},
    {'user': 'demo.smora', 'name': 'Sebastián Mora', 'faculty': 'Ciencias', 'program': 'Física',
     'semester': 7, 'interests': ['Académico', 'Deportivo'],
     'bio': 'Físico en formación. Resolvemos parciales viejos juntos y repasamos ajedrez los fines de semana.',
     'subjects': ['Física mecánica', 'Probabilidad y estadística', 'Ajedrez'],
     'availability': [(5, 13, 17), (9, 8, 11)]},
    {'user': 'demo.aquintero', 'name': 'Andrés Quintero', 'faculty': 'Ingeniería', 'program': 'Ingeniería Civil',
     'semester': 3, 'interests': ['Académico']},
    {'user': 'demo.lbenitez', 'name': 'Laura Benítez', 'faculty': 'Ciencias Humanas', 'program': 'Filosofía',
     'semester': 5, 'interests': ['Académico']},
    {'user': 'demo.ncardenas', 'name': 'Nicolás Cárdenas', 'faculty': 'Ciencias', 'program': 'Química',
     'semester': 6, 'interests': ['Académico'],
     'bio': 'Químico en formación. Preparo los talleres de estequiometría con ejercicios de laboratorio y '
            'reviso cada balanceo paso a paso.',
     'subjects': ['Química básica', 'Cálculo integral'], 'availability': [(8, 8, 12), (11, 14, 18)]},
    {'user': 'demo.sgomez', 'name': 'Sofía Gómez Ruiz', 'faculty': 'Ciencias Económicas',
     'program': 'Administración de Empresas', 'semester': 4, 'interests': ['Académico', 'Artístico'],
     'bio': 'Estudiante de Administración. Ayudo con inglés de conversación y con la escritura de textos '
            'académicos: estructura, citas y revisión de borradores.',
     'subjects': ['Inglés', 'Lectura y escritura académica'], 'availability': [(2, 14, 18), (12, 9, 13)]},
    {'user': 'demo.dmendoza', 'name': 'Daniel Mendoza Vargas', 'faculty': 'Artes', 'program': 'Artes Plásticas',
     'semester': 5, 'interests': ['Artístico'],
     'bio': 'Dibujo de observación con lápiz y carboncillo. Empezamos por luz y sombra antes de pasar a '
            'figuras completas.',
     'subjects': ['Dibujo'], 'availability': [(5, 8, 12), (10, 14, 17)]},
    {'user': 'demo.ltorres', 'name': 'Lucía Torres Ortiz', 'faculty': 'Ciencias Humanas', 'program': 'Historia',
     'semester': 2, 'interests': ['Académico', 'Artístico']},
    {'user': 'demo.fteliez', 'name': 'Felipe Téllez Moreno', 'faculty': 'Medicina', 'program': 'Medicina',
     'semester': 2, 'interests': ['Deportivo'],
     'bio': 'Nadador desde niño. Enseño crol y respiración a quien nunca ha nadado, con cuidado de la técnica '
            'antes que de la velocidad.',
     'subjects': ['Natación'], 'availability': [(11, 7, 11), (14, 16, 19)]},
    {'user': 'demo.vsalazar', 'name': 'Valentina Salazar Mejía', 'faculty': 'Ciencias Humanas',
     'program': 'Psicología', 'semester': 6, 'interests': ['Artístico', 'Deportivo'],
     'bio': 'Actriz de grupo universitario y bailarina de salsa. Improvisación para perder el miedo a hablar '
            'en público, y salsa para principiantes.',
     'subjects': ['Teatro e improvisación', 'Salsa'], 'availability': [(6, 17, 21), (13, 15, 19)]},
]


def at(days: int, hour: int, minute: int = 0):
    now = timezone.localtime()
    return (now + timedelta(days=days)).replace(hour=hour, minute=minute, second=0, microsecond=0)


def record_past_session(post: Post, tutor: Account, learners: list[Account], message: str) -> None:
    """Tutoría ya realizada. Se escribe directo porque los servicios solo agendan fechas futuras.

    La capacidad queda igual al número de aprendices: una publicación pasada no tiene cupos libres.
    """
    session = TutoringSession.objects.create(post=post, place_or_link=post.place,
                                             status=TutoringSession.Status.COMPLETED)
    SessionParticipant.objects.create(session=session, account=tutor, role=SessionParticipant.Role.TUTOR)
    for learner in learners:
        PostResponse.objects.create(post=post, responder=learner, message=message,
                                    status=PostResponse.Status.ACCEPTED,
                                    responded_at=post.starts_at - timedelta(days=1))
        SessionParticipant.objects.create(session=session, account=learner,
                                          role=SessionParticipant.Role.LEARNER)
    post.capacity = len(learners)
    post.status = Post.Status.FULL
    post.save(update_fields=['status', 'capacity'])


class Command(BaseCommand):
    help = 'Crea datos de ejemplo para probar la plataforma.'

    @transaction.atomic
    def handle(self, *args, **options):
        call_command('loaddata', 'catalog', verbosity=0)
        synthetic.disable()
        self.subject = {s.name: s for s in Subject.objects.all()}
        self.people: dict[str, Account] = {}
        self.posts: dict[str, Post] = {}
        self.create_people()
        self.seed_community()
        self.seed_valeria()
        self.seed_camilo()

        self.stdout.write(self.style.SUCCESS(
            f'Listo: {len(self.people)} cuentas demo.*@unal.edu.co y '
            f'{Post.objects.filter(author__email__startswith="demo.").count()} publicaciones.'))

    # Helpers. Todos reciben cuentas ya cargadas y materias por nombre.

    def post(self, author: Account, **data) -> Post:
        data['subject'] = self.subject[data['subject']]
        data.setdefault('capacity', 1)
        data.setdefault('place', '')
        return services.create_post(author, data)

    def direct(self, author: Account, tutor: Account, **data) -> Post:
        data['subject'] = self.subject[data['subject']]
        data.setdefault('place', '')
        return services.create_direct_request(author, tutor, data)

    def past(self, author: Account, learners: list[Account], message: str, **data) -> Post:
        """Publicación ya realizada: sus aprendices quedan aceptados y la sesión, completada."""
        data['subject'] = self.subject[data.pop('subject')]
        data.setdefault('place', '')
        post = Post.objects.create(author=author, type=Post.Type.OFFER, status=Post.Status.OPEN,
                                   capacity=len(learners), **data)
        record_past_session(post, author, learners, message)
        return post

    def respond(self, actor: Account, post: Post, message: str = '') -> None:
        services.respond(actor, post.pk, message)

    def create_people(self) -> None:
        for person in PEOPLE:
            email = f"{person['user']}@unal.edu.co"
            account = Account(username=email, email=email, full_name=person['name'],
                              faculty=person['faculty'], program=person['program'],
                              semester=person['semester'], data_consent_at=timezone.now())
            account.set_unusable_password()
            account.save()
            self.people[person['user']] = account
            account.interest_categories.set(Category.objects.filter(name__in=person['interests']))
            if person.get('bio'):
                profile = TutorProfile.objects.create(account=account, bio=person['bio'], active=True)
                profile.subjects.set([self.subject[name] for name in person['subjects']])
                AvailabilitySlot.objects.bulk_create(
                    AvailabilitySlot(tutor_profile=profile, starts_at=at(d, h1), ends_at=at(d, h2))
                    for d, h1, h2 in person['availability'])

    def seed_community(self) -> None:
        """Publicaciones de las cuentas demo que no son Valeria ni Camilo, y sus respuestas."""
        P = self.people
        self.posts['a1'] = self.post(
            P['demo.aquintero'], type='REQUEST', subject='Cálculo integral',
            title='Integrales por partes antes del segundo parcial',
            description='Llevo el taller 4 resuelto a medias; necesito ver en qué me equivoco.',
            modality='IN_PERSON', place='Biblioteca Central, sala grupal 2', price=35000,
            starts_at=at(2, 15), ends_at=at(2, 17))
        self.posts['l1'] = self.post(
            P['demo.lbenitez'], type='REQUEST', subject='Lectura y escritura académica',
            title='Revisión de un ensayo argumentativo de 5 páginas',
            description='Busco ayuda con la estructura y las citas en APA.',
            modality='VIRTUAL', price=25000, starts_at=at(1, 18), ends_at=at(1, 19, 30))
        self.posts['j1'] = self.post(
            P['demo.jcastano'], type='OFFER', subject='Cálculo diferencial',
            title='Repaso grupal de límites y derivadas',
            description='Resolvemos el parcial del semestre pasado paso a paso.',
            modality='IN_PERSON', place='Edificio 404, salón 205', price=15000, capacity=8,
            starts_at=at(3, 14), ends_at=at(3, 16))
        self.posts['s1'] = self.post(
            P['demo.smora'], type='OFFER', subject='Física mecánica',
            title='Dinámica: diagramas de cuerpo libre',
            description='Problemas tipo parcial. Cupo pequeño para que todos pasen al tablero.',
            modality='IN_PERSON', place='Edificio 405, salón 112', price=12000, capacity=6,
            starts_at=at(5, 14), ends_at=at(5, 16))
        self.posts['m1'] = self.post(
            P['demo.mospina'], type='OFFER', subject='Guitarra',
            title='Guitarra desde cero: acordes abiertos y primer ritmo',
            description='Trae tu guitarra; si no tienes, avísame en el mensaje.',
            modality='IN_PERSON', place='Facultad de Artes, plazoleta del Conservatorio', price=10000,
            capacity=5, starts_at=at(4, 16), ends_at=at(4, 17, 30))
        self.posts['n1'] = self.post(
            P['demo.ncardenas'], type='OFFER', subject='Química básica',
            title='Estequiometría: balanceo y cálculo de moles',
            description='Un ejercicio de laboratorio por tema, con las tablas del curso.',
            modality='IN_PERSON', place='Facultad de Ciencias, laboratorio de química 2', price=18000, capacity=3,
            starts_at=at(8, 9), ends_at=at(8, 11))
        self.posts['g2'] = self.post(
            P['demo.sgomez'], type='OFFER', subject='Lectura y escritura académica',
            title='Taller de citas APA y estructura del ensayo',
            description='Traigan un texto propio; revisamos citas y la tesis en vivo.',
            modality='IN_PERSON', place='Biblioteca Central, sala grupal 3', price=8000, capacity=4,
            starts_at=at(12, 10), ends_at=at(12, 12))
        self.posts['d1'] = self.post(
            P['demo.dmendoza'], type='OFFER', subject='Dibujo',
            title='Dibujo de observación: luz y sombra',
            description='Bodegón con lápiz de grafito. Trae papel de 150 g o más y un borrador blando.',
            modality='IN_PERSON', place='Facultad de Artes, taller de dibujo 2', price=9000, capacity=6,
            starts_at=at(5, 9), ends_at=at(5, 11))
        self.posts['f1'] = self.post(
            P['demo.fteliez'], type='OFFER', subject='Natación',
            title='Técnica de crol para principiantes',
            description='Respiración, patada y brazada en el carril. Necesitas gorro y traje de baño.',
            modality='IN_PERSON', place='Piscina del Coliseo, carril 3', price=14000, capacity=5,
            starts_at=at(11, 7), ends_at=at(11, 8, 30))
        self.posts['t1'] = self.post(
            P['demo.vsalazar'], type='OFFER', subject='Teatro e improvisación',
            title='Improvisación en grupo: escenas cortas',
            description='Juegos de escena para perder el miedo a hablar en público. No necesitas experiencia.',
            modality='IN_PERSON', place='Sala de teatro, Ciencias Humanas', price=10000, capacity=8,
            starts_at=at(6, 18), ends_at=at(6, 20))
        self.posts['t2'] = self.post(
            P['demo.vsalazar'], type='OFFER', subject='Salsa',
            title='Salsa para principiantes: pasos básicos',
            description='Cuenta de ocho y el paso básico en pareja. Ropa cómoda y zapatos de suela lisa.',
            modality='IN_PERSON', place='Coliseo, sala de danza', price=10000, capacity=10,
            starts_at=at(13, 17), ends_at=at(13, 18, 30))

        self.respond(P['demo.jcastano'], self.posts['a1'],
                     'Fui monitor de Integral el semestre pasado. Llevo el taller 4 corregido para comparar.')
        self.respond(P['demo.vrojas'], self.posts['a1'],
                     'Me queda bien la hora. La sustitución trigonométrica la explico con triángulos dibujados.')
        self.respond(P['demo.sgomez'], self.posts['l1'],
                     'Corrijo ensayos argumentativos y conozco las normas APA.')
        self.respond(P['demo.vrojas'], self.posts['j1'], 'Me apunto para el repaso de límites.')
        self.respond(P['demo.ltorres'], self.posts['m1'], 'Nunca he tocado guitarra; quiero los primeros acordes.')
        self.respond(P['demo.aquintero'], self.posts['m1'], 'Tengo una guitarra criolla y quiero el primer ritmo.')
        self.respond(P['demo.ltorres'], self.posts['n1'], 'Quiero repasar el balanceo antes del parcial.')
        self.respond(P['demo.vrojas'], self.posts['n1'], 'Tengo el taller de estequiometría resuelto.')
        self.respond(P['demo.sgomez'], self.posts['d1'], 'Tomé dibujo en el colegio y quiero repasar luz y sombra.')
        self.respond(P['demo.ltorres'], self.posts['d1'], 'Nunca he dibujado con carboncillo.')
        self.respond(P['demo.ltorres'], self.posts['t1'], 'Quiero perder el miedo a hablar frente a otros.')
        self.respond(P['demo.aquintero'], self.posts['t1'], 'Nunca he actuado; me apunto para practicar.')
        self.respond(P['demo.lbenitez'], self.posts['g2'], '')

    def seed_valeria(self) -> None:
        P = self.people
        valeria = P['demo.vrojas']
        andres, laura, lucia, sofia = P['demo.aquintero'], P['demo.lbenitez'], P['demo.ltorres'], P['demo.sgomez']

        # Cuatro tutorías realizadas como tutora.
        self.past(valeria, [andres, laura], 'Llevo la guía 2 hecha; quiero revisar las listas anidadas.',
                  subject='Programación', title='Taller: funciones y listas en Python',
                  description='Ejercicios de la guía 2, en parejas.', modality='IN_PERSON',
                  place='Edificio 404, sala de cómputo 3', price=15000,
                  starts_at=at(-12, 10), ends_at=at(-12, 12))
        self.past(valeria, [P['demo.smora']], 'Me sirve repasar la reducción por filas antes del parcial.',
                  subject='Álgebra lineal', title='Matrices y sistemas de ecuaciones: repaso',
                  description='Eliminación gaussiana con ejemplos.', modality='VIRTUAL', price=12000,
                  starts_at=at(-5, 15), ends_at=at(-5, 16, 30))
        self.past(valeria, [lucia, sofia], 'Quiero ver la regla de la cadena con funciones compuestas.',
                  subject='Cálculo diferencial', title='Derivadas: regla de la cadena en ejercicios',
                  description='Ejercicios del parcial anterior, con solución en el tablero.',
                  modality='IN_PERSON', place='Biblioteca Central, sala grupal 2', price=14000,
                  starts_at=at(-20, 9), ends_at=at(-20, 11))
        self.past(valeria, [P['demo.ncardenas']], 'Tengo un programa que falla y no sé en qué línea.',
                  subject='Programación', title='Depurar un programa: errores comunes',
                  description='Leer el error, imprimir valores y reducir el caso de prueba.',
                  modality='VIRTUAL', price=12000, starts_at=at(-9, 16), ends_at=at(-9, 17, 30))

        # Oferta abierta con un inscrito: cupo parcial (6 lugares).
        v5 = self.post(
            valeria, type='OFFER', subject='Programación',
            title='Programación para principiantes: primer programa en Python',
            description='Variables, condicionales y ciclos con ejercicios cortos. No necesitas experiencia.',
            modality='IN_PERSON', place='Edificio 404, sala de cómputo 3', price=12000, capacity=6,
            starts_at=at(3, 9), ends_at=at(3, 11))
        self.respond(andres, v5, 'Nunca programé; quiero el primer ejercicio con alguien al lado.')
        self.posts['v5'] = v5

        # Solicitud abierta propia: Julián y, más tarde, Camilo se postulan.
        v6 = self.post(
            valeria, type='REQUEST', subject='Cálculo integral',
            title='Integrales impropias: criterios de convergencia',
            description='Quiero saber cuándo una integral impropia converge antes de usarla en el parcial.',
            modality='VIRTUAL', price=25000, starts_at=at(8, 16), ends_at=at(8, 18))
        self.respond(P['demo.jcastano'], v6, 'Tengo ejercicios de criterios de comparación con solución paso a paso.')
        self.posts['v6'] = v6

        # Solicitud directa aceptada (tutoría programada como tutora).
        a2 = services.create_direct_request(andres, valeria, {
            'subject': self.subject['Cálculo diferencial'],
            'title': 'Límites y derivadas: ejercicios del parcial',
            'description': 'Quiero practicar regla de la cadena con los ejercicios del parcial anterior.',
            'modality': 'VIRTUAL', 'place': '', 'price': 20000,
            'starts_at': at(1, 15), 'ends_at': at(1, 16),
        })
        services.answer_direct_request(valeria, a2.pk, True)

        # Solicitud directa pendiente recibida.
        self.direct(laura, valeria, subject='Programación', title='Funciones en Python: ejercicios del taller',
                    description='Quiero practicar funciones con retorno antes de la práctica.',
                    modality='VIRTUAL', price=15000, starts_at=at(6, 15), ends_at=at(6, 16))
        # Sus inscripciones como aprendiza (ofertas de Julián y Nicolás) están en seed_community.

    def seed_camilo(self) -> None:
        """Enriquece la cuenta real de Camilo (clagosm@unal.edu.co). Si no existe, no hace nada.

        Usa los servicios de negocio para lo futuro (así se respetan BR-06 a BR-10) y escribe
        directo solo las tutorías ya realizadas, que los servicios no aceptan.
        """
        P = self.people
        camilo = Account.objects.filter(email=synthetic.CAMILO_EMAIL).first()
        if camilo is None:
            self.stdout.write(self.style.WARNING(f'No existe {synthetic.CAMILO_EMAIL}: no se enriquece.'))
            return
        # Títulos en el orden de synthetic.CAMILO_SEED_TITLES.
        t = synthetic.CAMILO_SEED_TITLES

        camilo.full_name = CAMILO_NAME
        camilo.faculty = CAMILO_FACULTY
        camilo.program = CAMILO_PROGRAM
        camilo.semester = CAMILO_SEMESTER
        camilo.save(update_fields=['full_name', 'faculty', 'program', 'semester'])
        camilo.interest_categories.set(Category.objects.filter(name__in=CAMILO_INTERESTS))

        profile, _ = TutorProfile.objects.update_or_create(
            account=camilo, defaults={'bio': CAMILO_BIO, 'active': True})
        profile.subjects.set([self.subject[name] for name in CAMILO_SUBJECTS])
        profile.availability.all().delete()
        AvailabilitySlot.objects.bulk_create(
            AvailabilitySlot(tutor_profile=profile, starts_at=at(d, h1), ends_at=at(d, h2))
            for d, h1, h2 in CAMILO_AVAILABILITY)
        camilo = Account.objects.get(pk=camilo.pk)  # relee el perfil de tutor ya guardado

        # Dos publicaciones propias abiertas, sin inscritos.
        self.post(camilo, type='OFFER', subject='Programación', title=t[0],
                  description='Condicionales, ciclos for y while con ejercicios cortos. Trae tu computador.',
                  modality='VIRTUAL', price=12000, capacity=4, starts_at=at(9, 10), ends_at=at(9, 12))
        request = self.post(camilo, type='REQUEST', subject='Álgebra lineal', title=t[3],
                            description='Entiendo las operaciones, pero no sé demostrar que un subconjunto es subespacio.',
                            modality='VIRTUAL', price=25000, starts_at=at(7, 14), ends_at=at(7, 16))

        # Cuatro tutorías realizadas como tutor, con aprendices demo.
        self.past(camilo, [P['demo.aquintero'], P['demo.lbenitez']],
                  'Quiero ver cómo elegir la sustitución antes de integrar.',
                  subject='Cálculo integral', title=t[1],
                  description='Ejercicios de sustitución e integración por partes del taller 4.',
                  modality='IN_PERSON', place='Biblioteca Central, sala grupal 1', price=15000,
                  starts_at=at(-15, 10), ends_at=at(-15, 12))
        self.past(camilo, [P['demo.smora']], 'Me sirve repasar determinantes antes del parcial.',
                  subject='Álgebra lineal', title=t[2],
                  description='Determinantes por expansión y por reducción de filas.',
                  modality='VIRTUAL', price=12000, starts_at=at(-6, 16), ends_at=at(-6, 17, 30))
        self.past(camilo, [P['demo.ltorres'], P['demo.vrojas']],
                  'Quiero entender cómo recorrer un diccionario sin perderme.',
                  subject='Programación', title=t[4],
                  description='Recorrer listas y diccionarios con ciclos for.',
                  modality='VIRTUAL', price=12000, starts_at=at(-20, 14), ends_at=at(-20, 16))
        self.past(camilo, [P['demo.fteliez']], 'Quiero entender cuándo existe un límite lateral.',
                  subject='Cálculo diferencial', title=t[5],
                  description='Límites laterales, saltos y funciones por partes.',
                  modality='IN_PERSON', place='Edificio 404, salón 205', price=15000,
                  starts_at=at(-3, 9), ends_at=at(-3, 11))

        # Postulaciones recibidas pendientes en su solicitud abierta.
        self.respond(P['demo.vrojas'], request,
                     'Tengo el taller de subespacios resuelto; lo explico con ejemplos de R2 y R3.')
        self.respond(P['demo.jcastano'], request,
                     'Llevo Álgebra lineal junto con Cálculo; puedo usar ejemplos gráficos en R2 y R3.')

        # Postulaciones propias pendientes.
        self.respond(camilo, self.posts['a1'],
                     'Puedo revisar integrales por partes con tu taller 4 y ver en qué paso te equivocas.')
        self.respond(camilo, self.posts['v6'],
                     'Puedo explicarte los criterios de comparación con ejemplos sencillos.')

        # Solicitud directa aceptada: tutoría programada como tutor.
        l3 = self.direct(P['demo.lbenitez'], camilo, subject='Programación',
                         title='Listas y ciclos for: primer taller',
                         description='Quiero entender cómo recorrer una lista antes de la práctica.',
                         modality='VIRTUAL', price=15000, starts_at=at(4, 10), ends_at=at(4, 11, 30))
        services.answer_direct_request(camilo, l3.pk, True)

        # Solicitud directa pendiente recibida.
        self.direct(P['demo.aquintero'], camilo, subject='Cálculo diferencial',
                    title='Regla de la cadena: ejercicios del parcial',
                    description='Ya intenté los ejercicios 1 al 5; quiero comparar mis pasos con los tuyos.',
                    modality='VIRTUAL', price=20000, starts_at=at(6, 16), ends_at=at(6, 17))

        # Aprendiz: se inscribe a la oferta de Sebastián y a la de Valentina (tutorías programadas).
        self.respond(camilo, self.posts['s1'], 'Quiero llegar al parcial con los diagramas de cuerpo libre claros.')
        self.respond(camilo, self.posts['t2'], 'Nunca he bailado salsa; quiero los pasos básicos.')
