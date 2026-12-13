# Administración

Todo bajo `/api/`. Estas rutas solo responden a cuentas administradoras (sin sesión: 401; sin permiso: 403).

## Administrador local (usuario y contraseña)

No usa Google ni correo @unal.edu.co. Tiene sus propios usuario y contraseña, y entra por una ruta aparte.

**Crearlo** (desde `backend/`, con el entorno virtual activo):

```bash
python manage.py create_local_admin --username admin
```

Pide la contraseña por teclado (mínimo 12 caracteres). La contraseña nunca va como argumento: quedaría en el historial de la terminal.
Si el usuario ya existe, el mismo comando cambia su contraseña.

**En Render** (no hay terminal en el plan gratuito): define `LOCAL_ADMIN_PASSWORD` (y opcionalmente `LOCAL_ADMIN_USERNAME`) en el panel.
Al arrancar, el servicio corre `create_local_admin --from-env`. Si la variable no existe, no hace nada. Si la contraseña es muy corta,
el comando falla, lo escribe en el registro y el servicio arranca igual.

**Entrar:** en la pantalla "Ingresar", abre "Soy de la administración" y escribe usuario y contraseña. Por API: `POST auth/admin/ {username, password}`
devuelve los mismos tokens que el ingreso normal. El error es siempre "Usuario o contraseña incorrectos", exista o no el usuario.
Defensa contra adivinar la contraseña: 10 intentos por minuto por IP (`ADMIN_LOGIN_RATE`) y, sin importar la IP, 10 fallos seguidos bloquean ese usuario 15 minutos (responde 429). Un acierto reinicia la cuenta. El bloqueo vive en la memoria del servidor: se reinicia al reiniciar el servicio.

El administrador local también entra a `/admin` (sitio de Django).

## Validación de tutores

Quien activa su perfil de tutor queda **en revisión**. Hasta que se apruebe no puede publicar ofertas, postularse a solicitudes,
recibir solicitudes directas ni aparecer en la búsqueda. Los perfiles que ya existían antes de esta función quedaron aprobados.

| Ruta | Qué hace |
|---|---|
| `GET admin/tutors/?status=PENDING` | Perfiles activados por revisar (`APPROVED` y `REJECTED` también valen). |
| `POST admin/tutors/<id de cuenta>/approve/` `{reason?}` | Aprueba. |
| `POST admin/tutors/<id de cuenta>/reject/` `{reason}` | Rechaza. El motivo es obligatorio (mínimo 5 caracteres) y el tutor lo ve en su perfil. |

Un tutor rechazado que corrige su perfil y lo guarda activo vuelve a "en revisión". También se puede revisar desde `/admin` → Perfiles de tutor.

## Cuentas (HU-18)

Desde `/admin` → **Cuentas** (o por API). Buscar por nombre o correo, sin importar mayúsculas ni tildes.

| Ruta | Qué hace |
|---|---|
| `GET admin/accounts/?q=&page=&page_size=` | Cuentas, de la más reciente. Responde `{count, page, page_size, results}`; `page_size` 20 por defecto, máximo 50. Cada cuenta trae `is_active`, `role`, `protected` (administración) y `tutor_status`. |
| `POST admin/accounts/<id>/active/` `{active, reason?}` | Activa (`true`) o desactiva (`false`). El motivo es opcional y queda en la auditoría. |

Reglas:

- Una cuenta desactivada no puede entrar (ni con Google ni con correo), no renueva su sesión y deja de aparecer en la búsqueda de tutores.
- No se desactiva a una cuenta de administración (`protected`) ni a la propia. Responde 400 con `PROTECTED` o `SELF`.
- Repetir el mismo estado no cambia nada y no escribe otra fila en la auditoría.
- Desactivar no cancela por sí solo las tutorías que la cuenta tenga agendadas.

## Materias del catálogo (HU-19)

Desde `/admin` → **Materias**. La cartelera y la búsqueda de tutores usan estos nombres.

| Ruta | Qué hace |
|---|---|
| `GET admin/subjects/` | Todas las materias, con `posts` (publicaciones) y `tutors` (tutores que la enseñan). |
| `POST admin/subjects/` `{name, category_id}` | Crea una materia (201). |
| `PUT admin/subjects/<id>/` `{name, category_id}` | Edita nombre o área. La auditoría guarda el nombre anterior. |
| `DELETE admin/subjects/<id>/` | Borra la materia (204) **solo si no tiene publicaciones ni tutores**. Si la tiene, responde 409 `IN_USE` con los números, y lo correcto es editarla. |

- El nombre no se repite, sin distinguir mayúsculas ni tildes (409 `DUPLICATE`). Máximo 80 caracteres.
- No hay desactivación: una materia en uso no cambia de forma silenciosa para quien ya la publicó o la enseña.

Todas estas rutas exigen administrador: sin sesión responden 401 y sin permiso 403. Cada alta, cambio de estado, edición o borrado queda en la auditoría.

## Moderación de reseñas

En el panel de administración, la pestaña **Reseñas** lista las calificaciones con quién las escribió y a quién. **Ocultar** pide un motivo (mínimo 5 caracteres):
la reseña deja de contar en el promedio del tutor y de verse en su perfil. **Restaurar** la devuelve. Ambas acciones quedan en el registro de auditoría.

## Registro de auditoría

`GET admin/audit/?action=&actor_id=&page=1` (50 por página, lo más reciente primero). Cada fila dice quién (`actor_label`), qué (`action`),
cuándo (`created_at`), sobre quién o qué (`target_type`, `target_id`, `target_label`) y el detalle (por ejemplo el motivo de un rechazo).

Acciones registradas: ingreso de administrador, aprobar y rechazar tutores, activar y desactivar los datos de prueba, marcar un reembolso como hecho, activar y desactivar cuentas, y crear, editar y borrar materias.
El registro no se edita ni se borra desde la API ni desde `/admin`.

## Métricas

`GET admin/metrics/?from=AAAA-MM-DD&to=AAAA-MM-DD&include_demo=1`. Fechas y `include_demo` son opcionales.

- `users`: total, nuevos en el periodo, tutores aprobados, en revisión y rechazados.
- `sessions`: total, programadas, realizadas, canceladas, tasa de cancelación y `by_subject` (por materia, de más a menos tutorías).
- `cancellations`: tutorías canceladas, tasa, publicaciones retiradas y las materias con más cancelaciones.

Por defecto no cuenta las cuentas de demostración (`demo.*`) ni a los administradores locales.
Las tutorías se ubican en el periodo por su fecha de inicio.

## Reembolsos pendientes

`GET admin/payments/refunds/` lista los reembolsos por hacer (en la pestaña Reembolsos del panel). `POST admin/payments/<id>/refund/` ejecuta la devolución con Wompi, solo cuando el administrador lo pide, y
`POST admin/payments/<id>/mark-refunded/` marca uno que se devolvió por fuera. Nada se devuelve automáticamente. Ver [PAGOS-WOMPI.md](PAGOS-WOMPI.md).

## Datos de prueba

`GET` y `PATCH admin/synthetic-data/ {enabled}` siguen igual. El acceso "Entrar como Valeria" se eliminó (ruta y botón): las cuentas demo ya no sirven para iniciar sesión.
`seed_demo` sigue creando a Valeria y las demás cuentas de ejemplo, ahora con el perfil de tutor aprobado.
