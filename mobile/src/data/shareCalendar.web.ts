import type { CalendarEvent } from '@/domain/calendar';
import { icsText } from './calendarLinks';

export async function shareCalendar(event: CalendarEvent) {
  const url = URL.createObjectURL(new Blob([icsText(event)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${event.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
