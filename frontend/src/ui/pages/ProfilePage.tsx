import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { useRepositories } from '@/application/RepositoriesContext';
import { useSession } from '@/application/SessionContext';
import { useAction } from '@/application/useAsync';
import { useCatalog } from '@/application/useCatalog';
import { toDate } from '@/domain/rules';
import type { AvailabilitySlot } from '@/domain/types';
import { Avatar, Button, Notice, TextArea, TextField } from '@/ui/components/controls';
import { formatDay, formatRange } from '@/ui/lib/format';
import s from './ProfilePage.module.css';

export function ProfilePage() {
  const { account, setAccount } = useSession();
  const { profiles } = useRepositories();
  const { categories, subjects } = useCatalog();
  const location = useLocation();
  const tp = account!.tutorProfile;

  const [active, setActive] = useState(tp?.active ?? false);
  const [bio, setBio] = useState(tp?.bio ?? '');
  const [subjectIds, setSubjectIds] = useState<string[]>(tp?.subjectIds ?? []);
  const [slots, setSlots] = useState<AvailabilitySlot[]>(tp?.availability ?? []);
  const [slot, setSlot] = useState({ date: '', from: '14:00', to: '16:00' });
  const [saved, setSaved] = useState(false);
  const save = useAction(profiles.saveTutorProfile);

  useEffect(() => {
    if (location.hash === '#tutor') document.getElementById('tutor')?.scrollIntoView({ block: 'start' });
  }, [location.hash]);

  const toggleSubject = (id: string) =>
    setSubjectIds((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));

  const addSlot = () => {
    if (!slot.date) return;
    const startsAt = toDate(slot.date, slot.from);
    const endsAt = toDate(slot.date, slot.to);
    if (endsAt <= startsAt) return;
    setSlots((xs) => [...xs, { id: `new-${Date.now()}`, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() }]
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const r = await save.run(account!.id, { active, bio: bio.trim(), subjectIds, availability: slots });
    if (r.ok) { setAccount(r.value); setSaved(true); }
  };

  const a = account!;
  return (
    <div className={`container ${s.page}`}>
      <header className={s.head}>
        <Avatar name={a.fullName} />
        <div>
          <h1 className={s.title}>{a.fullName}</h1>
          <p className={s.muted}>{a.institutionalEmail}{a.faculty ? `, Facultad de ${a.faculty}` : ''}</p>
        </div>
      </header>

      <form id="tutor" className={s.form} onSubmit={submit}>
        <div className={s.switchRow}>
          <div>
            <h2 className={s.h2}>Perfil de tutor</h2>
            <p className={s.muted}>Con el perfil activo puedes postularte a solicitudes y publicar clases. Sigues pudiendo pedir tutorías con la misma cuenta.</p>
          </div>
          <label className={s.switch}>
            <input type="checkbox" role="switch" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>{active ? 'Activo' : 'Inactivo'}</span>
          </label>
        </div>

        <fieldset className={s.fieldset} disabled={!active}>
          <TextArea label="Presentación" value={bio} maxLength={600}
            hint="Qué estudias, qué has enseñado antes, cómo explicas."
            onChange={(e) => setBio(e.target.value)} />

          <div>
            <p className={s.label} id="materias-label">Materias que puedes enseñar</p>
            {categories.map((c) => (
              <div key={c.id} className={s.group} role="group" aria-labelledby={`cat-${c.id}`}>
                <p id={`cat-${c.id}`} className={s.groupName}>{c.name}</p>
                <div className={s.chips}>
                  {subjects.filter((x) => x.categoryId === c.id).map((x) => (
                    <button key={x.id} type="button" className={s.chip} aria-pressed={subjectIds.includes(x.id)}
                      onClick={() => toggleSubject(x.id)}>
                      {x.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div>
            <p className={s.label}>Disponibilidad</p>
            <p className={s.muted}>Franjas en las que puedes dar tutorías. Se muestran en tu perfil público.</p>
            {slots.length ? (
              <ul className={s.slots}>
                {slots.map((x) => (
                  <li key={x.id}>
                    <span>{formatDay(x.startsAt)}, {formatRange(x.startsAt, x.endsAt)}</span>
                    <button type="button" className={s.remove} onClick={() => setSlots((xs) => xs.filter((y) => y.id !== x.id))}>
                      Quitar<span className="visually-hidden"> franja del {formatDay(x.startsAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className={s.addSlot}>
              <TextField label="Día" type="date" value={slot.date} onChange={(e) => setSlot({ ...slot, date: e.target.value })} />
              <TextField label="Desde" type="time" value={slot.from} onChange={(e) => setSlot({ ...slot, from: e.target.value })} />
              <TextField label="Hasta" type="time" value={slot.to} onChange={(e) => setSlot({ ...slot, to: e.target.value })} />
              <Button tone="ghost" onClick={addSlot} disabled={!slot.date}>Agregar franja</Button>
            </div>
          </div>
        </fieldset>

        {save.error ? <Notice tone="error">{save.error}</Notice> : null}
        {saved ? <Notice tone="success">Perfil guardado.</Notice> : null}
        <Button type="submit" tone="primary" disabled={save.pending}>{save.pending ? 'Guardando…' : 'Guardar perfil'}</Button>
      </form>
    </div>
  );
}
