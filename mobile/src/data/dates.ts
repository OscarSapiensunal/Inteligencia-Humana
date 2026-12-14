import { validatePostDraft as validate } from '@/domain/rules';
import type { DirectRequestDraft, PostDraft } from '@/domain/rules';
import type { AvailabilitySlot } from '@/domain/types';

const zone = 'America/Bogota';
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function localParts(date: string | Date) {
  const p = Object.fromEntries(parts.formatToParts(new Date(date)).map(({ type, value }) => [type, value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export function slotDate(date: string, time: string): Date {
  const value = new Date(`${date}T${time}:00-05:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || Number.isNaN(+value)) return new Date(NaN);
  const actual = localParts(value);
  return actual.date === date && actual.time === time ? value : new Date(NaN);
}

export const tomorrow = () => localParts(new Date(Date.now() + 86400000)).date;
export const formatDay = (date: string) => new Intl.DateTimeFormat('es-CO', {
  timeZone: zone, weekday: 'long', day: 'numeric', month: 'long',
}).format(new Date(date));
const clock = new Intl.DateTimeFormat('es-CO', { timeZone: zone, hour: 'numeric', minute: '2-digit' });
export const formatRange = (a: string, b: string) => `${clock.format(new Date(a))} a ${clock.format(new Date(b))}`;

export function validatePostDraft(draft: PostDraft) {
  // Las reglas compartidas interpretan sus entradas en la zona del dispositivo.
  // Se valida la forma allí y se comprueba la agenda real en horario de Bogotá.
  const errors = validate(draft, new Date(0));
  const start = slotDate(draft.date, draft.startTime);
  const end = slotDate(draft.date, draft.endTime);
  if (draft.date && Number.isNaN(+slotDate(draft.date, '12:00'))) errors.date = 'Usa una fecha válida (AAAA-MM-DD).';
  else if (Number.isNaN(+start)) errors.startTime ??= 'Usa una hora válida (HH:MM).';
  else if (Number.isNaN(+end)) errors.endTime ??= 'Usa una hora válida (HH:MM).';
  else if (end <= start) errors.endTime = 'La hora de fin debe ser posterior a la de inicio.';
  else {
    delete errors.endTime;
    if (+start <= Date.now()) errors.date = 'La sesión debe ser en el futuro.';
  }
  if (!Number.isInteger(draft.capacity)) errors.capacity = 'Indica un cupo entero.';
  return errors;
}

export function validateDirectRequest(draft: DirectRequestDraft, slots: AvailabilitySlot[]) {
  const errors = validatePostDraft({ ...draft, type: 'REQUEST', capacity: 1 });
  if (!errors.date && !errors.startTime && !errors.endTime
    && !slots.some(s => (s.weekday === null || s.weekday === weekdayOf(draft.date))
      && s.startTime.slice(0, 5) <= draft.startTime && draft.endTime <= s.endTime.slice(0, 5))) {
    errors.startTime = 'Elige un horario dentro de una de las franjas disponibles del tutor.';
  }
  return errors;
}

export const weekdayOf = (date: string) => (slotDate(date, '12:00').getUTCDay() + 6) % 7;

export function nextDate(slot: AvailabilitySlot, now: number) {
  for (let offset = 0; offset <= 7; offset++) {
    const date = localParts(new Date(now + offset * 86400000)).date;
    if ((slot.weekday === null || weekdayOf(date) === slot.weekday)
      && +slotDate(date, slot.startTime.slice(0, 5)) > now) return date;
  }
  return '';
}
