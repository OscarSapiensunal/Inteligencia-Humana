"""Perfil demo de Valeria Rojas Peña (demo.vrojas) cargado por seed_demo.

Corre con: python manage.py test tutoring
"""
from datetime import datetime

from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import Account
from tutoring import synthetic
from tutoring.models import Post, PostResponse, SessionParticipant, TutoringSession

VALERIA_EMAIL = 'demo.vrojas@unal.edu.co'


class ValeriaDemoProfileTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        synthetic.enable()
        cls.valeria = Account.objects.get(email=VALERIA_EMAIL)

    def setUp(self):
        cache.clear()
        self.client.force_authenticate(self.valeria)

    def sessions(self):
        return self.client.get('/api/sessions/mine/').data

    def test_profile_is_an_active_tutor_with_complete_data(self):
        me = self.client.get('/api/accounts/me/').data
        profile = me['tutor_profile']
        self.assertTrue(profile['active'])
        self.assertGreater(len(profile['bio']), 150)
        self.assertEqual(me['faculty'], 'Ingeniería')
        subjects = set(Account.objects.get(pk=self.valeria.pk).tutor_profile.subjects.values_list('name', flat=True))
        self.assertEqual(subjects, {'Programación', 'Álgebra lineal', 'Cálculo diferencial'})
        self.assertEqual(set(self.valeria.interest_categories.values_list('name', flat=True)),
                         {'Académico', 'Deportivo'})
        days = {s['starts_at'][:10] for s in profile['availability']}
        self.assertGreaterEqual(len(days), 3)

    def test_two_completed_sessions_with_demo_learners(self):
        completed = [s for s in self.sessions() if s['status'] == 'COMPLETED']
        self.assertEqual(len(completed), 2)
        for session in completed:
            self.assertEqual(session['my_role'], 'TUTOR')
            self.assertEqual(session['post']['author_id'], str(self.valeria.pk))
            self.assertEqual(session['post']['status'], 'FULL')
            learners = [c for c in session['counterparts']]
            self.assertTrue(learners)
            for learner in learners:
                self.assertTrue(learner['institutional_email'].startswith('demo.'))

        # Los aprendices de las sesiones pasadas quedan como LEARNER en la base.
        db_sessions = TutoringSession.objects.filter(status=TutoringSession.Status.COMPLETED,
                                                     participants__account=self.valeria)
        self.assertEqual(db_sessions.count(), 2)
        for session in db_sessions:
            roles = dict(SessionParticipant.objects.filter(session=session).values_list('account__email', 'role'))
            self.assertEqual(roles[VALERIA_EMAIL], SessionParticipant.Role.TUTOR)
            self.assertTrue(all(r == SessionParticipant.Role.LEARNER for e, r in roles.items() if e != VALERIA_EMAIL))

    def test_one_scheduled_future_session_as_tutor(self):
        scheduled = [s for s in self.sessions() if s['status'] == 'SCHEDULED' and s['my_role'] == 'TUTOR']
        self.assertEqual(len(scheduled), 1)
        self.assertGreater(datetime.fromisoformat(scheduled[0]['post']['starts_at']), timezone.now())

    def test_scheduled_session_as_learner_with_a_demo_tutor(self):
        learning = [s for s in self.sessions() if s['status'] == 'SCHEDULED' and s['my_role'] == 'LEARNER']
        self.assertEqual(len(learning), 1)
        self.assertTrue(learning[0]['counterparts'])
        for tutor in learning[0]['counterparts']:
            self.assertTrue(tutor['institutional_email'].startswith('demo.'))

    def test_pending_application_by_valeria_on_a_demo_request(self):
        pending = PostResponse.objects.filter(responder=self.valeria, status=PostResponse.Status.PENDING,
                                              post__type=Post.Type.REQUEST, post__author__email__startswith='demo.')
        self.assertTrue(pending.exists())

    def test_pending_application_received_on_her_open_request(self):
        received = PostResponse.objects.filter(post__author=self.valeria, post__type=Post.Type.REQUEST,
                                               post__status=Post.Status.OPEN, status=PostResponse.Status.PENDING)
        self.assertEqual(received.count(), 1)

    def test_direct_requests_received_one_pending_one_accepted(self):
        profile = self.valeria.tutor_profile
        self.assertTrue(Post.objects.filter(target_tutor=self.valeria, status=Post.Status.FULL).exists())
        pending = Post.objects.filter(target_tutor=self.valeria, status=Post.Status.OPEN)
        self.assertEqual(pending.count(), 1)
        post = pending.get()
        self.assertTrue(profile.subjects.filter(pk=post.subject_id).exists())
        self.assertTrue(profile.availability.filter(starts_at__lte=post.starts_at, ends_at__gte=post.ends_at).exists())

    def test_open_future_offer_is_on_the_board(self):
        offers = self.client.get('/api/posts/', {'type': 'OFFER'}).data
        mine = [p for p in offers if p['author_id'] == str(self.valeria.pk)]
        self.assertEqual(len(mine), 1)
        self.assertEqual(mine[0]['status'], Post.Status.OPEN)
        self.assertEqual(mine[0]['response_count'], 0)

    def test_valeria_appears_in_tutor_search(self):
        self.client.force_authenticate(None)
        ids = [t['id'] for t in self.client.get('/api/tutors/', {'text': 'programacion'}).data]
        self.assertIn(str(self.valeria.pk), ids)
        ids = [t['id'] for t in self.client.get('/api/tutors/', {'text': 'Calculo diferencial'}).data]
        self.assertIn(str(self.valeria.pk), ids)

    def test_disabling_removes_valeria_and_keeps_real_accounts(self):
        real = Account.objects.create(username='real@unal.edu.co', email='real@unal.edu.co', full_name='Real')
        self.client.force_authenticate(None)
        synthetic.disable()
        self.assertFalse(Account.objects.filter(email=VALERIA_EMAIL).exists())
        self.assertTrue(Account.objects.filter(pk=real.pk).exists())
        self.assertFalse(Post.objects.filter(author__email__startswith='demo.').exists())

    def test_enabling_again_is_idempotent_for_valeria(self):
        synthetic.enable()
        synthetic.enable()
        self.assertEqual(Account.objects.filter(email=VALERIA_EMAIL).count(), 1)
        self.assertEqual(TutoringSession.objects.filter(participants__account__email=VALERIA_EMAIL).count(), 4)
