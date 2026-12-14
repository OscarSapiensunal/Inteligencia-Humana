import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { DomainError } from '@/domain/rules';
import type { CalendarEvent } from '@/domain/calendar';
import { icsText } from './calendarLinks';

export async function shareCalendar(event: CalendarEvent) {
  if (!(await isAvailableAsync())) throw new DomainError('SHARING', 'Compartir archivos no está disponible en este dispositivo.');
  const file = new File(Paths.cache, `${event.id}.ics`);
  await file.write(icsText(event));
  await shareAsync(file.uri, { mimeType: 'text/calendar', UTI: 'com.apple.ical.ics', dialogTitle: 'Exportar tutoría' });
}
