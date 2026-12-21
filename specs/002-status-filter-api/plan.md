# Implementation Plan: Filtrado de tareas por estado

**Branch**: `[002-status-filter-api]` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

## Summary

Se ampliará el listado actual con el parámetro opcional `status=pending|completed`. Cuando se omita, se conservarán la consulta y orden actuales. El filtro se ejecutará en PostgreSQL sobre el booleano persistido `completed`; el selector de estado de React consultará el servidor para el estado elegido. Los valores no admitidos devolverán `400 VALIDATION_ERROR` en el sobre de error vigente. El cambio es aditivo y no requiere esquema, migración, dependencia ni servicio nuevo.

## Technical Context

**Language/Version**: TypeScript con Node.js 20 LTS; SQL de PostgreSQL 16.

**Primary Dependencies**: Fastify, React, Vite, `pg`, Vitest y Docker Compose; no se agregan dependencias.

**Storage**: PostgreSQL 16; se conserva la tabla `todos` y el campo booleano `completed` existente.

**Testing**: Vitest; pruebas de rutas con `fastify.inject()` y repositorio falso, más pruebas del cliente/hook frontend con `fetch` simulado.

**Target Platform**: Servicios locales en Docker Compose; backend Fastify y SPA React servida mediante Nginx, con Vite para desarrollo.

**Project Type**: Aplicación web con backend API y frontend SPA.

**Performance Goals**: Mantener el objetivo constitucional de carga de lista menor a 1 segundo para unos cientos de tareas. La consulta filtrada debe conservar el orden de listado sin incorporar una meta nueva de rendimiento.

**Constraints**: Mantener `GET /api/v1/todos` y su respuesta de lista; `status` solo admite `pending` o `completed`; omitirlo devuelve todas. Preservar `created_at DESC, id DESC`. Sin autenticación, paginación, campos, tablas, migraciones, dependencias o servicios nuevos. No modificar el contrato original en `specs/001-todo-app-mvp/`.

**Scale/Scope**: Una ruta de listado, su acceso al repositorio, el cliente/hook y el selector existente. El conjunto de datos sigue siendo la colección personal implícita del despliegue, sin propiedad por usuario.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Antes de investigación

- **I. Simplicity & Minimalism (YAGNI) — PASS**: se añade una capacidad de consulta solicitada al recurso existente. No se añaden dependencias, abstracciones especulativas ni capacidades excluidas del MVP.
- **II. User-Centric Responsiveness — PASS**: el selector existente sigue siendo accesible y usa los estados de carga, lista vacía y error existentes. Un fallo al cambiar filtro no presenta filas anteriores como resultado actual; los toggles conservan su actualización optimista y rollback.
- **III. Clear & Stable API Contracts — PASS**: el parámetro opcional amplía `GET /api/v1/todos` sin cambiar ruta, forma de respuesta ni comportamiento por omisión. La documentación nueva es una propuesta de contrato; el contrato original queda intacto.
- **IV. Data Durability & Consistency — PASS**: el filtrado lee `completed` persistido y no cambia datos. La consulta posterior a un cambio guardado representa el estado vigente.
- **V. Maintainability & Forward Compatibility — PASS**: responsabilidades permanecen separadas entre ruta, repositorio y cliente API; no se añade autenticación ni propiedad futura scaffolded.

### Después del diseño

- **I — PASS**: SQL condicional y validación de entrada reutilizan Fastify y `pg` existentes.
- **II — PASS**: se conserva el orden y se usan las vistas actuales de loading/error/empty. Un fallo de filtro no presenta resultados obsoletos como actuales; el cliente ya decodifica el sobre de error.
- **III — PASS**: contrato aditivo, valores enumerados y sobre `Error` alineado con `specs/001-todo-app-mvp/contracts/openapi.yaml`.
- **IV — PASS**: sin escritura ni cambio de esquema; cada petición de lista consulta el estado actualmente persistido.
- **V — PASS**: se modifica la funcionalidad existente en los límites de capa actuales. No hay violaciones que deban justificarse.

## Project Structure

### Documentation (this feature)

```text
specs/002-status-filter-api/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── openapi.yaml
├── checklists/
│   └── requirements.md
└── spec.md
```

### Source Code (repository root)

```text
apps/backend/src/todos/
├── routes.ts          # Querystring status, validation and HTTP response
└── repository.ts      # Optional status predicate over persisted completed
apps/backend/src/server.ts  # Existing validation-to-error mapping
apps/backend/test/todos.routes.test.ts  # API regression tests
apps/frontend/src/
├── api/todos.ts       # Optional status in list request
├── hooks/useTodos.ts  # Refetch selected status and preserve mutations
├── App.tsx            # Connect selection to server results
└── components/TaskStatusFilter.tsx  # Existing selector
apps/frontend/test/
├── App.test.tsx
└── useTodos.test.ts
```

**Structure Decision**: Se extiende el monorepo web actual sin añadir paquetes. El backend valida el querystring y delega el filtro a `TodoRepository`; el cliente y el hook frontend pasan el estado seleccionado por el endpoint existente. Los documentos de diseño nuevos viven únicamente en esta carpeta de feature.

## Compatibility and Error Handling

- `GET /api/v1/todos` sin `status` mantiene la consulta y respuesta actuales.
- `status=pending` equivale a `completed=false`; `status=completed` equivale a `completed=true`.
- Todos los resultados mantienen `created_at DESC, id DESC`; sin coincidencias se devuelve `200` y `[]`.
- Otro valor para `status` devuelve `400` con `error.code=VALIDATION_ERROR`, mensaje de validación y `details.field=status`, conforme a `apps/backend/src/errors.ts` y al manejador de `apps/backend/src/server.ts`.
- Una nueva petición de lista consulta el valor persistido vigente; al cambiar `completed` con el PATCH existente y luego consultar, la tarea corresponde al filtro nuevo.

## Planned Regression Coverage

- Backend: omisión de `status` devuelve el listado completo ordenado; `pending` y `completed` devuelven solo filas coincidentes y preservan el orden; valor desconocido devuelve `400 VALIDATION_ERROR` con `details.field=status`; filtro válido sin coincidencias devuelve `200 []`.
- Backend/repository: el filtro se aplica con parámetros SQL y compara con el booleano existente, sin modificar filas; una lectura posterior a una actualización guardada clasifica la tarea según el valor nuevo.
- Frontend: cambiar el selector solicita el estado elegido y presenta la lista devuelta; un fallo de cambio de filtro no presenta la lista anterior como resultado actual y permite reintentar; el toggle mantiene su respuesta optimista/rollback y la pertenencia visual al filtro actual.
- Pruebas previstas en `apps/backend/test/todos.routes.test.ts`, `apps/frontend/test/App.test.tsx` y `apps/frontend/test/useTodos.test.ts`. Se ejecutarán en la fase de implementación, no durante este plan.

## Pending Decisions

- No quedan decisiones de producto pendientes para este diseño. El frontend usará el endpoint filtrado cuando se elija Pendientes o Completadas y omitirá `status` para Todas.

## Complexity Tracking

No hay violaciones constitucionales ni complejidad adicional que justificar.
