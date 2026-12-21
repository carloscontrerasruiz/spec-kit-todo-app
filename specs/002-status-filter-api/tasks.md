# Tasks: Filtrado de tareas por estado

**Input**: Documentos de diseño de `specs/002-status-filter-api/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/openapi.yaml` y `quickstart.md`.

**Tests**: Incluidos porque `spec.md` FR-008 los solicita. Se escriben primero y deben fallar antes de implementar; esta lista no indica que estén escritos o ejecutados.

**Organización**: Las tareas están agrupadas por la historia de usuario P1. Todos los cambios funcionales corresponden a US1.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Puede ejecutarse en paralelo porque trabaja en archivos distintos y no depende de otra tarea incompleta.
- **[Story]**: Historia de usuario a la que pertenece la tarea, por ejemplo `[US1]`.
- Cada tarea incluye sus archivos objetivo y un criterio verificable de término.

## Path Conventions

- Backend: `apps/backend/src/`, `apps/backend/test/`.
- Frontend: `apps/frontend/src/`, `apps/frontend/test/`.
- Los documentos de esta funcionalidad están en `specs/002-status-filter-api/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: La aplicación ya tiene sus workspaces, scripts, configuración, Docker Compose y dependencias. No se requieren cambios de setup para esta funcionalidad.

**Tasks**: No hay tareas de setup.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Fastify, el repositorio PostgreSQL, el sobre de error compartido, el cliente HTTP y el selector existente ya están disponibles. No se requieren cambios fundacionales.

**Tasks**: No hay tareas fundacionales.

**Checkpoint**: Comenzar US1 directamente con las pruebas de regresión; no se agrega infraestructura.

---

## Phase 3: User Story 1 - Consultar tareas por estado (Priority: P1) 🎯 MVP

**Goal**: Consultar todas las tareas omitiendo `status`, o pedir `pending` o `completed`; conservar orden, respuestas vacías, validación, datos persistidos y selector actual.

**Independent Test**: Con una lista que contenga ambos estados, comprobar que la consulta sin parámetro devuelve todas; cada filtro devuelve solo sus coincidencias y conserva el orden; una consulta válida sin coincidencias devuelve `200 []`; un valor inválido devuelve `400 VALIDATION_ERROR` con `details.field=status`; después de guardar un cambio de `completed`, la siguiente consulta clasifica la tarea con el estado nuevo.

### Tests for User Story 1

> Escribir primero estas pruebas y observar su fallo por la capacidad ausente antes de las tareas T004–T008.

- [ ] T001 [P] [US1] Extender `apps/backend/test/todos.routes.test.ts` con pruebas de `GET /api/v1/todos`: sin `status` devuelve ambas categorías; `status=pending` y `status=completed` devuelven solo sus estados; cada resultado conserva `createdAt DESC, id DESC`; un filtro válido sin coincidencias devuelve `200 []`; `status=other` y `status=all` devuelven `400 VALIDATION_ERROR` con `details.field = "status"`; después de un PATCH guardado de `completed`, la siguiente consulta clasifica la tarea con su estado nuevo. **Criterio**: cada escenario comprueba código HTTP, contenido y, cuando aplique, orden; las pruebas fallan antes de implementar el filtro.
- [ ] T002 [P] [US1] Crear `apps/backend/test/todos.repository.test.ts` con un `pg.Pool` simulado para verificar la consulta de `TodoRepository.list`: omisión del filtro mantiene la selección y orden actuales; `pending` enlaza el booleano `false`; `completed` enlaza `true`; las dos consultas conservan `ORDER BY created_at DESC, id DESC`. **Criterio**: los parámetros se verifican por separado del texto SQL, el valor del usuario no se concatena en SQL y las pruebas fallan antes del cambio de repositorio.
- [ ] T003 [P] [US1] Extender `apps/frontend/test/useTodos.test.ts` y `apps/frontend/test/App.test.tsx` para comprobar que cambiar el selector pide `?status=pending`, `?status=completed` u omite el parámetro para Todas; tras guardar un toggle, la consulta del filtro correspondiente muestra el nuevo estado; la respuesta vacía filtrada muestra el mensaje de filtro sin coincidencias; un error al cambiar filtro muestra error/reintento sin presentar la lista anterior como actual; el toggle conserva resultado optimista y rollback dentro del filtro. **Criterio**: las pruebas verifican URL, respuesta persistida y contenido visible y fallan antes de implementar la integración.

### Implementation for User Story 1

- [ ] T004 [P] [US1] Extender `TodoRepository.list` y su implementación en `apps/backend/src/todos/repository.ts` con un filtro opcional `pending | completed`; derivar de forma segura el booleano y pasar el predicado como parámetro SQL. Usar `data-model.md` para la definición canónica de `Todo.completed` (booleano persistido; `false` pendiente y `true` completada). **Criterio**: la omisión conserva la consulta original, los dos filtros seleccionan por `completed` y todas las variantes mantienen `created_at DESC, id DESC`; no se cambia el esquema. Depende de T002.
- [ ] T005 [US1] Añadir el esquema de querystring y tipo de consulta en `apps/backend/src/todos/routes.ts`; aceptar solo `status=pending` y `status=completed`, pasar el estado validado a `repository.list` y declarar respuestas `400` y `500` además de `200`. **Criterio**: la omisión devuelve el listado completo; estados inválidos pasan por el manejador existente y responden `400 VALIDATION_ERROR` con `details.field = "status"`; un resultado válido vacío responde `200 []`. Depende de T001 y T004.
- [ ] T006 [P] [US1] Actualizar `list` en `apps/frontend/src/api/todos.ts` para aceptar el estado opcional y construir la URL con `URLSearchParams` o equivalente; omitir el query parameter al pedir Todas. **Criterio**: las peticiones pendientes/completadas llevan el valor exacto y la petición sin filtro sigue usando `/api/v1/todos` sin query string. Depende de T003.
- [ ] T007 [US1] Actualizar `refetch` y su tipo expuesto en `apps/frontend/src/hooks/useTodos.ts` para pasar a `api/todos.list` el estado opcional pedido por `App.tsx`, conservando las mutaciones, los errores y el rollback existentes. **Criterio**: una nueva lectura usa el estado solicitado y recibe desde servidor el estado guardado vigente; el hook no agrega estado persistido ni dependencias. Depende de T006.
- [ ] T008 [US1] Conectar el selector y el render de lista en `apps/frontend/src/App.tsx` con la consulta remota del estado elegido; omitir el filtro para Todas, diferenciar lista global vacía de filtro sin coincidencias, reintentar el filtro actual ante error y no presentar datos de una selección anterior como actuales. Mantener el filtro local necesario para la respuesta optimista de `completed`. **Criterio**: los tres controles producen el comportamiento del contrato, el toggle mueve visualmente la tarea entre estados y los estados empty/loading/error siguen siendo claros. Depende de T005 y T007.

**Checkpoint**: US1 está lista cuando los seis casos de API (sin filtro, ambos valores válidos, sin coincidencias, inválido y orden) y la integración del selector cumplen sus criterios de forma independiente.

---

## Phase 4: Polish & Cross-Cutting Concerns

**Purpose**: Confirmar la regresión completa después de integrar la historia.

- [ ] T009 Ejecutar `npm test` desde la raíz para validar `apps/backend/test/todos.routes.test.ts`, `apps/backend/test/todos.repository.test.ts`, `apps/frontend/test/useTodos.test.ts` y `apps/frontend/test/App.test.tsx`. **Criterio**: las suites completas pasan, sin regresiones en CRUD, mutaciones optimistas, error, empty o loading. Depende de T001–T008.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Sin tareas; el monorepo y sus dependencias ya existen.
- **Foundational (Phase 2)**: Sin tareas; se reutilizan los límites y servicios existentes.
- **User Story 1 (Phase 3)**: Comienza después de confirmar la estructura existente; sus tres tareas de pruebas pueden empezar en paralelo.
- **Polish (Phase 4)**: Depende de que T001–T008 estén implementadas.

### User Story Dependencies

- **User Story 1 (P1)**: No depende de otras historias; es la única historia de esta funcionalidad y constituye el MVP.

### Within User Story 1

1. Escribir T001, T002 y T003 en paralelo; observar que fallan por falta de soporte.
2. Implementar T004 (repositorio) y T006 (cliente API) en paralelo.
3. Implementar T005 después de T004; implementar T007 después de T006.
4. Implementar T008 después de T005 y T007.
5. Ejecutar T009 cuando T001–T008 estén completas.

### Parallel Opportunities

- **T001**, **T002** y **T003** tocan suites distintas y pueden redactarse en paralelo antes de la implementación.
- **T004** y **T006** modifican archivos distintos y pueden implementarse en paralelo una vez disponibles sus pruebas.
- T005 depende de T004; T007 depende de T006; T008 depende de ambos caminos.

## Parallel Example: User Story 1

```text
Task: T001 — regresión de rutas en apps/backend/test/todos.routes.test.ts
Task: T002 — regresión de SQL en apps/backend/test/todos.repository.test.ts
Task: T003 — regresión UI/cliente en apps/frontend/test/useTodos.test.ts y apps/frontend/test/App.test.tsx

Después de las pruebas:
Task: T004 — repositorio backend en apps/backend/src/todos/repository.ts
Task: T006 — cliente API en apps/frontend/src/api/todos.ts
```

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar pruebas de regresión T001–T003 y confirmar que fallan antes de implementar.
2. Implementar consulta persistida y validación en T004–T005.
3. Implementar la integración de cliente y selector en T006–T008.
4. Validar la historia de forma independiente y completar la suite con T009.

### Incremental Delivery

Solo hay una historia: entregar US1 como MVP, respetando el contrato por omisión durante cada etapa y sin añadir alcance de autenticación, paginación o modelo de datos.

## Notes

- Todas las tareas permanecen sin marcar hasta que se realicen durante implementación.
- No se agregan cambios a `specs/001-todo-app-mvp/contracts/openapi.yaml`, la constitución ni el esquema PostgreSQL.
- Las pruebas se describen como trabajo futuro; esta generación de tareas no las ejecuta.
