import { exportData } from '~/data/exportData';
import { useState } from 'react';
import { View } from 'react-native';
import { validateAccountDetails } from '@/domain/rules';
import type { ActiveRole } from '@/domain/types';
import { mergeSlots, slotsForDays, WEEKDAY_NAMES } from '@/domain/weekdaySlots';
import { useAction } from '~/application/useAsync';
import { useCatalog } from '~/application/useCatalog';
import { useRepositories } from '~/application/RepositoriesContext';
import { useSession } from '~/application/SessionContext';
import { slotDate } from '~/data/dates';
import { Avatar, Button, Check, Chip, Columns, Copy, Failed, Field, Header, Notice, Page, Paper, Pills, Row, Rule } from '~/ui/components';
import { RequireAccount } from '~/ui/navigation';
import { c } from '~/ui/theme';
import { WhenFields } from './Drafts';

export function Profile() {
  const { account } = useSession();
  return <RequireAccount><ProfileForm key={account?.id} /></RequireAccount>;
}

function ProfileForm() {
  const { account, setAccount, logout } = useSession();
  const { profiles } = useRepositories();
  const { categories, subjects, error, reload } = useCatalog();
  const a = account!;
  const profile = a.tutorProfile;
  const [phone, setPhone] = useState(a.phone ?? '');
  const [detailsTouched, setDetailsTouched] = useState(false);
  const [detailsSaved, setDetailsSaved] = useState(false);
  const saveDetails = useAction(profiles.saveAccountDetails);
  const details = { program: a.program ?? '', semester: a.semester ?? null, phone: phone.trim() };
  const phoneError = validateAccountDetails(details).phone;
  const [active, setActive] = useState(profile?.active ?? false);
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [materials, setMaterials] = useState(profile?.subjectIds ?? []);
  const [slots, setSlots] = useState(profile?.availability ?? []);
  const [days, setDays] = useState<number[]>([]);
  const [startTime, setStart] = useState('14:00');
  const [endTime, setEnd] = useState('16:00');
  const [slotError, setSlotError] = useState('');
  const [profileError, setProfileError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const download = useAction(async (format: 'json' | 'csv') => exportData(await profiles.exportMyData(format), format));
  const signOut = useAction(logout);
  const save = useAction(profiles.saveTutorProfile);
  const role = useAction(profiles.setActiveRole);
  const addSlot = () => {
    setSlotError('');
    if (!days.length) { setSlotError('Marca al menos un día de la semana.'); return; }
    if (!(slotDate('2026-01-01', startTime) < slotDate('2026-01-01', endTime))) {
      setSlotError('La hora de fin debe ser posterior a la de inicio.'); return;
    }
    const fresh = slotsForDays(days, startTime, endTime);
    if (fresh.some(s => slots.some(x => (x.weekday === null || s.weekday === x.weekday)
      && s.startTime < x.endTime.slice(0, 5) && s.endTime > x.startTime.slice(0, 5)))) {
      setSlotError('La franja se cruza con otra de tu disponibilidad.'); return;
    }
    setSlots(mergeSlots(slots, fresh));
    setDays([]);
  };
  return <Page>
    <Row><Avatar name={a.fullName} /><View style={{ flex: 1 }}><Header title={a.fullName}
      subtitle={[a.institutionalEmail, a.faculty].filter(Boolean).join(' · ')} /></View></Row>
    <Columns>
      <Paper>
        <Copy variant="section">Mi cuenta</Copy>
        <Copy variant="muted">Elige cómo usas la plataforma.</Copy>
        <Pills<ActiveRole> value={a.activeRole} options={[{ value: 'LEARNER', label: 'Aprendo' }, { value: 'TUTOR', label: 'Enseño' }]}
          onChange={async (v) => {
            setProfileError('');
            if (v === a.activeRole) return;
            if (v === 'TUTOR' && !a.tutorProfile?.active) {
              setProfileError('Activa y guarda tu perfil de tutor para usar el rol Enseño.'); return;
            }
            const r = await role.run(a.id, v);
            if (r.ok) setAccount(r.value);
          }} />
        {(profileError || role.error) && <Notice error>{profileError || role.error}</Notice>}
        <Rule />
        <Field label="Teléfono" value={phone} keyboardType="phone-pad" autoComplete="tel"
          hint="Tus contrapartes pueden verlo mientras la tutoría esté agendada."
          error={detailsTouched ? phoneError : undefined} onChangeText={value => { setPhone(value); setDetailsSaved(false); }} />
        {saveDetails.error && <Failed error={saveDetails.error} />}
        {detailsSaved && <Notice success>Teléfono guardado.</Notice>}
        <Button pending={saveDetails.pending} onPress={async () => {
          setDetailsTouched(true);
          if (phoneError) return;
          const result = await saveDetails.run(a.id, details);
          if (result.ok) { setAccount(result.value); setDetailsSaved(true); }
        }}>Guardar teléfono</Button>
        <Rule />
        <Copy variant="label">Descargar mis datos</Copy>
        <Copy variant="caption">Incluye información personal. Elige un destino privado.</Copy>
        <Row>{(['json', 'csv'] as const).map(format => <Button key={format} tone="ghost" disabled={download.pending}
          onPress={() => download.run(format)}>{`Descargar en ${format.toUpperCase()}`}</Button>)}</Row>
        {download.error && <Failed error={download.error} />}
        <Rule />
        {signOut.error && <Failed error={signOut.error} />}
        {leaving ? <Row><Button tone="danger" pending={signOut.pending} onPress={async () => {
          await signOut.run();
        }}>Confirmar salida</Button><Button tone="ghost" onPress={() => setLeaving(false)}>Volver</Button></Row>
          : <Button tone="ghost" onPress={() => setLeaving(true)}>Cerrar sesión</Button>}
      </Paper>
      <Paper accent={c.accent}>
        <Copy variant="section">Perfil de tutor</Copy>
        <Copy variant="muted">Actívalo para postularte a solicitudes y ofrecer clases con la misma cuenta.</Copy>
        <Check value={active} onChange={(value) => { setActive(value); setSaved(false); }}>Perfil de tutor activo</Check>
        {active && <>
          <Field multiline label="Presentación" value={bio} onChangeText={(v) => { setBio(v); setSaved(false); }} maxLength={600}
            hint="Qué estudias, qué has enseñado antes y cómo explicas." />
          <Copy variant="label">Materias que puedes enseñar</Copy>
          {error && <Failed error={error} retry={reload} />}
          {categories.map((cat) => <View style={{ gap: 7 }} key={cat.id}>
            <Copy variant="caption">{cat.name}</Copy>
            <Row>{subjects.filter((x) => x.categoryId === cat.id).map((x) => <Chip key={x.id} selected={materials.includes(x.id)}
              onPress={() => { setSaved(false); setMaterials((previous) => previous.includes(x.id) ? previous.filter((id) => id !== x.id) : [...previous, x.id]); }}>
              {x.name}
            </Chip>)}</Row>
          </View>)}
          <Rule />
          <Copy variant="section">Disponibilidad</Copy>
          {!slots.length && <Copy variant="muted">Agrega franjas para que otros estudiantes puedan enviarte solicitudes directas.</Copy>}
          {slots.map((x) => <Row key={x.id}>
            <Copy>{x.weekday === null ? 'Todos los días' : WEEKDAY_NAMES[x.weekday]} · {x.startTime.slice(0, 5)} a {x.endTime.slice(0, 5)}</Copy>
            <Button tone="ghost" onPress={() => { setSaved(false); setSlots((previous) => previous.filter((slot) => slot.id !== x.id)); }}>Quitar</Button>
          </Row>)}
          <Row>{WEEKDAY_NAMES.map((name, i) => <Chip key={name} selected={days.includes(i)}
            onPress={() => setDays(prev => prev.includes(i) ? prev.filter(d => d !== i) : [...prev, i])}>{name}</Chip>)}</Row>
          <WhenFields date="" startTime={startTime} endTime={endTime} onStart={setStart} onEnd={setEnd} errors={{}} />
          {slotError ? <Notice error>{slotError}</Notice> : null}
          <Button tone="ghost" onPress={() => { setSaved(false); addSlot(); }}>Agregar franja</Button>
        </>}
        {(saveError || save.error) ? <Failed error={saveError || save.error || ''} /> : null}
        {saved && <Notice success>Perfil guardado.</Notice>}
        <Button pending={save.pending} disabled={role.pending} onPress={async () => {
          setSaved(false); setSaveError('');
          if (active && !materials.length) { setSaveError('Elige al menos una materia que puedas enseñar.'); return; }
          const r = await save.run(a.id, { active, bio: bio.trim(), subjectIds: materials, availability: slots });
          if (r.ok) { setAccount(r.value); setSlots(r.value.tutorProfile?.availability ?? []); setSaved(true); }
        }}>Guardar perfil</Button>
      </Paper>
    </Columns>
  </Page>;
}
