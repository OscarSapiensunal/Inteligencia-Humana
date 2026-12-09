"""Ingreso, registro y marca de administración (is_admin)."""
from django.test import override_settings
from rest_framework.test import APITestCase

from accounts.models import Account
from accounts import services


@override_settings(ADMIN_EMAILS=['admin@unal.edu.co'], ALLOW_EMAIL_LOGIN=True)
class AdminFlagTests(APITestCase):
    def sign_in(self, email):
        return self.client.post('/api/auth/email/', {'email': email}, format='json')

    def test_admin_email_is_admin_on_sign_up(self):
        token = self.sign_in('admin@unal.edu.co').data['sign_up_token']
        r = self.client.post('/api/accounts/register/', {
            'sign_up_token': token, 'full_name': 'Admin Prueba', 'consent': True,
        }, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertTrue(Account.objects.get(email='admin@unal.edu.co').is_admin)

    def test_regular_email_is_not_admin_on_sign_up(self):
        token = self.sign_in('ana@unal.edu.co').data['sign_up_token']
        self.client.post('/api/accounts/register/', {
            'sign_up_token': token, 'full_name': 'Ana Prueba', 'consent': True,
        }, format='json')
        self.assertFalse(Account.objects.get(email='ana@unal.edu.co').is_admin)

    def test_existing_account_is_promoted_on_sign_in(self):
        Account.objects.create(username='admin@unal.edu.co', email='admin@unal.edu.co', full_name='Admin',
                               is_admin=False)
        r = self.sign_in('admin@unal.edu.co')
        self.assertIn('access', r.data)
        self.assertTrue(Account.objects.get(email='admin@unal.edu.co').is_admin)

    def test_is_admin_is_exposed_read_only_as_snake_case(self):
        Account.objects.create(username='admin@unal.edu.co', email='admin@unal.edu.co', full_name='Admin',
                               is_admin=True)
        token = services.tokens_for(Account.objects.get(email='admin@unal.edu.co'))['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        me = self.client.get('/api/accounts/me/').data
        self.assertIs(me['is_admin'], True)
        self.client.patch('/api/accounts/me/', {'is_admin': False}, format='json')
        self.assertTrue(Account.objects.get(email='admin@unal.edu.co').is_admin)

    def test_admin_list_is_read_from_settings(self):
        with override_settings(ADMIN_EMAILS=['otra@unal.edu.co']):
            self.assertTrue(services.is_admin_email('Otra@unal.edu.co'))
            self.assertFalse(services.is_admin_email('admin@unal.edu.co'))
