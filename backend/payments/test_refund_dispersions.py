"""Devolución de un pago: API de Reembolsos de Wompi y, si Wompi la rechaza, Pagos a Terceros al celular de quien pagó.

Ningún caso toca la red: `requests` se simula para la API de Reembolsos y para Pagos a Terceros.
Corre con: DB_ENGINE=sqlite python manage.py test payments.test_refund_dispersions
"""
from unittest import mock

import requests
from django.test import override_settings

from accounts import services as account_services
from tutoring import services as tutoring_services

from . import dispersions, services
from .models import Payment
from .test_payouts_webhook import EVENTS_SECRET, PAYOUT_PROPERTIES, TX_PROPERTIES, URL, signed
from .test_wompi_dispersions import BANKS, CREDS, NO_CREDS, RESOLVED, FakeWompi, Resp, created
from .tests import KEYS, PaymentBase

REFUND_422 = Resp(422, {'error': {'type': 'INVALID_REQUEST', 'reason': 'Reembolsos no habilitados para el comercio',
                                  'messages': {'transaction_id': ['no permitido']}}})
REFUND_OK = Resp(201, {'data': {'id': 1523, 'status': 'APPROVED'}})
NEQUI_REJECTED = Resp(400, {'code': 'EXC_010', 'message': 'Banco no permitido para esta cuenta'})
BREB_NOT_KEY = Resp(422, {'code': 'EXC_034', 'message': 'Sin llave'})
ADMIN_PASSWORD = 'una-clave-larga-y-unica-1'


class Wire:
    """Simula las dos APIs de Wompi. Reembolsos: `refund` (una respuesta, o una excepción). Pagos a Terceros: `payouts`."""

    def __init__(self, refund=REFUND_422, payouts=None):
        self.refund = refund
        self.refund_calls = []
        self.payouts = FakeWompi(payouts or {('GET', '/banks'): [BANKS], ('POST', '/payouts'): [created('ref-1')]})

    def __call__(self, method, url, **kwargs):
        if '/refunds' in url:
            self.refund_calls.append(kwargs)
            if isinstance(self.refund, Exception):
                raise self.refund
            return self.refund
        return self.payouts(method, url, **kwargs)

    def payout_posts(self):
        return self.payouts.posts('/payouts')


@override_settings(**KEYS, **CREDS, WOMPI_PAYOUTS_EVENTS_SECRET=EVENTS_SECRET)
class RefundDispersionBase(PaymentBase):
    def setUp(self):
        super().setUp()
        dispersions.reset_cache()
        self.admin, _ = account_services.create_local_admin('admin', ADMIN_PASSWORD)
        self.learner.phone = '300 123 4567'
        self.learner.save(update_fields=['phone'])
        self.checkout()
        self.payment = self.pay()
        with self.captureOnCommitCallbacks(execute=True):
            tutoring_services.cancel_session(self.learner, self.session.pk)
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.refund_status, 'PENDING')

    def attempt(self, wire):
        """Pulsa «Devolver con Wompi» con la API de Reembolsos y Pagos a Terceros simuladas por `wire`."""
        with mock.patch('payments.wompi.requests.post', side_effect=lambda url, **kw: wire('POST', url, **kw)), \
                mock.patch('payments.dispersions.requests.post', side_effect=lambda url, **kw: wire('POST', url, **kw)), \
                mock.patch('payments.dispersions.requests.get', side_effect=lambda url, **kw: wire('GET', url, **kw)):
            services.attempt_refund(self.payment.pk)
        self.payment.refresh_from_db()

    def assert_no_dispersion(self, wire):
        self.assertEqual(wire.payout_posts(), [])
        self.payment.refresh_from_db()
        self.assertIsNone(self.payment.refund_dispersion_attempted_at)


class RefundFallbackTests(RefundDispersionBase):
    def test_wompi_refund_accepted_never_disperses(self):
        wire = Wire(refund=REFUND_OK)
        self.attempt(wire)
        self.assertEqual((self.payment.refund_status, self.payment.refund_id), ('REFUNDED', '1523'))
        self.assertEqual(self.payment.refund_error, '')
        self.assert_no_dispersion(wire)

    def test_api_422_then_nequi_accepted_marks_refunded(self):
        wire = Wire(refund=REFUND_422, payouts={('GET', '/banks'): [BANKS], ('POST', '/payouts'): [created('nequi-1')]})
        self.attempt(wire)
        self.assertEqual((self.payment.refund_status, self.payment.refund_id), ('REFUNDED', 'nequi-1'))
        self.assertEqual(self.payment.refund_error, '')
        self.assertIsNotNone(self.payment.refunded_at)
        self.assertIsNotNone(self.payment.refund_dispersion_attempted_at)
        posts = wire.payout_posts()
        self.assertEqual(len(posts), 1)
        body, headers = posts[0]['body'], posts[0]['headers']
        self.assertEqual(body['reference'], f'ih-refund-{self.payment.pk}-nequi')
        self.assertEqual(headers['idempotency-key'], f'ih-refund-{self.payment.pk}-nequi')
        tx = body['transactions'][0]
        self.assertEqual((tx['bankId'], tx['accountNumber'], tx['amount']), ('bank-nequi', '3001234567', 2500000))
        self.assertEqual((tx['name'], tx['email']), ('Aprendiz Uno', 'aprendiz@unal.edu.co'))

    def test_api_422_nequi_fails_then_breb_accepted_marks_refunded(self):
        wire = Wire(refund=REFUND_422, payouts={
            ('GET', '/banks'): [BANKS],
            ('POST', '/payouts'): [NEQUI_REJECTED, created('breb-1')],
            ('POST', '/breb/keys/resolve'): [RESOLVED],
        })
        self.attempt(wire)
        self.assertEqual((self.payment.refund_status, self.payment.refund_id), ('REFUNDED', 'breb-1'))
        posts = wire.payout_posts()
        self.assertEqual([p['body']['reference'] for p in posts],
                         [f'ih-refund-{self.payment.pk}-nequi', f'ih-refund-{self.payment.pk}-breb'])
        self.assertEqual(posts[1]['body']['transactions'][0]['key'], '3001234567')
        self.assertEqual(posts[1]['headers']['idempotency-key'], f'ih-refund-{self.payment.pk}-breb')

    def test_everything_fails_stays_pending_with_the_detail(self):
        wire = Wire(refund=REFUND_422, payouts={
            ('GET', '/banks'): [BANKS],
            ('POST', '/payouts'): [NEQUI_REJECTED],
            ('POST', '/breb/keys/resolve'): [BREB_NOT_KEY],
        })
        self.attempt(wire)
        self.assertEqual(self.payment.refund_status, 'PENDING')
        error = self.payment.refund_error
        self.assertIn('Wompi respondió 422.', error)
        self.assertIn('Reembolsos no habilitados para el comercio', error)
        self.assertIn('Nequi:', error)
        self.assertIn('Bre-B:', error)
        self.assertIn('Devuélvelo a mano', error)
        self.assertIsNotNone(self.payment.refund_dispersion_attempted_at)

    def test_retrying_never_sends_twice(self):
        wire = Wire(refund=REFUND_422, payouts={
            ('GET', '/banks'): [BANKS],
            ('POST', '/payouts'): [NEQUI_REJECTED, created('breb-1')],
            ('POST', '/breb/keys/resolve'): [RESOLVED],
        })
        self.attempt(wire)  # Nequi rechazado, Bre-B aceptado: queda REFUNDED
        calls = (len(wire.refund_calls), len(wire.payout_posts()))
        self.attempt(wire)
        self.assertEqual((len(wire.refund_calls), len(wire.payout_posts())), calls)
        self.assertEqual(self.payment.refund_status, 'REFUNDED')

    def test_a_second_try_after_a_failed_dispersion_does_not_send_again(self):
        wire = Wire(refund=REFUND_422, payouts={
            ('GET', '/banks'): [BANKS],
            ('POST', '/payouts'): [NEQUI_REJECTED],
            ('POST', '/breb/keys/resolve'): [BREB_NOT_KEY],
        })
        self.attempt(wire)
        posts_before = len(wire.payout_posts())
        refund_calls_before = len(wire.refund_calls)
        self.attempt(wire)
        self.assertEqual(len(wire.payout_posts()), posts_before)
        self.assertEqual(len(wire.refund_calls), refund_calls_before)  # ni siquiera se repite la API
        self.assertEqual(self.payment.refund_status, 'PENDING')
        self.assertIn('ya se intentó', self.payment.refund_error.lower())

    def test_uncertain_nequi_failure_does_not_try_breb(self):
        wire = Wire(refund=REFUND_422, payouts={
            ('GET', '/banks'): [BANKS],
            ('POST', '/payouts'): [Resp(503, {'message': 'caído'})],
            ('POST', '/breb/keys/resolve'): [RESOLVED],
        })
        self.attempt(wire)
        self.assertEqual(self.payment.refund_status, 'PENDING')
        self.assertEqual(len([c for c in wire.payouts.calls if c['path'].startswith('/breb')]), 0)
        self.assertIn('No sabemos si Wompi envió el dinero', self.payment.refund_error)

    def test_without_the_payers_phone_it_stays_for_manual_refund(self):
        self.learner.phone = ''
        self.learner.save(update_fields=['phone'])
        wire = Wire(refund=REFUND_422)
        self.attempt(wire)
        self.assertEqual(self.payment.refund_status, 'PENDING')
        self.assertIn('celular', self.payment.refund_error)
        self.assertIn('Wompi respondió 422.', self.payment.refund_error)
        self.assert_no_dispersion(wire)

    def test_with_an_invalid_phone_it_stays_for_manual_refund(self):
        self.learner.phone = '+1 555 0100'
        self.learner.save(update_fields=['phone'])
        wire = Wire(refund=REFUND_422)
        self.attempt(wire)
        self.assertEqual(self.payment.refund_status, 'PENDING')
        self.assert_no_dispersion(wire)

    def test_without_payouts_credentials_it_stays_pending_with_a_clear_reason(self):
        wire = Wire(refund=REFUND_422)
        with override_settings(**NO_CREDS):
            self.attempt(wire)
        self.assertEqual(self.payment.refund_status, 'PENDING')
        self.assertIn('no tiene credenciales', self.payment.refund_error)
        self.assert_no_dispersion(wire)

    def test_wompi_500_is_not_dispersed_because_the_refund_may_have_happened(self):
        wire = Wire(refund=Resp(500, {'error': {'reason': 'Error interno'}}))
        self.attempt(wire)
        self.assertEqual(self.payment.refund_status, 'PENDING')
        self.assertIn('Wompi respondió 500.', self.payment.refund_error)
        self.assertIn('No se envió por Pagos a Terceros', self.payment.refund_error)
        self.assert_no_dispersion(wire)

    def test_read_timeout_is_not_dispersed(self):
        wire = Wire(refund=requests.ReadTimeout('lento'))
        self.attempt(wire)
        self.assertEqual(self.payment.refund_status, 'PENDING')
        self.assert_no_dispersion(wire)

    def test_connect_timeout_never_reached_wompi_so_it_falls_back(self):
        wire = Wire(refund=requests.ConnectTimeout('sin conexión'),
                    payouts={('GET', '/banks'): [BANKS], ('POST', '/payouts'): [created('nequi-2')]})
        self.attempt(wire)
        self.assertEqual((self.payment.refund_status, self.payment.refund_id), ('REFUNDED', 'nequi-2'))

    def test_the_wompi_error_detail_is_truncated_and_has_no_secrets(self):
        body = {'error': {'reason': 'Llave prv_test_FAKE no válida', 'messages': {'amount': ['x' * 900]}}}
        wire = Wire(refund=Resp(422, body))
        with override_settings(**NO_CREDS):
            self.attempt(wire)
        self.assertLessEqual(len(self.payment.refund_error), 500)
        self.assertNotIn('prv_test_FAKE', self.payment.refund_error)
        self.assertIn('Llave [oculto] no válida', self.payment.refund_error)
        self.assertIn('no tiene credenciales', self.payment.refund_error)  # el motivo sigue al final

    def test_a_refund_that_is_already_done_is_not_touched(self):
        wire = Wire(refund=REFUND_OK)
        self.attempt(wire)
        self.attempt(wire)
        self.assertEqual(len(wire.refund_calls), 1)
        self.assertEqual(self.payment.refund_status, 'REFUNDED')


class RefundDispersionWebhookTests(RefundDispersionBase):
    """El veredicto de Pagos a Terceros sobre una devolución: se aplica al pago, sin duplicar ni reenviar."""

    def sent_by_nequi(self):
        wire = Wire(refund=REFUND_422, payouts={('GET', '/banks'): [BANKS], ('POST', '/payouts'): [created('nequi-1')]})
        self.attempt(wire)
        self.assertEqual(self.payment.refund_status, 'REFUNDED')
        return wire

    def tx_event(self, status, *, payout_id='nequi-1', amount=None):
        tx = {'id': 'tx-1', 'payoutId': payout_id, 'status': status, 'currency': 'COP',
              'amountInCents': self.payment.amount_in_cents if amount is None else amount}
        return signed({'event': 'transaction.updated', 'data': {'transaction': tx}, 'timestamp': 1781055930000},
                      TX_PROPERTIES, EVENTS_SECRET)

    def lot_event(self, status, *, amount=None, reference=None):
        lot = {'id': 'nequi-1', 'reference': reference or f'ih-refund-{self.payment.pk}-nequi', 'status': status,
               'currency': 'COP', 'amountInCents': self.payment.amount_in_cents if amount is None else amount}
        return signed({'event': 'payout.updated', 'data': {'payout': lot}, 'timestamp': 1781055128600},
                      PAYOUT_PROPERTIES, EVENTS_SECRET)

    def post_event(self, event):
        self.client.force_authenticate(None)
        return self.client.post(URL, event, format='json')

    def test_a_failed_dispersion_reopens_the_refund_with_the_reason_and_never_resends(self):
        wire = self.sent_by_nequi()
        event = self.lot_event('FAILED')
        event['data']['payout']['failureReason'] = {'code': 'C01', 'description': 'Cuenta inactiva'}
        self.assertEqual(self.post_event(signed(event, PAYOUT_PROPERTIES, EVENTS_SECRET)).status_code, 200)
        self.payment.refresh_from_db()
        self.assertEqual((self.payment.refund_status, self.payment.refund_verdict), ('PENDING', 'FAILED'))
        self.assertIn('Cuenta inactiva', self.payment.refund_error)
        self.assertIsNone(self.payment.refunded_at)
        posts = len(wire.payout_posts())
        self.attempt(wire)  # reintento del administrador: no vuelve a dispersar
        self.assertEqual(len(wire.payout_posts()), posts)

    def test_a_confirmed_dispersion_records_the_verdict_once(self):
        self.sent_by_nequi()
        self.assertEqual(self.post_event(self.tx_event('APPROVED')).status_code, 200)
        self.payment.refresh_from_db()
        self.assertEqual((self.payment.refund_status, self.payment.refund_verdict), ('REFUNDED', 'CONFIRMED'))
        refunded_at = self.payment.refunded_at
        self.assertEqual(self.post_event(self.tx_event('APPROVED')).status_code, 200)  # repetido
        self.payment.refresh_from_db()
        self.assertEqual((self.payment.refund_verdict, self.payment.refunded_at), ('CONFIRMED', refunded_at))

    def test_a_later_contrary_verdict_is_logged_and_ignored(self):
        self.sent_by_nequi()
        self.post_event(self.tx_event('APPROVED'))
        self.post_event(self.tx_event('FAILED'))
        self.payment.refresh_from_db()
        self.assertEqual((self.payment.refund_status, self.payment.refund_verdict), ('REFUNDED', 'CONFIRMED'))

    def test_lot_event_with_the_reference_finds_the_payment_when_the_id_is_not_saved_yet(self):
        self.sent_by_nequi()
        Payment.objects.filter(pk=self.payment.pk).update(refund_id='')
        self.post_event(self.lot_event('TOTAL_PAYMENT'))
        self.payment.refresh_from_db()
        self.assertEqual(self.payment.refund_verdict, 'CONFIRMED')

    def test_an_amount_that_does_not_match_is_ignored(self):
        self.sent_by_nequi()
        self.post_event(self.tx_event('FAILED', amount=1))
        self.payment.refresh_from_db()
        self.assertEqual((self.payment.refund_status, self.payment.refund_verdict), ('REFUNDED', ''))

    def test_a_pending_status_changes_nothing(self):
        self.sent_by_nequi()
        self.post_event(self.lot_event('PROCESSING'))
        self.payment.refresh_from_db()
        self.assertEqual((self.payment.refund_status, self.payment.refund_verdict), ('REFUNDED', ''))
