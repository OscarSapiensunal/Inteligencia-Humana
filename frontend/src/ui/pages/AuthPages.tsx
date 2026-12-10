import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useRepositories } from '@/application/RepositoriesContext';
import { useSession } from '@/application/SessionContext';
import { useAction } from '@/application/useAsync';
import { useCatalog } from '@/application/useCatalog';
import { Button, Notice, SelectField, TextField } from '@/ui/components/controls';
import { GoogleSignInButton } from '@/ui/components/GoogleSignInButton';
import s from './AuthPages.module.css';

const FACULTIES = [
  'Artes', 'Ciencias', 'Ciencias Agrarias', 'Ciencias Económicas', 'Ciencias Humanas',
  'Derecho, Ciencias Políticas y Sociales', 'Enfermería', 'Ingeniería', 'Medicina',
  'Medicina Veterinaria y de Zootecnia', 'Odontología',
];

function useReturnTo() {
  const location = useLocation();
  return (location.state as { from?: string } | null)?.from ?? '/cartelera';
}

export function LoginPage() {
  const { signInWithGoogle, emailSignIn, demoSignIn } = useSession();
  const { identity } = useRepositories();
  const navigate = useNavigate();
  const returnTo = useReturnTo();
  const google = useAction(signInWithGoogle);
  const demo = useAction(demoSignIn ?? (async () => { throw new Error('Sin demo.'); }));
  const byEmail = useAction(emailSignIn ?? (async () => { throw new Error('Sin ingreso por correo.'); }));
  const [email, setEmail] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  const afterSignIn = (r: Awaited<ReturnType<typeof google.run>>) => {
    if (!r.ok) return;
    if (r.value.status === 'signed-in') navigate(returnTo, { replace: true });
    else navigate('/registro', { replace: true, state: { from: returnTo } });
  };

  const onCredential = async (credential: string) => {
    setLoadError(null);
    afterSignIn(await google.run(credential));
  };

  const onEmail = async (e: FormEvent) => {
    e.preventDefault();
    afterSignIn(await byEmail.run(email));
  };

  // Solo en desarrollo con datos de ejemplo: permite probar el flujo sin un ID de cliente real.
  useEffect(() => {
    if (!import.meta.env.DEV || !demoSignIn) return;
    const fn = (e: Event) => { void onCredential((e as CustomEvent<string>).detail); };
    window.addEventListener('ih:test-google-credential', fn);
    return () => window.removeEventListener('ih:test-google-credential', fn);
  });

  const error = google.error ?? loadError ?? demo.error ?? byEmail.error;
  const pending = google.pending || demo.pending || byEmail.pending;

  return (
    <div className={`container ${s.page}`}>
      <div className={s.card}>
        <h1 className={s.title}>Ingresar</h1>
        <p className={s.lede}>
          Con tu cuenta de la Nacional, la misma de tu correo @unal.edu.co. No creas otra contraseña.
        </p>

        {identity.enabled ? (
          <GoogleSignInButton onCredential={onCredential} onError={setLoadError} />
        ) : !emailSignIn ? (
          <Notice>El ingreso con Google no está configurado en esta versión.</Notice>
        ) : null}

        {demoSignIn ? (
          <div className={s.demo}>
            <Button tone="ghost" block disabled={pending}
              onClick={async () => { if ((await demo.run()).ok) navigate(returnTo, { replace: true }); }}>
              Entrar como Valeria (demo)
            </Button>
            <p>Cuenta de demostración con datos de ejemplo. No da acceso a cuentas reales.</p>
          </div>
        ) : null}
        {emailSignIn ? (
          <form className={s.emailForm} onSubmit={onEmail}>
            <TextField label="Correo institucional" type="email" autoComplete="email" value={email}
              placeholder="usuario@unal.edu.co" onChange={(e) => setEmail(e.target.value)} required />
            <Button type="submit" tone={identity.enabled ? 'ghost' : 'primary'} block disabled={pending}>
              Ingresar con mi correo
            </Button>
            <p className={s.fine}>Ingreso de desarrollo: no verifica que el correo sea tuyo.</p>
          </form>
        ) : null}
        {pending ? <p className={s.status} role="status">Ingresando…</p> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}

        <p className={s.fine}>
          La primera vez te pediremos autorización para tratar tus datos (Ley 1581 de 2012) y qué te interesa aprender.
        </p>
      </div>
    </div>
  );
}

/** Primer ingreso: completar perfil y dar consentimiento (HU-01). */
export function RegisterPage() {
  const { pendingSignUp, completeSignUp } = useSession();
  const { categories } = useCatalog();
  const navigate = useNavigate();
  const returnTo = useReturnTo();
  const [fullName, setFullName] = useState(pendingSignUp?.fullName ?? '');
  const [faculty, setFaculty] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState(false);
  const action = useAction(completeSignUp);

  if (!pendingSignUp) return <Navigate to="/ingresar" replace />;

  const nameError = fullName.trim().length < 3 ? 'Escribe tu nombre completo.' : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (nameError || !consent) return;
    const r = await action.run({ fullName, faculty: faculty || undefined, interestCategoryIds: interests, consent });
    if (r.ok) navigate(returnTo, { replace: true });
  };

  return (
    <div className={`container ${s.page}`}>
      <form className={s.card} onSubmit={submit} noValidate>
        <h1 className={s.title}>Crea tu cuenta</h1>
        <p className={s.lede}>
          Entraste como <strong>{pendingSignUp.institutionalEmail}</strong>. Una sola cuenta para pedir tutorías y, si quieres, darlas.
        </p>
        <TextField label="Nombre completo" autoComplete="name" value={fullName}
          hint="Así te verán tutores y estudiantes." error={touched ? nameError : undefined}
          onChange={(e) => setFullName(e.target.value)} />
        <SelectField label="Facultad (opcional)" value={faculty} onChange={(e) => setFaculty(e.target.value)}>
          <option value="">Prefiero no decirlo</option>
          {FACULTIES.map((f) => <option key={f}>{f}</option>)}
        </SelectField>

        <fieldset className={s.interests}>
          <legend>¿Qué te interesa?</legend>
          {categories.map((c) => (
            <label key={c.id} className={s.check}>
              <input type="checkbox" checked={interests.includes(c.id)}
                onChange={() => setInterests((xs) => (xs.includes(c.id) ? xs.filter((x) => x !== c.id) : [...xs, c.id]))} />
              <span>{c.name}</span>
            </label>
          ))}
        </fieldset>

        <label className={s.check}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Autorizo el tratamiento de mis datos personales para usar la plataforma, según la Ley 1581 de 2012.
            Mi nombre y correo solo se comparten con las personas con quienes agende una tutoría.
          </span>
        </label>
        {touched && !consent ? <Notice tone="error">Para crear la cuenta necesitamos tu autorización.</Notice> : null}
        {action.error ? <Notice tone="error">{action.error}</Notice> : null}

        <Button type="submit" tone="primary" block disabled={action.pending}>
          {action.pending ? 'Creando cuenta…' : 'Crear cuenta'}
        </Button>
      </form>
    </div>
  );
}
