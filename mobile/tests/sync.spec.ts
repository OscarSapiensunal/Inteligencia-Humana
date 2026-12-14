import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function demo(page: Page, path: string) {
  await page.goto('/ingresar?from=' + encodeURIComponent(path));
  await button(page, 'Probar con cuenta de ejemplo').click();
  await expect(page).toHaveURL(new RegExp(path + '$'));
}

async function session(page: Page, mode: 'active' | 'absent' | 'completed' | 'closed') {
  await demo(page, '/mis-tutorias');
  await page.evaluate(mode => {
    const db = JSON.parse(localStorage.getItem('ih-mobile-demo')!);
    const post = db.posts.find((p: { id: string }) => p.id === 'p-6');
    const hour = 3600000;
    post.startsAt = new Date(Date.now() - (mode === 'closed' ? 51 : 2) * hour).toISOString();
    post.endsAt = new Date(Date.now() + (mode === 'active' ? 1 : mode === 'closed' ? -49 : -1) * hour).toISOString();
    if (mode !== 'active') db.sessions.find((s: { id: string }) => s.id === 'ts-6').status = 'COMPLETED';
    if (mode === 'absent') db.attendance = [{
      sessionId: 'ts-6', reporterId: 'a-sebastian', attendeeId: 'a-valeria', attended: false, createdAt: new Date().toISOString(),
    }];
    localStorage.setItem('ih-mobile-demo', JSON.stringify(db));
  }, mode);
  await page.reload();
}

test('asistencia en curso, confirmación y persistencia', async ({ page }) => {
  await session(page, 'active');
  await expect(page.getByText('En curso', { exact: true })).toBeVisible();
  await button(page, 'No asistió').click();
  await expect(button(page, 'Confirmar que no asistió')).toBeVisible();
  await button(page, 'Volver').click();
  await button(page, 'Asistió').click();
  await expect(page.getByText(/Respondiste que/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Respondiste que/)).toBeVisible();
  await expect(button(page, 'Asistió')).toHaveCount(0);
});

test('una ausencia impide reseñar y admite una apelación válida', async ({ page }) => {
  await session(page, 'absent');
  const submit = button(page, 'Apelar la marca');
  await expect(submit).toBeDisabled();
  await expect(button(page, 'Enviar reseña')).toHaveCount(0);
  await page.getByLabel('Por qué la marca no es correcta').fill('Estuve en la sesión completa.');
  await submit.click();
  await expect(page.getByText(/Apelación en revisión/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Apelación en revisión/)).toBeVisible();
  await expect(submit).toHaveCount(0);
});

test('fuera de 48 horas solo queda la reseña y se envía una vez', async ({ page }) => {
  await session(page, 'closed');
  await expect(button(page, 'Enviar reseña')).toBeDisabled();
  await expect(button(page, 'No asistió')).toHaveCount(0);
  await page.getByText('5', { exact: true }).first().click();
  await button(page, 'Enviar reseña').click();
  await expect(page.getByText('Reseña enviada.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Reseña enviada.')).toBeVisible();
});

test('edición de publicación propia y persistencia', async ({ page }) => {
  await demo(page, '/publicaciones/p-9');
  await button(page, 'Editar publicación').click();
  await page.getByLabel('Qué necesitas').fill('Nuevo título para química');
  await button(page, 'Guardar cambios').click();
  await expect(page.getByText('Nuevo título para química')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Nuevo título para química')).toBeVisible();
});

test('perfil semanal y descarga privada en ambos formatos', async ({ page }) => {
  await demo(page, '/perfil');
  await expect(page.getByText(/Lunes · 14:00/)).toBeVisible();
  for (const ext of ['json', 'csv']) {
    const download = page.waitForEvent('download');
    await button(page, 'Descargar en ' + ext.toUpperCase()).click();
    expect((await download).suggestedFilename()).toBe('mis-datos.' + ext);
  }
});

test('pago simulado al elegir tutor y bloqueo de campos con postulaciones', async ({ page }) => {
  await demo(page, '/publicaciones/p-9');
  await button(page, 'Editar publicación').click();
  await expect(page.getByText(/Ya hay inscritos o pagos/)).toBeVisible();
  await expect(page.getByLabel('Pago total de la sesión (COP)')).toHaveCount(0);
  await button(page, 'Cancelar').click();
  await page.getByRole('button', { name: /Elegir a Sebastián/ }).click();
  await page.getByRole('button', { name: /Simular pago de/ }).click();
  await expect(button(page, 'Ver agenda')).toBeVisible();
});

test('avisos actualizan el contador tras leerlos', async ({ page }) => {
  await demo(page, '/mis-tutorias');
  await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('ih-mobile-demo')!);
    const post = db.posts.find((p: { id: string }) => p.id === 'p-6');
    post.startsAt = new Date(Date.now() + 1800000).toISOString();
    post.endsAt = new Date(Date.now() + 5400000).toISOString();
    localStorage.setItem('ih-mobile-demo', JSON.stringify(db));
  });
  await page.reload();
  await button(page, 'Avisos (1)').click();
  await button(page, 'Marcar todos como leídos').click();
  await expect(button(page, 'Marcar como leído')).toHaveCount(0);
  await button(page, 'Ocultar avisos').click();
  await expect(button(page, 'Avisos (0)')).toBeVisible();
});

test('cartelera paginada vuelve al inicio al filtrar y distingue el vacío', async ({ page }) => {
  await demo(page, '/cartelera');
  await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('ih-mobile-demo')!);
    for (let index = 0; index < 16; index++) {
      db.posts.push({ ...db.posts[0], id: 'extra-' + index, title: 'Ejemplo de paginación ' + index });
    }
    localStorage.setItem('ih-mobile-demo', JSON.stringify(db));
  });
  await page.reload();
  await button(page, 'Siguiente').click();
  await expect(button(page, 'Anterior')).toBeEnabled();
  await page.getByLabel('Buscar publicaciones').fill('xyzsinresultadosxyz');
  await expect(page.getByText('No hay publicaciones que coincidan con tu búsqueda.')).toBeVisible();
  await expect(button(page, 'Anterior')).toHaveCount(0);
});

test('una publicación inexistente permite volver sin ofrecer reintentos', async ({ page }) => {
  await page.goto('/publicaciones/no-existe');
  await expect(button(page, 'Volver a la cartelera')).toBeVisible();
  await expect(button(page, 'Reintentar')).toHaveCount(0);
});

test('perfil antiguo con fechas conserva las franjas al pasar al formato semanal', async ({ page }) => {
  await demo(page, '/perfil');
  await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('ih-mobile-demo')!);
    db.accounts[0].tutorProfile.availability = [{
      id: 'legacy', startsAt: '2026-12-15T19:00:00Z', endsAt: '2026-12-15T20:00:00Z',
    }];
    localStorage.setItem('ih-mobile-demo', JSON.stringify(db));
  });
  await page.reload();
  await expect(page.getByText('Martes · 14:00 a 15:00')).toBeVisible();
});

test('editar una publicación antigua conserva el precio inferior al nuevo mínimo', async ({ page }) => {
  await demo(page, '/publicaciones/p-9');
  await page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem('ih-mobile-demo')!);
    db.posts.find((post: { id: string }) => post.id === 'p-9').price = 12000;
    localStorage.setItem('ih-mobile-demo', JSON.stringify(db));
  });
  await page.reload();
  await button(page, 'Editar publicación').click();
  await page.getByLabel('Qué necesitas').fill('Revisar el método ion electrón');
  await button(page, 'Guardar cambios').click();
  await expect(page.getByText('Revisar el método ion electrón')).toBeVisible();
});

test('el teléfono es obligatorio al guardarlo en el perfil', async ({ page }) => {
  await demo(page, '/perfil');
  const phone = page.getByLabel('Teléfono', { exact: true });
  await phone.fill('');
  await button(page, 'Guardar teléfono').click();
  await expect(page.getByText(/Escribe tu teléfono/)).toBeVisible();
  await phone.fill('3000000000');
  await button(page, 'Guardar teléfono').click();
  await expect(page.getByText('Teléfono guardado.')).toBeVisible();
  await page.reload();
  await expect(phone).toHaveValue('3000000000');
});
