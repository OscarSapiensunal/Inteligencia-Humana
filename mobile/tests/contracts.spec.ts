import { expect, test } from '@playwright/test';
import { createHttpRepositories } from '../src/data/repositories';

const originalFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = originalFetch; });

function fixture() {
  const calls: { path: string; method: string; body: unknown }[] = [];
  const responses: Response[] = [];
  const saved: unknown[] = [];
  globalThis.fetch = async (url, init) => {
    expect(new Headers(init?.headers).has('Authorization')).toBe(true);
    calls.push({
      path: String(url).replace('https://api.invalid', ''),
      method: init!.method!,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return responses.shift() ?? new Response(null, { status: 204 });
  };
  const api = createHttpRepositories('https://api.invalid', {
    load: async () => ({ access: 'test', refresh: 'test' }),
    save: async value => { saved.push(value); },
  });
  return { api, calls, responses, saved };
}

test('contratos de paginación, edición y disponibilidad', async () => {
  const { api, calls, responses } = fixture();
  responses.push(Response.json({ count: 0, page: 1, page_size: 12, results: [] }));
  expect(await api.posts.listPage({}, 1, 12)).toEqual({ count: 0, page: 1, pageSize: 12, results: [] });
  await api.profiles.searchTutorsPage({ weekday: '0' }, 2, 12);
  await api.posts.update('1', '2', { subjectId: '5' });
  await api.profiles.saveTutorProfile('1', {
    active: true, bio: '', subjectIds: ['5'],
    availability: [0, 3].map(weekday => ({ weekday, id: String(weekday), startTime: '10:00', endTime: '12:00' })),
  });
  expect(calls.map(c => c.path)).toEqual(['/posts/?page=1&page_size=12', '/tutors/?weekday=0&page=2&page_size=12',
    '/posts/2/', '/accounts/me/tutor-profile/']);
  expect(calls[2]).toMatchObject({ method: 'PATCH', body: { subject_id: '5' } });
  expect(calls[3].body).toMatchObject({ availability: [{ weekdays: [0, 3], start_time: '10:00', end_time: '12:00' }] });
});

test('asistencia, apelación, avisos y confirmación de pago usan los contratos de Django', async () => {
  const { api, calls } = fixture();
  await api.sessions.reportAttendance('1', '2', '3', false);
  await api.sessions.appealAbsence('1', '4', '  Prueba de apelación  ');
  await api.notifications.markRead('5');
  await api.payments.confirmPost('6');
  expect(calls).toEqual([
    { method: 'POST', path: '/sessions/2/attendance/', body: { account_id: '3', attended: false } },
    { method: 'POST', path: '/attendance/reports/4/appeal/', body: { text: 'Prueba de apelación' } },
    { method: 'POST', path: '/notifications/5/read/', body: undefined },
    { method: 'POST', path: '/payments/confirm/', body: { post_id: '6' } },
  ]);
});

test('una caída temporal conserva la sesión y los errores no se descargan', async () => {
  const { api, responses, saved } = fixture();
  responses.push(new Response(null, { status: 503 }), new Response(null, { status: 404 }),
    Response.json({ code: 'FORBIDDEN', detail: 'Sin permiso' }, { status: 403 }));
  await expect(api.auth.currentAccount()).rejects.toMatchObject({ code: 'HTTP_503' });
  await expect(api.posts.get('7')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(api.profiles.exportMyData('csv')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  globalThis.fetch = async () => { throw new Error('offline'); };
  await expect(api.auth.currentAccount()).rejects.toMatchObject({ code: 'NETWORK' });
  expect(saved).toEqual([]);
});

test('dos solicitudes con sesión vencida comparten renovación y cierran la sesión una sola vez', async () => {
  const { api, saved } = fixture();
  let renewals = 0;
  let expired = 0;
  const unsubscribe = api.auth.onSessionExpired!(() => { expired++; });
  globalThis.fetch = async url => {
    if (String(url).endsWith('/auth/token/refresh/')) renewals++;
    return new Response(null, { status: 401 });
  };
  const results = await Promise.allSettled([api.notifications.list(), api.sessions.mine('1')]);
  unsubscribe();
  expect(results.map(r => r.status)).toEqual(['rejected', 'rejected']);
  expect(renewals).toBe(1);
  expect(expired).toBe(1);
  expect(saved).toEqual([null]);
  expect(await api.auth.currentAccount()).toBeNull();
});
