"""Teléfono de la contraparte en Mis tutorías: solo en tutorías programadas, solo entre participantes.

Corre con: python manage.py test tutoring
"""
from datetime import timedelta

from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import Account
from catalog.models import Category, Subject
from tutoring.models import Post, PostResponse, SessionParticipant, TutoringSession

TUTOR_PHONE = '+57 310 555 0101'
LEARNER_PHONE = '+57 320 555 0202'
OTHER_PHONE = '+57 300 555 0303'


def account(user, **extra):
    email = f'{user}@unal.edu.co'
    return Account.objects.create(username=email, email=email, full_name=user.title(), **extra)


class CounterpartPhoneTests(APITestCase):
    def setUp(self):
        cache.clear()
        category = Category.objects.create(name='Académico')
        self.subject = Subject.objects.create(category=category, name='Cálculo')
        self.tutor = account('tutora', phone=TUTOR_PHONE)
        self.learner = account('aprendiz', phone=LEARNER_PHONE)
        self.classmate = account('compañero', phone=OTHER_PHONE)
        start = timezone.now() + timedelta(days=3)
        self.post = Post.objects.create(
            author=self.tutor, type=Post.Type.OFFER, subject=self.subject, title='Repaso de límites',
            modality=Post.Modality.VIRTUAL, price=10000, capacity=4,
            starts_at=start, ends_at=start + timedelta(hours=1))
        self.session = TutoringSession.objects.create(post=self.post, status=TutoringSession.Status.SCHEDULED)
        SessionParticipant.objects.create(session=self.session, account=self.tutor, role=SessionParticipant.Role.TUTOR)
        SessionParticipant.objects.create(session=self.session, account=self.learner, role=SessionParticipant.Role.LEARNER)
        SessionParticipant.objects.create(session=self.session, account=self.classmate, role=SessionParticipant.Role.LEARNER)

    def mine(self, who):
        self.client.force_authenticate(who)
        data = self.client.get('/api/sessions/mine/').data
        self.client.force_authenticate(None)
        return {s['id']: s for s in data}[str(self.session.pk)]['counterparts']

    def test_tutor_sees_learners_phones_in_a_scheduled_session(self):
        phones = {c['full_name']: c.get('phone') for c in self.mine(self.tutor)}
        self.assertEqual(phones, {'Aprendiz': LEARNER_PHONE, 'Compañero': OTHER_PHONE})

    def test_learner_sees_tutor_phone_but_not_classmate_phone(self):
        counterparts = self.mine(self.learner)
        self.assertEqual([c['full_name'] for c in counterparts], ['Tutora'])
        self.assertEqual(counterparts[0]['phone'], TUTOR_PHONE)

    def test_learner_to_learner_never_shares_phone(self):
        self.assertNotIn(LEARNER_PHONE, str(self.mine(self.classmate)))
        self.assertNotIn(OTHER_PHONE, str(self.mine(self.learner)))

    def test_phone_is_not_sent_once_the_session_is_completed(self):
        self.session.status = TutoringSession.Status.COMPLETED
        self.session.save(update_fields=['status'])
        for who in (self.tutor, self.learner):
            with self.subTest(who=who.full_name):
                counterparts = self.mine(who)
                self.assertTrue(counterparts)
                self.assertTrue(all('phone' not in c for c in counterparts))
                self.assertNotIn(TUTOR_PHONE, str(counterparts))
                self.assertNotIn(LEARNER_PHONE, str(counterparts))

    def test_phone_is_not_sent_once_the_session_is_cancelled(self):
        self.session.status = TutoringSession.Status.CANCELLED
        self.session.save(update_fields=['status'])
        self.assertNotIn(LEARNER_PHONE, str(self.mine(self.tutor)))

    def test_counterpart_without_phone_has_no_phone_value(self):
        self.learner.phone = ''
        self.learner.save(update_fields=['phone'])
        phones = {c['full_name']: c.get('phone') for c in self.mine(self.tutor)}
        self.assertEqual(phones['Aprendiz'], '')

    def test_phone_stays_out_of_responses_to_requests(self):
        """Quien se postula a una solicitud ve la respuesta sin teléfono."""
        request = Post.objects.create(
            author=self.learner, type=Post.Type.REQUEST, subject=self.subject, title='Ayuda con derivadas',
            modality=Post.Modality.VIRTUAL, price=20000, capacity=1,
            starts_at=timezone.now() + timedelta(days=4), ends_at=timezone.now() + timedelta(days=4, hours=1))
        PostResponse.objects.create(post=request, responder=self.tutor, message='Puedo ayudarte con eso hoy.')
        self.client.force_authenticate(self.learner)
        body = self.client.get(f'/api/posts/{request.pk}/responses/').content.decode()
        self.assertNotIn(TUTOR_PHONE, body)
        self.assertNotIn('"phone"', body)
