# Inteligencia Humana

Plataforma web (y luego móvil) de tutorías entre estudiantes de la Universidad Nacional de Colombia.
Proyecto de Ingeniería de Software II, semestre 2026-II. Docente: Eng. Liliana Marcela Olarte, M.Sc.

## Equipo

| Integrante | Área (según [AGENTS.md](AGENTS.md)) | Carga del proyecto |
|---|---|---|
| Camilo Alejandro Lagos Malaver | Backend: cuentas, pagos, IA, despliegue | 40 % |
| Brahian Camilo Gomez Carvajal | Frontend: integración, admin, notificaciones, rutas y tipos compartidos | 17 % |
| Oscar Javier Saavedra Montero | Frontend: reseñas, catálogo, documentación y pruebas E2E | 17 % |
| Angel Palacio Suarez | UX/UI: estilos, diseño y animaciones | 14 % |
| Sergio David Motta Romero | Mobile (Android e iOS) | 12 % |

## Cómo funciona

Una sola cuenta institucional (`@unal.edu.co`) sirve para aprender y, si se activa el perfil de tutor, para enseñar.
Hay tres formas de llegar a una tutoría:

| Camino | Quién empieza | Qué pasa | Historias |
|---|---|---|---|
| Solicitud abierta | Estudiante publica lo que necesita | Los tutores se postulan y el estudiante elige uno | HU-08, BR-06 a BR-09 |
| Solicitud directa | Estudiante elige un tutor y una de sus franjas | El tutor acepta o rechaza | HU-06 a HU-10 |
| Oferta | Tutor publica una clase con cupo | Los estudiantes toman un cupo; si está llena, hay lista de espera | Workshop 2 |

En los tres casos, antes de agendar se verifica que nadie tenga otra tutoría a esa hora (BR-10).

Reglas vigentes:

- **Pagos:** las tutorías pueden ser gratuitas (precio $0) o pagas con Wompi. No hay apartado de cupo: el cupo se confirma cuando Wompi aprueba el pago. Las devoluciones y los pagos a tutores los decide y registra la administración.
- **Plazos:** se puede pedir, tomar un cupo o postularse hasta 30 minutos antes del inicio. Se puede cancelar hasta 15 minutos antes.
- **Sin cambio de horario:** una tutoría se cancela y, si se quiere, se pide otra. La función «Pedir otro horario» fue retirada del producto.
- **Asistencia (HU-21, RF-34):** tutor y aprendiz confirman si asistió la otra persona. Tres inasistencias confirmadas en 30 días bloquean agendar tutorías nuevas hasta que pasen 30 días desde la más antigua.

## Estructura

```
frontend/   React 18 + TypeScript + Vite. Ver frontend/README.md
backend/    Django 5 + Django REST Framework (monolito modular: accounts, catalog, tutoring, payments,
            reviews, notifications, ai, mcp_oauth). Producción: PostgreSQL. Local: MySQL en Docker o SQLite.
mobile/     App Expo (Android e iOS), en desarrollo
mcp_server/ Servidor MCP de solo lectura. Ver docs/MCP.md
docs/       Guías: instalación, despliegue, administración, pagos, asistente, ayuda y legales
Workshop-2/ Entrega de diseño (dominio, reglas, clases, modelo relacional)
Workshop_1_English.docx  Requisitos e historias de usuario
```

## Correrlo

Guía completa para principiantes en [docs/INSTALACION.md](docs/INSTALACION.md). Resumen:

```bash
cd backend && docker compose up -d && python -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env && .venv/bin/python manage.py migrate && .venv/bin/python manage.py seed_demo
.venv/bin/python manage.py runserver
```

```bash
cd frontend && npm install
echo "VITE_API_URL=http://localhost:8000/api" > .env.local && echo "VITE_EMAIL_LOGIN=true" >> .env.local
npm run dev
```

Sin `VITE_API_URL`, `npm run dev` usa datos de ejemplo en el navegador, sin backend.

Pruebas:

```bash
cd backend && DB_ENGINE=sqlite .venv/bin/python manage.py test
cd frontend && npm test && npm run build
```

## Estado de las historias

Las 21 historias están en `production`. Cada una tiene su ruta, su código y sus pruebas en
[docs/TRAZABILIDAD.md](docs/TRAZABILIDAD.md), que también cubre los requisitos funcionales y no funcionales
y el alcance real del producto.

| Historia | Nombre | Estado |
|---|---|---|
| HU-01 | Registro con consentimiento (Ley 1581) | En producción |
| HU-02 | Perfil | En producción |
| HU-03 | Materias del tutor | En producción |
| HU-04 | Experiencia del tutor | En producción |
| HU-05 | Disponibilidad | En producción |
| HU-06 | Búsqueda de tutores | En producción |
| HU-07 | Perfil de tutor | En producción |
| HU-08 | Solicitud de tutoría | En producción |
| HU-09 | Aviso de solicitudes pendientes (en la app y por correo; sin push) | En producción |
| HU-10 | Aceptar o rechazar solicitudes | En producción |
| HU-11 | Estado de mis solicitudes | En producción |
| HU-12 | Tutorías programadas y realizadas | En producción |
| HU-13 | Cancelación de tutoría | En producción |
| HU-14 | Calificar una tutoría realizada | En producción |
| HU-15 | Calificaciones y promedio del tutor | En producción |
| HU-16 | Moderación de reseñas | En producción |
| HU-17 | Recomendación con IA (`/asistente`) | En producción |
| HU-18 | Gestión de cuentas (en `/admin`) | En producción |
| HU-19 | Gestión de materias (en `/admin`) | En producción |
| HU-20 | Supervisión y auditoría (en `/admin`) | En producción |
| HU-21 | Confirmación de asistencia | En producción |

Medición de requisitos no funcionales (latencia, cobertura, concurrencia y la IA):
[docs/EVIDENCIA-RNF.md](docs/EVIDENCIA-RNF.md). Los scripts de medición están en [scripts/](scripts/).

## Despliegue

- **Frontend:** Vercel, desde la rama `production`. `frontend/vercel.json` define el build y la reescritura de rutas. Ver [docs/DESPLIEGUE-VPS.md](docs/DESPLIEGUE-VPS.md#3-frontend-en-vercel).
- **Backend:** API Django con gunicorn, PostgreSQL y Caddy (HTTPS) en un VPS arm64 con Docker Compose. Se actualiza a mano. Ver [docs/DESPLIEGUE-VPS.md](docs/DESPLIEGUE-VPS.md).
- **MCP:** servidor de solo lectura con OAuth en `/mcp`. Ver [docs/MCP.md](docs/MCP.md).

Otros documentos: [docs/ADMINISTRACION.md](docs/ADMINISTRACION.md) (panel `/admin`), [docs/PAGOS-WOMPI.md](docs/PAGOS-WOMPI.md),
[docs/TUTORIAS-GRATUITAS.md](docs/TUTORIAS-GRATUITAS.md), [docs/ASISTENTE-IA.md](docs/ASISTENTE-IA.md),
[docs/NOTIFICACIONES.md](docs/NOTIFICACIONES.md), [docs/API-TUTORIAS.md](docs/API-TUTORIAS.md).

## Flujo de trabajo: rama → PR a `production`

Detalle en [CONTRIBUTING.md](CONTRIBUTING.md). Resumen:

1. Actualiza `production`: `git fetch origin && git switch production && git pull`.
2. Crea tu rama: `git switch -c feature/<integrante>-<tema> production`.
3. Haz los commits en tu rama, nunca en `production`.
4. Abre un **pull request hacia `production`**.
5. Deben pasar CI (`Backend (Django)`, `Frontend (React)`), CodeQL y las etiquetas de revisión (`thermo-review-ok`, `frontend-ui-review-ok`, `performance-review-ok`) cuando el PR toque código.
6. Tras la revisión humana, mezcla con **merge commit**.
7. El frontend se publica en Vercel desde `production`. La API se actualiza a mano en el VPS.

CI en `.github/workflows/ci.yml`. Mapa de workflows en [.github/README.md](.github/README.md).

## Decisiones y diferencias entre entregas

Ver [REVISION-REPOSITORIO.md](REVISION-REPOSITORIO.md).
