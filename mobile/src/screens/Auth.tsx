import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { isInstitutionalEmail } from '@/domain/rules';
import { useSession } from '~/application/SessionContext';
import { useAction } from '~/application/useAsync';
import { useCatalog } from '~/application/useCatalog';
import { googleEnabled } from '~/data/google';
import { Button, Check, Chip, Copy, Failed, Field, Go, Header, Notice, Page, Paper, Row } from '~/ui/components';
import { GoogleButton } from '~/ui/GoogleButton';
import { safeReturn } from '~/ui/navigation';

export function Login() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const to = safeReturn(from);
  const router = useRouter();
  const session = useSession();
  const [email, setEmail] = useState('');
  const [validation, setValidation] = useState('');
  const [googleError, setGoogleError] = useState('');
  const signIn = useAction(async (credential: string, method: 'google' | 'email') => {
    const result = method === 'google'
      ? await session.signInWithGoogle(credential) : await session.emailSignIn!(credential);
    if (result.status === 'needs-sign-up') router.replace({ pathname: '/registro', params: { from: to } });
  });
  const demo = useAction(async () => { await session.demoSignIn?.(); });
  const submit = () => {
    setGoogleError(''); setValidation('');
    if (!isInstitutionalEmail(email)) { setValidation('Usa tu correo @unal.edu.co.'); return; }
    void signIn.run(email.trim(), 'email');
  };
  if (session.account) return <Redirect href={to} />;
  return <Page><View style={{ width: '100%', maxWidth: 530, alignSelf: 'center', gap: 20 }}>
    <Header title="Ingresa a Inteligencia Humana" subtitle="Usa tu cuenta institucional para aprender, enseñar y agendar tutorías." />
    <Paper>
      {session.sessionError && <Failed error={session.sessionError} retry={session.retrySession} />}
      <GoogleButton pending={signIn.pending} onError={setGoogleError}
        onCredential={(credential) => { setGoogleError(''); void signIn.run(credential, 'google'); }} />
      {session.emailSignIn && <>
        <Field label="Correo institucional" placeholder="nombre@unal.edu.co" value={email}
          onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email"
          returnKeyType="go" onSubmitEditing={submit} error={validation} />
        <Button pending={signIn.pending} onPress={submit}>Ingresar con correo</Button>
      </>}
      {session.demoSignIn && <Button tone="ghost" pending={demo.pending} onPress={() => { void demo.run(); }}>Probar con cuenta de ejemplo</Button>}
      {(!session.emailSignIn && !session.demoSignIn && !googleEnabled) &&
        <Notice>El acceso institucional por Google requiere configurar una compilación de desarrollo de esta app.</Notice>}
      {(signIn.error || googleError || demo.error) && <Failed error={signIn.error || googleError || demo.error || ''} />}
      <Go to="/cartelera" tone="ghost">Explorar la cartelera</Go>
    </Paper>
  </View></Page>;
}

export function Register() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const to = safeReturn(from);
  const { pendingSignUp, completeSignUp, account } = useSession();
  const { categories, error, reload } = useCatalog();
  const [name, setName] = useState(pendingSignUp?.fullName ?? '');
  const [faculty, setFaculty] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const create = useAction(completeSignUp);
  if (account) return <Redirect href={to} />;
  if (!pendingSignUp) return <Redirect href={{ pathname: '/ingresar', params: { from: to } }} />;
  return <Page><View style={{ width: '100%', maxWidth: 530, alignSelf: 'center', gap: 20 }}>
    <Header title="Crea tu cuenta" subtitle={pendingSignUp.institutionalEmail} />
    <Paper>
      <Field label="Nombre completo" value={name} onChangeText={setName} maxLength={120} autoComplete="name"
        error={submitted && name.trim().length < 3 ? 'Escribe al menos 3 caracteres.' : undefined} />
      <Field label="Facultad (opcional)" value={faculty} onChangeText={setFaculty} maxLength={80} />
      <Copy variant="label">Áreas de interés (opcional)</Copy>
      <Row>{categories.map((x) => <Chip key={x.id} selected={interests.includes(x.id)}
        onPress={() => setInterests((ids) => ids.includes(x.id) ? ids.filter((id) => id !== x.id) : [...ids, x.id])}>{x.name}</Chip>)}</Row>
      {error && <Failed error={error} retry={reload} />}
      <Copy variant="caption">Tu nombre y facultad se muestran en la plataforma. Tu correo institucional se comparte con participantes de una tutoría agendada para que puedan coordinarla.</Copy>
      <Check value={consent} onChange={setConsent}>Autorizo el tratamiento de mis datos personales para prestar el servicio de tutorías, según la Ley 1581 de 2012.</Check>
      {submitted && !consent && <Notice error>Debes dar tu autorización para continuar.</Notice>}
      {create.error && <Failed error={create.error} />}
      <Button pending={create.pending} onPress={async () => {
        setSubmitted(true);
        if (!consent || name.trim().length < 3) return;
        await create.run({ fullName: name.trim(), faculty: faculty.trim(), interestCategoryIds: interests, consent });
      }}>Crear cuenta</Button>
      <Go to={{ pathname: '/ingresar', params: { from: to } }} tone="ghost">Volver al ingreso</Go>
    </Paper>
  </View></Page>;
}
