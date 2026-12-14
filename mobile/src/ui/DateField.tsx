import { useState } from 'react';
import { Platform } from 'react-native';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Button, Field } from './components';
import { c } from './theme';

type DateFieldProps = {
  label: string;
  value: string;
  onChange(value: string): void;
  mode: 'date' | 'time';
  error?: string;
};
const pad = (part: number) => String(part).padStart(2, '0');

export function DateField({ label, value, onChange, mode, error }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const date = mode === 'date' ? new Date(`${value}T12:00:00`) : new Date(`2000-01-01T${value}:00`);
  return <>
    <Field label={label} value={value} onChangeText={onChange} error={error}
      placeholder={mode === 'date' ? 'AAAA-MM-DD' : 'HH:MM'} maxLength={mode === 'date' ? 10 : 5} />
    {Platform.OS !== 'web' && <Button tone="ghost" icon={mode === 'date' ? 'calendar-outline' : 'time-outline'}
      onPress={() => setOpen(!open)}>{open ? 'Cerrar selector' : mode === 'date' ? 'Elegir fecha' : 'Elegir hora'}</Button>}
    {open && <DateTimePicker mode={mode} value={Number.isNaN(+date) ? new Date() : date} accentColor={c.pen}
      themeVariant="light" locale="es_CO" is24Hour display={Platform.OS === 'ios' ? 'spinner' : 'default'}
      positiveButton={{ label: 'Elegir' }} negativeButton={{ label: 'Cancelar' }}
      onDismiss={() => setOpen(false)} onValueChange={(_, selected) => {
        onChange(mode === 'date'
          ? `${selected.getFullYear()}-${pad(selected.getMonth() + 1)}-${pad(selected.getDate())}`
          : `${pad(selected.getHours())}:${pad(selected.getMinutes())}`);
        if (Platform.OS === 'android') setOpen(false);
      }} />}
  </>;
}
