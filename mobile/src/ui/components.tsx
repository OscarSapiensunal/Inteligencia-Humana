import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { initials } from '@/ui/lib/format';
import { c, font } from './theme';

type Variant = 'body' | 'muted' | 'label' | 'title' | 'section' | 'card' | 'hero' | 'caption';
export function Copy({ children, variant = 'body', color }: { children: ReactNode; variant?: Variant; color?: string }) {
  const heading = ['title', 'section', 'card', 'hero'].includes(variant);
  return <Text accessibilityRole={heading ? 'header' : undefined} style={[styles.text, styles[variant], color ? { color } : null]}>{children}</Text>;
}

export function Page({ children, refresh }: { children: ReactNode; refresh?: ReactNode }) {
  const { width } = useWindowDimensions();
  const inset = width >= 700 ? 32 : width < 360 ? 14 : 20;
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={[styles.page, { paddingHorizontal: inset }]}>
          {children}
          {refresh}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Header({ title, subtitle, tag }: { title: string; subtitle?: string; tag?: string }) {
  return <View style={styles.header}>
    {tag ? <Copy variant="label" color={c.pen}>{tag}</Copy> : null}
    <Copy variant="title">{title}</Copy>
    {subtitle ? <Copy variant="muted">{subtitle}</Copy> : null}
  </View>;
}

export function Paper({ children, accent }: { children: ReactNode; accent?: string }) {
  return <View style={[styles.paper, accent ? { borderTopWidth: 3, borderTopColor: accent } : null]}>{children}</View>;
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Columns({ children }: { children: ReactNode[] }) {
  const { width } = useWindowDimensions();
  return <View style={width >= 720 ? styles.columns : styles.stack}>
    {children.map((child, index) => <View style={width >= 720 ? styles.column : styles.stack} key={index}>{child}</View>)}
  </View>;
}

type ButtonProps = {
  children: string;
  onPress: () => void;
  tone?: 'primary' | 'ghost' | 'danger' | 'highlight';
  disabled?: boolean;
  pending?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
};
export function Button({ children, onPress, disabled, pending, tone = 'primary', icon }: ButtonProps) {
  const solid = tone === 'primary';
  const fg = solid ? c.paper : tone === 'highlight' ? c.ink : tone === 'danger' ? c.danger : c.pen;
  return <Pressable accessibilityRole="button" accessibilityLabel={children} accessibilityState={{ disabled: disabled || pending, busy: pending }}
    disabled={disabled || pending} onPress={onPress}
    style={({ pressed }) => [styles.button, solid && styles.primary, tone === 'highlight' && styles.highlight, tone === 'danger' && styles.dangerButton,
      (disabled || pending) && styles.disabled, pressed && styles.pressed]}>
    {pending ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
    <Text style={[styles.buttonText, { color: fg }]}>{children}</Text>
  </Pressable>;
}

export function Go({ to, ...props }: Omit<ButtonProps, 'onPress'> & { to: Href }) {
  const router = useRouter();
  return <Button {...props} onPress={() => router.push(to)} />;
}

export function Notice({ children, error, success }: { children: ReactNode; error?: boolean; success?: boolean }) {
  return <View accessibilityLiveRegion={error ? 'assertive' : 'polite'} style={[styles.notice, error && styles.error, success && styles.success]}>
    <Copy color={error ? c.danger : success ? c.ok : c.ink}>{children}</Copy>
  </View>;
}

export function Load({ label = 'Cargando…' }: { label?: string }) {
  return <View style={styles.row} accessibilityRole="progressbar"><ActivityIndicator color={c.pen} /><Copy variant="muted">{label}</Copy></View>;
}

export function Failed({ error, retry }: { error: Error | string; retry?: () => void }) {
  return <View style={styles.stack}><Notice error>{typeof error === 'string' ? error : error.message}</Notice>
    {retry && <Button tone="ghost" onPress={retry}>Reintentar</Button>}</View>;
}

export function Field({ label, error, hint, ...props }: TextInputProps & { label: string; error?: string; hint?: string }) {
  return <View style={styles.field}>
    <Copy variant="label">{label}</Copy>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={c.soft}
      style={[styles.input, props.multiline && styles.multiline, error && { borderColor: c.danger }, props.style]} />
    {hint ? <Copy variant="caption">{hint}</Copy> : null}
    {error ? <Copy variant="caption" color={c.danger}>{error}</Copy> : null}
  </View>;
}

type Option<T extends string> = { value: T; label: string; disabled?: boolean };
export function Pills<T extends string>({ value, options, onChange }: { value: T; options: Option<T>[]; onChange: (value: T) => void }) {
  return <Row>{options.map((item) => (
    <Chip key={item.value} selected={item.value === value} disabled={item.disabled}
      onPress={() => onChange(item.value)}>{item.label}</Chip>
  ))}</Row>;
}

export function Chip({ children, onPress, selected, disabled }: { children: string; onPress: () => void; selected?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} aria-pressed={selected} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.chip, selected && styles.selected, disabled && styles.disabled, pressed && styles.pressed]}>
    <Text style={[styles.chipText, selected && { color: c.strong }]}>{children}</Text>
  </Pressable>;
}

export function Pick<T extends string>({ label, value, options, onChange, error, placeholder = 'Selecciona una opción' }: {
  label: string; value: T; options: Option<T>[]; onChange(v: T): void; error?: string; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  return <View style={styles.field}>
    <Copy variant="label">{label}</Copy>
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={[styles.input, styles.picker, error && { borderColor: c.danger }]}>
      <Text style={[styles.text, styles.grow]}>{options.find((o) => o.value === value)?.label ?? placeholder}</Text>
      <Ionicons name="chevron-down" size={18} color={c.pen} />
    </Pressable>
    {error ? <Copy variant="caption" color={c.danger}>{error}</Copy> : null}
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.scrim}>
        <View accessibilityViewIsModal style={styles.sheet}>
          <Copy variant="section">{label}</Copy>
          <ScrollView keyboardShouldPersistTaps="handled">
            {options.map((o) => <Pressable key={o.value} accessibilityRole="button" accessibilityState={{ selected: o.value === value, disabled: o.disabled }}
              disabled={o.disabled} style={[styles.option, o.value === value && styles.selected]} onPress={() => { onChange(o.value); setOpen(false); }}>
              <Copy>{o.label}</Copy>
              {o.value === value && <Ionicons name="checkmark" color={c.pen} size={20} />}
            </Pressable>)}
            {!options.length && <Copy variant="muted">No hay opciones disponibles.</Copy>}
          </ScrollView>
          <Button tone="ghost" onPress={() => setOpen(false)}>Cerrar</Button>
        </View>
      </View>
    </Modal>
  </View>;
}

export function Check({ value, onChange, children }: { value: boolean; onChange(value: boolean): void; children: string }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} style={styles.check}
    onPress={() => onChange(!value)}>
    <Ionicons name={value ? 'checkbox' : 'square-outline'} color={c.pen} size={24} />
    <Text style={[styles.text, styles.grow]}>{children}</Text>
  </Pressable>;
}

export function Avatar({ name }: { name: string }) {
  return <View style={styles.avatar}><Copy variant="label" color={c.strong}>{initials(name)}</Copy></View>;
}

export function Tag({ children, tone = 'blue' }: { children: string; tone?: 'blue' | 'yellow' }) {
  return <View style={[styles.tag, tone === 'yellow' && { backgroundColor: '#fff0c8' }]}><Copy variant="caption" color={c.ink}>{children}</Copy></View>;
}

export function Rule() { return <View style={styles.rule} />; }

export const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: c.wall },
  scroll: { flexGrow: 1 },
  page: { alignSelf: 'center', width: '100%', maxWidth: 1120, paddingVertical: 24, gap: 24 },
  header: { gap: 8 },
  text: { fontFamily: font.regular, color: c.ink, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  body: {},
  muted: { color: c.soft },
  caption: { color: c.soft, fontSize: 13, lineHeight: 18, fontFamily: font.medium },
  label: { fontFamily: font.bold, fontSize: 14, lineHeight: 20 },
  title: { fontFamily: font.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.1 },
  hero: { fontFamily: font.display, fontSize: 44, lineHeight: 45, letterSpacing: -1.5 },
  section: { fontFamily: font.display, fontSize: 23, lineHeight: 28, letterSpacing: -0.5 },
  card: { fontFamily: font.display, fontSize: 19, lineHeight: 24 },
  stack: { gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9 },
  columns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 20 },
  column: { flexBasis: '46%', flexGrow: 1, minWidth: 0, gap: 14 },
  paper: { backgroundColor: c.paper, borderWidth: 1, borderColor: c.line, padding: 16, gap: 14,
    boxShadow: '0px 3px 12px rgba(21,26,77,0.07)' },
  button: { minHeight: 46, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 6, flexDirection: 'row',
    justifyContent: 'center', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: c.pen, backgroundColor: c.paper },
  buttonText: { fontFamily: font.bold, fontSize: 14, lineHeight: 19, textAlign: 'center', flexShrink: 1 },
  primary: { backgroundColor: c.pen },
  highlight: { backgroundColor: c.pin, borderColor: c.ink },
  dangerButton: { borderColor: '#ecbdb7' },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.52 },
  notice: { padding: 12, backgroundColor: c.light, borderStartWidth: 3, borderStartColor: c.accent },
  error: { backgroundColor: c.error, borderStartColor: c.danger },
  success: { backgroundColor: c.success, borderStartColor: c.ok },
  field: { gap: 6 },
  input: { minHeight: 47, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, borderRadius: 6, paddingHorizontal: 12,
    paddingVertical: 10, color: c.ink, fontFamily: font.regular, fontSize: 16 },
  multiline: { minHeight: 104, textAlignVertical: 'top' },
  picker: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  chip: { minHeight: 44, borderWidth: 1, borderRadius: 6, borderColor: c.line, backgroundColor: c.paper,
    paddingHorizontal: 10, paddingVertical: 8, justifyContent: 'center', maxWidth: '100%' },
  chipText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: c.ink },
  selected: { backgroundColor: c.light, borderColor: c.pen },
  check: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 47, height: 47, backgroundColor: c.light, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  tag: { backgroundColor: c.light, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 3 },
  rule: { height: 1, backgroundColor: c.grid },
  scrim: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#151a4d65' },
  sheet: { backgroundColor: c.paper, width: '100%', maxWidth: 460, maxHeight: '80%', borderRadius: 12, padding: 18, gap: 12 },
  option: { minHeight: 48, borderBottomWidth: 1, borderColor: c.grid, paddingHorizontal: 10, paddingVertical: 9,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
});
