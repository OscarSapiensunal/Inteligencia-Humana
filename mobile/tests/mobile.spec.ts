import { readFile } from 'node:fs/promises';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const api = process.env.IH_TEST_API_URL ?? 'http://127.0.0.1:8000/api';
const specs = { learner: 'demo.aquintero@unal.edu.co', tutor: 'demo.jcastano@unal.edu.co' };

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });

async function signIn(page: Page, email: string, from = '/mis-tutorias') {
  await page.goto('/ingresar?from=' + encodeURIComponent(from));
  await field(page, 'Correo institucional').fill(email);
  await button(page, 'Ingresar con correo').click();
  await expect(page).toHaveURL(new RegExp(from + '$'));
}

async function token(request: APIRequestContext, email: string) {
  const res = await request.post(`${api}/auth/email/`, { data: { email } });
  expect(res.ok()).toBeTruthy();
  return (await res.json() as { access: string }).access;
}

async function subjectId(request: APIRequestContext, name: string) {
  const subjects = await (await request.get(`${api}/subjects/`)).json() as { id: string; name: string }[];
  const found = subjects.find((subject) => subject.name === name);
  expect(found).toBeDefined();
  return found!.id;
}

const title = (prefix: string) => `${prefix} ${Date.now().toString(36)}`;

async function checkWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const width = innerWidth;
    return Array.from(document.querySelectorAll('input, [role="button"], [role="link"], [role="tab"]')).filter((item) => {
      const rect = item.getBoundingClientRect();
      return rect.width > 0 && (rect.left < -1 || rect.right > width + 1);
    }).length;
  })).toBe(0);
}

test('cartelera y tutores se adaptan a teléfonos y tabletas', async ({ page }, info) => {
  const exceptions: string[] = [];
  page.on('pageerror', (error) => exceptions.push(error.message));
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Lo que no entiendes/ })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`inicio-${width}.png`) });
    await field(page, 'Buscar en la cartelera').fill('Guitarra');
    await button(page, 'Buscar').click();
    await expect(page).toHaveURL(/\/cartelera\?q=Guitarra/);
    await expect(heading(page, 'Cartelera')).toBeVisible();
    await expect(page.getByRole('link', { name: /guitarra/i }).first()).toBeVisible();
    await checkWidth(page);
    await page.screenshot({ path: info.outputPath(`cartelera-${width}.png`) });
  }
  await page.goto('/tutores');
  await field(page, 'Buscar tutor').fill('Julián');
  await page.getByRole('link', { name: 'Julián Castaño' }).click();
  await expect(heading(page, 'Disponibilidad')).toBeVisible();
  expect(exceptions).toEqual([]);
});

test('registro, consentimiento, sesión persistente, roles y salida', async ({ page }, info) => {
  const email = `mobile.qa.${Date.now()}@unal.edu.co`;
  await page.goto('/perfil');
  await expect(page).toHaveURL(/\/ingresar/);
  await field(page, 'Correo institucional').fill('ajeno@example.com');
  await button(page, 'Ingresar con correo').click();
  await expect(page.getByText('Usa tu correo @unal.edu.co.')).toBeVisible();
  await field(page, 'Correo institucional').fill(email);
  await button(page, 'Ingresar con correo').click();
  await expect(heading(page, 'Crea tu cuenta')).toBeVisible();
  await field(page, 'Nombre completo').fill('Estudiante de pruebas');
  await button(page, 'Crear cuenta').click();
  await expect(page.getByText('Debes dar tu autorización para continuar.')).toBeVisible();
  await page.getByRole('checkbox', { name: /Autorizo/ }).click();
  await button(page, 'Crear cuenta').click();
  await expect(heading(page, 'Estudiante de pruebas')).toBeVisible();
  await page.reload();
  await expect(heading(page, 'Estudiante de pruebas')).toBeVisible();

  await page.evaluate(() => {
    const key = 'ih-mobile-preview-session';
    const session = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...session, access: 'expired-for-refresh-test' }));
  });
  const refreshed = page.waitForResponse((response) => response.url().endsWith('/auth/token/refresh/') && response.ok());
  await page.reload();
  await refreshed;
  await expect(heading(page, 'Estudiante de pruebas')).toBeVisible();

  await page.getByRole('checkbox', { name: 'Perfil de tutor activo' }).click();
  await button(page, 'Cálculo integral').click();
  await field(page, 'Presentación').fill('Perfil creado para comprobar la app móvil.');
  await button(page, 'Agregar franja').click();
  await button(page, 'Guardar perfil').click();
  await expect(page.getByText('Perfil guardado.')).toBeVisible();
  await button(page, 'Enseño').click();
  await expect(button(page, 'Enseño')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(button(page, 'Enseño')).toHaveAttribute('aria-pressed', 'true');
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await checkWidth(page);
    await page.screenshot({ path: info.outputPath(`perfil-${width}.png`) });
  }
  await button(page, 'Cerrar sesión').click();
  await button(page, 'Confirmar salida').click();
  await expect(heading(page, 'Ingresa a Inteligencia Humana')).toBeVisible();
  await page.goto('/perfil');
  await expect(page).toHaveURL(/\/ingresar/);
});

test('solicitud abierta, postulación, retiro, elección, calendario y cancelación', async ({ page, browser }, info) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await signIn(page, specs.learner, '/publicar');
  await checkWidth(page);
  await page.screenshot({ path: info.outputPath('publicar-320.png') });
  await button(page, 'Materia').click();
  await button(page, 'Cálculo integral').click();
  const name = title('Repaso de cálculo integral');
  await field(page, 'Qué necesitas').fill(name);
  await button(page, 'Virtual').click();
  await field(page, 'Desde').fill('09:00');
  await field(page, 'Hasta').fill('10:00');
  await button(page, 'Publicar solicitud').click();
  await expect(page).toHaveURL(/\/publicaciones\/\d+$/);
  await expect(heading(page, name)).toBeVisible();
  const postUrl = page.url();
  const tutor = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(tutor, specs.tutor, new URL(postUrl).pathname);
  const apply = async () => {
    await field(tutor, '¿Por qué puedes ayudar?').fill('Puedo explicar integración por partes con ejercicios.');
    await tutor.getByRole('checkbox', { name: /Acepto la fecha/ }).click();
    await button(tutor, 'Enviar postulación').click();
    await expect(heading(tutor, 'Postulación enviada')).toBeVisible();
  };
  await apply();
  await button(tutor, 'Retirar postulación').click();
  await expect(heading(tutor, 'Postularme')).toBeVisible();
  await apply();
  await tutor.close();
  await page.reload();
  await button(page, 'Elegir a Julián').click();
  await button(page, 'Confirmar y agendar').click();
  await button(page, 'Ver agenda').click();
  await expect(heading(page, 'Agenda')).toBeVisible();
  await expect(heading(page, name)).toBeVisible();
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await checkWidth(page);
    await page.screenshot({ path: info.outputPath(`agenda-${width}.png`) });
  }
  const saved = page.waitForEvent('download');
  await button(page, 'Exportar .ics').click();
  const file = await saved;
  expect(file.suggestedFilename()).toMatch(/\.ics$/);
  const invite = (await readFile((await file.path())!, 'utf8')).replace(/\r\n /g, '');
  expect(invite).toContain('BEGIN:VCALENDAR');
  expect(invite).toContain(`SUMMARY:Tutoría: ${name}`);
  expect(invite).toContain(`mailto:${specs.tutor}`);
  await button(page, 'Cancelar tutoría').click();
  await button(page, 'Confirmar cancelación').click();
  await expect(heading(page, 'Historial')).toBeVisible();
  await expect(page.getByText(/^Cancelada ·/)).toBeVisible();
});

test('solicitud directa respeta la franja y permite aceptar o rechazar', async ({ page, browser }) => {
  await signIn(page, specs.learner);
  for (const accept of [false, true]) {
    await page.goto('/tutores');
    await field(page, 'Buscar tutor').fill('Julián');
    await page.getByRole('link', { name: 'Julián Castaño', exact: true }).click();
    const name = title(accept ? 'Tutoría directa aceptada' : 'Tutoría directa rechazada');
    await field(page, 'Qué necesitas').fill(name);
    if (!accept) {
      await field(page, 'Desde').fill('06:00');
      await button(page, 'Enviar solicitud').click();
      await expect(page.getByText('Elige un horario dentro de una de las franjas disponibles del tutor.')).toBeVisible();
      await field(page, 'Desde').fill('14:00');
    }
    await button(page, 'Enviar solicitud').click();
    await expect(heading(page, 'Esperando al tutor')).toBeVisible();
    const directUrl = page.url();
    const tutor = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await signIn(tutor, specs.tutor);
    await expect(heading(tutor, 'Solicitudes para ti')).toBeVisible();
    await tutor.goto(directUrl);
    await button(tutor, accept ? 'Aceptar y agendar' : 'Rechazar').click();
    await expect(heading(tutor, accept ? 'Agendada' : 'Rechazada')).toBeVisible();
    await tutor.close();
    await page.reload();
    await expect(heading(page, accept ? 'Agendada' : 'Rechazada')).toBeVisible();
    if (accept) {
      await button(page, 'Ver agenda').click();
      await expect(heading(page, name)).toBeVisible();
    }
  }
});

test('ofertas grupales, cupo inmediato y conflicto real de horario', async ({ page, request, browser }) => {
  await signIn(page, specs.tutor, '/publicar');
  await button(page, 'Doy clase').click();
  await button(page, 'Materia').click();
  await button(page, 'Cálculo diferencial').click();
  const name = title('Clase grupal de cálculo');
  await field(page, 'Qué vas a enseñar').fill(name);
  await button(page, 'Virtual').click();
  await field(page, 'Desde').fill('10:00');
  await field(page, 'Hasta').fill('11:00');
  await field(page, 'Cupo').fill('2');
  await button(page, 'Publicar oferta').click();
  await expect(page).toHaveURL(/\/publicaciones\/\d+$/);
  await expect(heading(page, name)).toBeVisible();
  const url = new URL(page.url()).pathname;
  const learner = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(learner, specs.learner, url);
  await learner.getByRole('checkbox', { name: /Acepto la fecha/ }).click();
  await button(learner, 'Tomar el cupo').click();
  await expect(heading(learner, 'Tienes un cupo')).toBeVisible();
  await page.reload();
  await expect(heading(page, 'Inscritos (1/2)')).toBeVisible();

  const post = await (await request.get(`${api}/posts/${url.split('/').at(-1)}/`)).json();
  const created = await request.post(`${api}/posts/`, {
    headers: { Authorization: `Bearer ${await token(request, 'demo.smora@unal.edu.co')}` },
    data: { type: 'OFFER', subject_id: await subjectId(request, 'Física mecánica'), title: title('Oferta simultánea'),
      modality: 'VIRTUAL', capacity: 2, price: 0, starts_at: post.starts_at, ends_at: post.ends_at },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  await learner.goto('/publicaciones/' + (await created.json()).id);
  await learner.getByRole('checkbox', { name: /Acepto la fecha/ }).click();
  await button(learner, 'Tomar el cupo').click();
  await expect(learner.getByText(/se cruza/i)).toBeVisible();
  await learner.close();
});
