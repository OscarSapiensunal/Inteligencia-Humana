# Revisión del repositorio Inteligencia-Humana

Revisado: `README.md`, `Workshop_1_English.docx`, `Workshop-2/README.md`, `Workshop-2/Workshop-2.1.pdf`
y el tablero de Canva "Ingesoft 2 Entrega de diseño 1 & 2". Ordenado de más a menos importante.

## 1. El flujo principal se contradice entre entregas (decidir como equipo)

- **Workshop 1:** el estudiante busca un tutor, elige un bloque de su disponibilidad y el **tutor acepta o rechaza** (FR-13 a FR-16, US-08, US-10).
- **Workshop 2 (dominio y diagrama de clases):** el estudiante **publica una solicitud**, los tutores **se postulan** y **el estudiante elige** (BR-07, BR-09).
- **Workshop 2 (modelo relacional):** agrega además `post_type = OFFER`, donde el tutor publica una clase con cupo.

Son tres flujos distintos. **Decisión del equipo (implementada):** se mantienen los tres.
- Solicitud abierta: el estudiante publica, los tutores se postulan y el estudiante elige.
- Solicitud directa: el estudiante elige un tutor y una de sus franjas, y el tutor acepta o rechaza (HU-08, HU-10 tal como están).
- Oferta: el tutor publica una clase con cupo y los estudiantes la toman.

En el código las tres son una `Post`; la directa se distingue por `target_tutor`. Falta reflejarlo en el
documento del Workshop 1 (FR-13 a FR-16).

## 2. El alcance se contradice

- Workshop 1 incluye reseñas, notificaciones y moderación (Release 1 y 2).
- Workshop 2 dice: *"Out of scope: reviews, chat, notifications and integrated payments"*.
- Pero el modelo relacional del mismo Workshop 2 sí tiene tablas `notification` y `sanction`.

Sugerencia: aclarar que el Workshop 2 modela solo el **MVP (Release 1)** y que reseñas y notificaciones
llegan en Release 2. Hoy se lee como si se hubieran eliminado.

## 3. Nombres de estados distintos entre diagrama de clases y base de datos

| Diagrama de clases | Modelo relacional |
|---|---|
| `EstadoSolicitud: ABIERTA, ASIGNADA, CANCELADA, VENCIDA` | `post.status: OPEN, FULL, CANCELLED, EXPIRED` |
| `SolicitudTutoria` (sin título ni cupo) | `post` con `title`, `capacity`, `post_type` |
| `PerfilTutor.disponibilidad: List<FranjaHoraria>` | tabla `availability_slot` (correcto) |
| `Estudiante.rolActivo: Rol {APRENDIZ, TUTOR}` | `account.active_role: LEARNER, TUTOR` |

Sugerencia: el diagrama de clases debería mostrar `Publicacion` con `tipo` (o dos subclases) y
los mismos estados que la base de datos, para que no haya dos fuentes de verdad.

## 4. README desactualizado respecto al documento

- El README dice **RF-01 a RF-29, RNF-01 a RNF-12, HU-01 a HU-20**. El documento tiene **FR-01 a FR-36, NFR-01 a NFR-13, US-01 a US-21**.
- El README dice que el detalle está en `Workshop-1.pdf` y `mapa-historias-usuario.mmd` dentro de `Workshop-1/`. Esos archivos **no existen**; lo que hay es `Workshop_1_English.docx` en la raíz.
- El mapa de historias del README no incluye US-21 ni los FR-33 a FR-36.
- Sugerencia: mover el contenido a `Workshop-1/` igual que `Workshop-2/` y dejar en la raíz un README general del proyecto.

## 5. Integrantes y roles no coinciden

| Fuente | Frontend / Mobile | PM / QA | Otros |
|---|---|---|---|
| README raíz | Laura Cadavid | Brahian Gómez | — |
| Workshop 1 (docx) | Brahian Gómez | Sergio Motta | Laura no aparece |
| Workshop 2 README | — | — | Laura sí, Sergio no |

Conviene dejar una sola lista vigente.

## 6. Requisitos que conviene ajustar

- **NFR-07** ("garantizar una disponibilidad mínima") no es medible. Propuesta: "disponibilidad mensual ≥ 99 % en horario académico (6:00–22:00)".
- **US-08, segundo criterio:** "impide seleccionar el horario pero recoge la información para recomendar otro tutor" mezcla dos historias; lo segundo pertenece a US-17 (IA).
- **US-16, segundo criterio** ("solo se permiten reseñas de tutorías completadas por ambas partes") es una regla de US-14, no de moderación.
- **US-03, segundo criterio** ("mi perfil debe promocionarse de alguna forma") no es verificable; no tiene Given/When/Then.
- **FR-34** (vetar por inasistencias) y **US-21** (bloquear agendar hasta confirmar asistencia) son reglas fuertes; definir umbrales concretos (el modelo relacional ya los sugiere: tasa < 50 %, `min_sessions_for_rule`).

## 7. Diseño (Canva)

- Ortografía en títulos: "Human **inteligence**" → "Intelligence" (o mejor, usar el nombre en español "Inteligencia Humana" en todo lado). "HUman Inteligence" en el landing.
- El mockup de registro pide **fecha de nacimiento**: no se usa en ninguna regla. Con la Ley 1581 conviene pedir solo lo necesario (minimización de datos). El front no la pide.
- El landing lista "masajes, quiroprácticos, esteticistas, maquillistas, deportólogo". Son servicios de salud o estética, con responsabilidad legal, y no encajan con una plataforma de tutorías institucional. Se dejaron Académico, Artístico y Deportivo (salsa, ajedrez, natación).
- Textos del mockup como "dinero fácil" y "protección contra fraude" prometen cosas que el sistema no hace (no procesa pagos). El front dice explícitamente que los pagos se acuerdan entre las partes.
- Quedan textos de plantilla ("Read it on our Blog", "The Ultimate Guide to Writing", "Option A/B/C", "Customer name"); conviene reemplazarlos antes de la próxima entrega.

## 8. Menores

- Workshop 2 marca BPMN y diagrama de arquitectura como "Pending", pero ya están en el Canva; falta exportarlos al PDF.
- Mezcla de idiomas: clases en español (`Estudiante`, `Postulacion`) y tablas en inglés (`account`, `post_response`). Es válido, pero el documento debería decirlo y mantener la tabla de equivalencias (ya existe en la página 4 del PDF).
