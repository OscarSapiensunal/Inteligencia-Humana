# Inteligencia Humana móvil

App React Native con Expo SDK 58 y Expo Router para las tutorías de la Universidad Nacional de Colombia. Usa el mismo catálogo, cuentas, reglas de negocio y API REST que el frontend web. Mantén `frontend/` y `mobile/` juntos en el repositorio, ya que Metro reutiliza de la web los tipos, reglas, datos de demostración y utilidades de formato.

## Ejecutar

Con Node.js 22.13 o superior, entra a `mobile` y ejecuta:

```sh
npm ci
npm run web
```

Sin archivo local o con `EXPO_PUBLIC_API_URL` vacío, la app arranca con datos ficticios que se guardan en el dispositivo o navegador. En **Ingresar** puedes usar la cuenta de ejemplo. Para probar como otra persona puedes ingresar con otro correo ficticio `@unal.edu.co`.

En iOS o Android puedes abrir la demo o el ingreso de desarrollo por correo con una versión de Expo Go compatible con SDK 58:

```sh
npm start -- --go
```

Para usar una compilación de desarrollo con integración nativa de Google, configura sus clientes OAuth y ejecuta `npx @expo/agent-cli run:ios` o `npx @expo/agent-cli run:android`. Luego usa `npm start -- --dev-client`. La compilación local requiere las herramientas nativas de cada plataforma.

## Conectar la API del equipo

Desde `mobile/`, ejecuta `cp -n .env.example .env.local` y reinicia Expo. El ejemplo incluye la API HTTPS y el cliente web público de Google. Con esta configuración las operaciones afectan a producción. Para volver a la demo deja `EXPO_PUBLIC_API_URL=` en `.env.local` y reinicia Expo.

## Conectar Django local

Desde `backend/`, con las dependencias de Python instaladas, levanta una base local. Para SQLite:

```sh
export DB_ENGINE=sqlite ALLOW_EMAIL_LOGIN=True
export ALLOWED_HOSTS=localhost,127.0.0.1,10.0.2.2
export CORS_ALLOWED_ORIGINS=http://localhost:8081,http://127.0.0.1:8081
python manage.py migrate
python manage.py seed_demo
python manage.py runserver 0.0.0.0:8000
```

Ajusta `EXPO_PUBLIC_API_URL` en `.env.local` y reinicia Expo:

| Entorno | URL de ejemplo |
| --- | --- |
| Vista web o simulador iOS | `http://127.0.0.1:8000/api` |
| Emulador Android | `http://10.0.2.2:8000/api` |
| Teléfono en la misma red | `http://192.168.1.20:8000/api`, con la IP del equipo agregada a `ALLOWED_HOSTS` de Django |
| Backend desplegado | `https://api.129.213.100.174.sslip.io/api` |

Activa `EXPO_PUBLIC_EMAIL_LOGIN=true` solo para desarrollo y úsalo con `ALLOW_EMAIL_LOGIN=True` en Django. En una compilación de desarrollo propia por HTTP local puedes activar `IH_ALLOW_LOCAL_HTTP=true` antes de compilar. Para producción usa HTTPS y deja desactivadas ambas opciones de desarrollo.

Las fechas y horas de las tutorías se presentan en `America/Bogota`, incluso si el dispositivo está en otro huso horario.

### Google y calendario

- Establece `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` con un ID incluido en la lista `GOOGLE_CLIENT_ID` de Django. El token de identidad pasa por la validación de dominio institucional del backend.
- Para iOS, registra el bundle `co.edu.unal.inteligenciahumana` en Google y configura `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`. Para Android, registra el mismo identificador de paquete con el SHA-1 de la firma que se usará. Si pruebas Google en web, agrega su origen a los orígenes JavaScript del cliente web. [Configuración de Google Sign-In con Expo](https://react-native-google-signin.github.io/docs/setting-up/expo)
- Activa Google Calendar API y autoriza el alcance de eventos en el proyecto de Google. La app solicita ese permiso al sincronizar. También permite abrir un evento prellenado o exportar `.ics`. Configura `EXPO_PUBLIC_WEB_URL` para que las invitaciones incluyan un enlace web al detalle de la tutoría.

## APK de Android con EAS

El perfil `preview` genera un APK de distribución interna que usa la API de producción del equipo. El perfil `development` crea un cliente de desarrollo y `production` genera un AAB en Android. [eas.json](eas.json) contiene los valores públicos que Expo incorpora al paquete, incluido el cliente OAuth **web**. El ingreso de prueba por correo queda desactivado y el APK usa HTTPS.

### 1. Confirma la firma con tu compañero

Pídele por un canal privado el keystore original, su contraseña, la contraseña de la clave y el SHA-1 registrado en Google Cloud. Desde `mobile/`, crea `.signing/` y guarda allí `inteligencia-humana.keystore`. Con un JDK instalado puedes comprobar el archivo:

```sh
keytool -list -v -keystore .signing/inteligencia-humana.keystore -alias inteligencia-humana
```

Escribe la contraseña cuando `keytool` la pida. Confirma que el alias corresponde a una entrada con clave privada y que el **SHA-1** coincide con el registrado para el paquete `co.edu.unal.inteligenciahumana` en el cliente Android `936635710364-tjbr0f5nskl69v5977e1o6tibbr628ri.apps.googleusercontent.com`. Confirma que `GOOGLE_CLIENT_ID` en el servidor incluye el ID web indicado en `eas.json`, ya que Django compara la audiencia del token con esa lista. [Configuración de clientes OAuth y SHA-1](https://react-native-google-signin.github.io/docs/setting-up/get-config-file)

### 2. Prepara las credenciales locales

Desde `mobile/`, ejecuta el asistente local en una terminal:

```sh
python3 scripts/configure-android-signing.py
git check-ignore -v credentials.json .signing/inteligencia-humana.keystore
```

Introduce tú la contraseña del keystore y la de la clave `inteligencia-humana`. La terminal oculta lo que escribes. Si recibiste una sola contraseña, confirma con quien entregó la firma si corresponde a ambas antes de repetirla. El asistente crea `credentials.json` con permisos `600` y conserva cualquier archivo que ya exista.

Guarda las credenciales en estas rutas ignoradas por Git y por el archivo de código de EAS. No las compartas en el chat ni en el repositorio. `credentialsSource: "local"` hace que EAS use el archivo indicado para la firma. Al pedir una compilación en la nube, EAS recibe esas credenciales para ese trabajo. Si el archivo falta o la contraseña falla, corrige la copia local y conserva exclusivamente la clave de tu compañero. [Firmar con credenciales existentes](https://docs.expo.dev/app-signing/existing-credentials/) · [Exclusiones del archivo de código](https://docs.expo.dev/build-reference/project-upload/)

### 3. Vincula Expo y solicita el APK

Ejecuta desde `mobile/` con Node.js instalado:

```sh
npx eas-cli@latest login
npx eas-cli@latest whoami
```

Si el equipo ya tiene un proyecto EAS, pídele su ID y vincúlalo con `npx eas-cli@latest init --id <ID-del-proyecto>`. Si el equipo confirma que aún no tiene uno, ejecuta `npx eas-cli@latest init` y selecciona la cuenta u organización donde corresponde crearlo. Conserva `frontend/` como carpeta hermana para que Metro pueda empaquetar el código compartido.

```sh
npx eas-cli@latest build --platform android --profile preview
```

### 4. Instala y prueba

Abre en el teléfono el enlace del trabajo de EAS, descarga el APK e instálalo. Si Android pide permiso para instalar desde el navegador, concédelo para esa instalación. Abre **Inteligencia Humana**, toca **Continuar con Google** y elige una cuenta `@unal.edu.co`. Una cuenta existente debe entrar y cargar su perfil. Una cuenta nueva debe pedir que completes el registro. Cierra y vuelve a abrir la app para verificar la sesión. Si Google rechaza la configuración del APK, compara el SHA-1 de ese APK con el registrado para el cliente Android. [Instalar un APK de EAS](https://docs.expo.dev/build-reference/apk/)

## Comprobaciones reproducibles

Con Django iniciado, usa **una base de datos de pruebas** con `seed_demo` recién ejecutado. Playwright crea cuentas y modifica publicaciones y tutorías de ejemplo.

```sh
npm run typecheck
npm run lint
npx playwright install chromium
npm test
npx @expo/agent-cli export --platform all
```

Las pruebas usan Expo web en `http://localhost:8081` y la API de Django en `http://127.0.0.1:8000/api`. Puedes cambiar esos destinos con `IH_TEST_APP_URL` e `IH_TEST_API_URL`. Inicia Expo con `EXPO_PUBLIC_API_URL` apuntando a la misma API y con el ingreso por correo activado.

La suite cubre el diseño a 320, 390, 768 y 1024 px, filtros, registro y consentimiento, restauración y renovación de sesión, roles, disponibilidad, los tres caminos de tutoría, cruce de horarios, cancelación y exportación de calendario. Las capturas generadas quedan en `test-results/`.

### Tipografía

Los archivos de `assets/` son instancias locales de [Archivo](https://github.com/google/fonts/tree/main/ofl/archivo) bajo la [licencia SIL OFL](assets/Archivo-OFL.txt). Los titulares usan una versión condensada como en la cartelera web.
