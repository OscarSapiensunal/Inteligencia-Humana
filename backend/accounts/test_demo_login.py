"""POST /api/auth/demo/: ingreso con la cuenta demo de Valeria, solo con datos sintéticos activos.

Corre con: python manage.py test accounts
"""
from django.core.cache import cache
from rest_framework.test import APITestCase

from accounts.models import Account
from tutoring import synthetic

URL = '/api/auth/demo/'
VALERIA = 'demo.vrojas@unal.edu.co'
REAL = 'real@unal.edu.co'


class DemoSignInTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.real = Account.objects.create(username=REAL, email=REAL, full_name='Persona Real')

    def me_with(self, access):
        return self.client.get('/api/accounts/me/', HTTP_AUTHORIZATION=f'Bearer {access}').data

    def test_disabled_responds_404_without_tokens(self):
        r = self.client.post(URL)
        self.assertEqual(r.status_code, 404)
        self.assertEqual(r.data['code'], 'DEMO_DISABLED')
        self.assertNotIn('access', r.data)
        self.assertNotIn('refresh', r.data)

    def test_after_disabling_responds_404_again(self):
        synthetic.enable()
        synthetic.disable()
        self.assertEqual(self.client.post(URL).status_code, 404)

    def test_enabled_returns_the_same_tokens_shape_as_login(self):
        synthetic.enable()
        r = self.client.post(URL)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(set(r.data), {'access', 'refresh'})
        self.assertEqual(self.me_with(r.data['access'])['institutional_email'], VALERIA)

    def test_email_parameter_is_ignored_and_real_account_is_never_returned(self):
        synthetic.enable()
        r = self.client.post(URL, {'email': REAL}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.me_with(r.data['access'])['institutional_email'], VALERIA)

    def test_missing_valeria_responds_404_even_if_other_demo_accounts_exist(self):
        synthetic.enable()
        Account.objects.get(email=VALERIA).delete()
        r = self.client.post(URL)
        self.assertEqual(r.status_code, 404)
        self.assertEqual(r.data['code'], 'DEMO_NOT_FOUND')

    def test_inactive_valeria_responds_404(self):
        synthetic.enable()
        Account.objects.filter(email=VALERIA).update(is_active=False)
        self.assertEqual(self.client.post(URL).data['code'], 'DEMO_NOT_FOUND')

    def test_only_post_is_allowed(self):
        self.assertEqual(self.client.get(URL).status_code, 405)

    def test_real_account_cannot_sign_in_through_demo_even_with_demo_enabled(self):
        synthetic.enable()
        r = self.client.post(URL)
        self.assertNotEqual(self.me_with(r.data['access'])['institutional_email'], REAL)
        self.assertFalse(Account.objects.get(pk=self.real.pk).is_admin)
