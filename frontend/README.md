# Inteligencia Humana — Frontend web (React)

Front de la plataforma de tutorías entre estudiantes de la Universidad Nacional de Colombia.
React 18 + TypeScript + Vite + React Router. Sin librerías de UI: CSS Modules sobre tokens propios.

## Cómo correrlo

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # chequeo de tipos + build de producción
```

Sin `VITE_API_URL` el front usa un **repositorio en memoria** con datos de ejemplo (persisten en
`localStorage`). En la pantalla de ingreso hay un botón "Entrar como Valeria (demo)".
Para reiniciar los datos: borra la clave `ih-mock-db-v1` del localStorage.

Para el ingreso con Google y Google Calendar define también `VITE_GOOGLE_CLIENT_ID`
(ver [Google: ingreso y Calendar](#google-ingreso-y-calendar)). Sin él, esas opciones se ocultan
y la agenda ofrece un enlace prellenado de Google Calendar y un archivo `.ics`.

Cuando el backend Django esté listo, copia `.env.example` a `.env` y define
`VITE_API_URL=http://localhost:8000/api`.

## Versión publicada

https://camilog3.github.io/Inteligencia-Humana/ — se actualiza sola con cada push que toque
`frontend/` (flujo `.github/workflows/deploy-pages.yml`). Usa los datos de ejemplo: cada visitante
tiene su propia copia en su navegador.

## Flujo funcional

Se toma el modelo relacional del Workshop 2, que unifica las dos ideas del proyecto:

| Publicación | Quién la crea | Quién responde | Qué pasa al responder |
|---|---|---|---|
| **Solicitud** (`REQUEST`) | Cualquier estudiante | Estudiantes con perfil de tutor activo (BR-06) | Queda *pendiente*; el autor elige una postulación, se agenda la tutoría y las demás se rechazan (BR-09) |
| **Oferta** (`OFFER`) | Tutor | Cualquier estudiante | Toma un cupo al instante mientras haya cupo |

En ambos casos se verifica que nadie tenga otra tutoría en esa franja (BR-10).
Una sola cuenta institucional; el perfil de tutor se activa sobre la misma cuenta (BR-01, BR-02).
El selector **Aprendo / Enseño** del encabezado corresponde a `account.active_role`.

## Google: ingreso y Calendar

La Nacional usa Google Workspace, así que **no hay contraseñas propias**: se entra con el botón
oficial "Continuar con Google", limitado a cuentas `@unal.edu.co`. La primera vez se pide el
consentimiento de la Ley 1581 y los intereses (`/registro`).

En **Mis tutorías**, cada tutoría agendada tiene "Agregar a Google Calendar": crea el evento en el
calendario de quien hace clic e **invita a los demás participantes** (al tutor o a los aprendices),
así la tutoría aparece en el calendario de todos. Si es virtual, se crea con enlace de Meet.
El id del evento se deriva de la tutoría, así que no se duplica si ambos lo agregan.
Al cancelar la tutoría se borra el evento y Google avisa a los invitados.

### Configurarlo (una vez, lo hace quien administre el proyecto en Google Cloud)

1. En [console.cloud.google.com](https://console.cloud.google.com) crea un proyecto y habilita **Google Calendar API**.
2. *Pantalla de consentimiento de OAuth*: tipo **Externo**, en modo *Prueba*, y agrega como usuarios de prueba
   los correos del equipo. Permiso (scope): `.../auth/calendar.events`.
3. *Credenciales → Crear ID de cliente OAuth → Aplicación web*. Orígenes de JavaScript autorizados:
   `http://localhost:5173` y `https://camilog3.github.io`.
4. Copia el ID de cliente (termina en `.apps.googleusercontent.com`; es público, no es un secreto):
   - local: en `frontend/.env.local` → `VITE_GOOGLE_CLIENT_ID=...`
   - GitHub Pages: *Settings → Secrets and variables → Actions → Variables* → `GOOGLE_CLIENT_ID`.

Ojo: la administración de Google de la UNAL puede bloquear apps de terceros no verificadas para cuentas
institucionales. Si al dar permiso aparece "Acceso bloqueado", hay que pedir a la DNTIC que la autorice
o publicar la app con verificación de Google.

### En producción, con el backend

- `POST /auth/google/ { credential }`: Django verifica el ID token con `google-auth`
  (`id_token.verify_oauth2_token(credential, requests.Request(), CLIENT_ID)`), **exige `hd == "unal.edu.co"`**
  y `email_verified`, y responde `{ access, refresh }` o `{ sign_up_required, sign_up_token, full_name, institutional_email }`.
  El mock de este front confía en el token sin verificar la firma: solo sirve para la demo.
- Calendar: lo ideal es que el backend cree el evento **al agendar** (sin que nadie haga clic), con el
  permiso del tutor guardado (flujo de código OAuth con `access_type=offline`) o con una cuenta de servicio
  de la universidad. El botón del front sigue sirviendo para quien quiera volver a agregarla.

## Arquitectura (capas limpias)

```
src/
├── domain/            Reglas puras. No conoce React ni HTTP.
│   ├── types.ts       Entidades (espejo del modelo relacional, en camelCase)
│   ├── rules.ts       BR-03/04/05 (validación), BR-06/08 (canRespond), BR-10 (overlaps)
│   ├── calendar.ts    Cómo se ve una tutoría como evento de calendario
│   └── ports.ts       Interfaces de repositorios y servicios (Google) que la UI consume
├── application/       Casos de uso para React: contextos e hooks
│   ├── RepositoriesContext.tsx   Inyección de dependencias
│   ├── SessionContext.tsx        Cuenta actual, login, registro
│   └── useAsync.ts / useCatalog.ts
├── infrastructure/    Implementaciones de los puertos
│   ├── mock/          En memoria + datos semilla (desarrollo sin backend)
│   ├── http/          Cliente REST para Django (JWT, snake_case ↔ camelCase)
│   ├── google/        Google Identity Services (ingreso) y Calendar API
│   └── container.ts   Raíz de composición: elige mock o http
└── ui/                Presentación
    ├── styles/        tokens.css (color, tipo, espacio) + global.css
    ├── components/    Flyer, TearTabs, controles de formulario
    ├── layout/        AppLayout, RequireAuth
    └── pages/         Una carpeta lógica por pantalla
```

Regla de dependencias: `ui → application → domain ← infrastructure`.
Las páginas nunca llaman a `fetch` ni a `localStorage`; piden un puerto con `useRepositories()`.
Cambiar de mock a Django no toca ningún componente.

## Contrato de API propuesto para el backend

Implementado en `src/infrastructure/http/HttpRepositories.ts`. Errores: `{ "code": "...", "detail": "mensaje para el usuario" }`.

| Método | Ruta | Uso |
|---|---|---|
| POST | `/auth/google/` | Ingreso con el ID token de Google; devuelve JWT o pide registro |
| POST | `/auth/token/refresh/` | Renovar JWT (SimpleJWT) |
| POST | `/accounts/register/` | Completar registro: `sign_up_token`, consentimiento, intereses (devuelve tokens) |
| GET/PATCH | `/accounts/me/` | Cuenta actual, cambiar `active_role` |
| PUT | `/accounts/me/tutor-profile/` | Activar/editar perfil de tutor |
| GET | `/accounts/:id/` | Perfil público |
| GET | `/categories/`, `/subjects/` | Catálogo |
| GET/POST | `/posts/` | Listar (filtros `type`, `category_id`, `subject_id`, `modality`, `text`, `author_id`) y crear |
| GET | `/posts/:id/` | Detalle |
| POST | `/posts/:id/cancel/` | Retirar publicación |
| GET/POST | `/posts/:id/responses/` | Ver / crear postulación o inscripción |
| POST | `/responses/:id/accept/`, `/responses/:id/withdraw/` | Elegir / retirar |
| GET | `/responses/mine/` | Mis postulaciones |
| GET | `/sessions/mine/`, POST `/sessions/:id/cancel/` | Agenda (cada `counterpart` incluye `institutional_email` para invitar en Calendar) |

La búsqueda (`text`) no distingue tildes, mayúsculas ni orden de palabras (`domain/search.ts`):
"calculo diferencial" encuentra "Cálculo diferencial". En MySQL basta con la intercalación por defecto
`utf8mb4_0900_ai_ci` (*ai* = sin tildes, *ci* = sin mayúsculas) y filtrar cada palabra con `icontains`.

El backend debe aplicar las mismas reglas que `domain/rules.ts`; el front valida para dar
retroalimentación inmediata, no como garantía.

## Dirección visual

"La cartelera del pasillo": las publicaciones son volantes clavados en una pared.
Las solicitudes van en hoja de cuaderno cuadriculado; las ofertas, en volante impreso.
Las tiras de abajo codifican datos reales: en una oferta, cada tira arrancada es un cupo tomado;
en una solicitud, cada tira es un tutor que se postuló. Postularse arranca una tira.

- Color: pared `#ECEEF1`, papel `#FFFFFF`, tinta `#151A4D`, bolígrafo `#2430D6`, resaltador `#FFE15A` (un uso por pantalla), alerta `#C8372D`.
- Tipografía: Archivo (variable). Títulos al 62–68 % de ancho y peso 850–900; texto al 100 %.
- Movimiento: solo la entrada del hero y la tira que se arranca. Se respeta `prefers-reduced-motion`.

## Pendiente

- Modo oscuro (los tokens ya están centralizados en `tokens.css`).
- Pruebas unitarias de `domain/rules.ts` (Vitest) y de componentes.
- Reseñas, notificaciones y recomendación con IA (Releases 2 y 3).
