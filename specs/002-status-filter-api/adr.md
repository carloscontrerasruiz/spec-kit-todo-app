# ADR: Filtrar tareas por estado en el servidor

**Estado**: Propuesto
**Fecha**: 2026-12-21
**Feature**: `002-status-filter-api`

## Contexto

La aplicación ya permite elegir Todas, Pendientes o Completadas. En `apps/frontend/src/App.tsx`, el navegador filtra la colección recibida según el campo `completed`. `apps/frontend/src/api/todos.ts` implementa `list()` sin filtro. En backend, `apps/backend/src/todos/routes.ts` atiende `GET /api/v1/todos` mediante `repository.list()`, y `apps/backend/src/todos/repository.ts` lee todas las filas desde PostgreSQL con `ORDER BY created_at DESC, id DESC`.

La especificación `specs/002-status-filter-api/spec.md` pide que el servidor acepte el filtro opcional `status=pending|completed`, conserve todas las tareas y el orden original cuando se omite, distinga estados inválidos de resultados vacíos y refleje el valor persistido de `completed`. El contrato de esta propuesta está en `specs/002-status-filter-api/contracts/openapi.yaml`. El contrato original de `specs/001-todo-app-mvp/contracts/openapi.yaml` no se modifica.

La solución debe conservar React/Vite, Fastify, PostgreSQL, TypeScript y Docker Compose, sin agregar servicios, dependencias, autenticación, paginación o cambios de datos.

## Alternativas consideradas

### A. Filtrar todas las tareas en el navegador

El cliente solicita `GET /api/v1/todos` sin parámetro y filtra localmente según `completed`.

- **Ventajas**: coincide con el comportamiento de `App.tsx`; no requiere cambios de petición al seleccionar un estado y mantiene una respuesta rápida al cambiar entre categorías después de cargar la lista.
- **Desventajas**: transfiere siempre la lista completa; no permite a otros clientes pedir desde el API solo un estado; una futura paginación obligaría al navegador a reunir todas las páginas para conocer globalmente las coincidencias.

### B. Filtrar las tareas en el servidor

El cliente usa `GET /api/v1/todos?status=pending` o `GET /api/v1/todos?status=completed`. Para Todas omite `status`. Fastify valida el valor y PostgreSQL selecciona filas de acuerdo con el `completed` persistido.

- **Ventajas**: satisface la capacidad API solicitada; transfiere solo coincidencias cuando hay filtro; mantiene PostgreSQL como fuente del estado vigente; deja una base más directa para una eventual paginación.
- **Desventajas**: añade una petición al cambiar el selector y requiere coordinar validación, cliente/hook, estados de interfaz y pruebas entre frontend y backend.

## Decisión propuesta

Elegir **B: filtrar en el servidor** y conectar el selector existente con ese contrato.

- `status=pending` corresponde a `completed=false`.
- `status=completed` corresponde a `completed=true`.
- Sin `status`, se conserva el listado completo y el orden `created_at DESC, id DESC`.
- Un valor inválido usa `400 VALIDATION_ERROR`, `details.field=status` y el sobre de error vigente. Un valor válido sin coincidencias usa `200 []`.
- Cada solicitud de listado consulta el estado actualmente persistido; después de guardar un cambio mediante el PATCH existente, la consulta siguiente devuelve la clasificación nueva.
- El contrato es aditivo: mantiene `GET /api/v1/todos`, la respuesta como lista y la compatibilidad para clientes que no envían el parámetro.

## Consecuencias

- Se modifican, durante implementación, `apps/backend/src/todos/routes.ts` y `apps/backend/src/todos/repository.ts` para validar y aplicar el filtro.
- Se modifican `apps/frontend/src/api/todos.ts`, `apps/frontend/src/hooks/useTodos.ts` y `apps/frontend/src/App.tsx` para enviar el estado elegido y mostrar la respuesta correcta.
- Se añaden pruebas previstas en `apps/backend/test/todos.routes.test.ts`, `apps/backend/test/todos.repository.test.ts`, `apps/frontend/test/useTodos.test.ts` y `apps/frontend/test/App.test.tsx`.
- El frontend debe diferenciar una lista global vacía de un filtro válido sin coincidencias y no debe presentar datos de una selección anterior después de fallar el cambio de filtro.
- Los toggles conservan su comportamiento optimista y rollback. El orden existente se aplica tanto a la lista completa como a las listas filtradas.
- No cambia la tabla `todos`, el campo `completed`, la persistencia, el contrato original de `001` ni la constitución.
- La eventual paginación queda fuera de esta decisión y requerirá contrato, criterios y tareas propios.

## Riesgos y mitigaciones

- **Cambio de filtro con error de red**: podría dejar visible un resultado de la selección previa. Mitigar usando la vista de error/reintento existente y evitando presentar filas anteriores como respuesta actual.
- **Doble filtrado en cliente y servidor**: podría producir resultados discordantes si se implementa sin una regla clara. Mantener la lista servida como conjunto base y limitar cualquier filtro local al soporte de la actualización optimista; probar los tres valores del selector.
- **Validación divergente entre contrato y ruta**: el contrato enumera dos valores y la ruta debe rechazar otros mediante el manejador Fastify existente. Verificar `400`, el código y `details.field` en pruebas de ruta.
- **Suposición de escala futura**: la base para paginar no demuestra que se necesite paginación ahora. No agregar límites, cursores o nuevos parámetros en esta feature.

## Condición de revisión

Revisar este ADR si la aplicación deja de ser de una sola colección personal, si la interfaz debe funcionar sin conexión, o si el volumen esperado supera unos cientos de tareas y la carga deja de cumplir el objetivo constitucional de menos de un segundo. También revisarlo antes de diseñar paginación, para definir conjuntamente orden estable, parámetros y compatibilidad. Hasta entonces, mantener la consulta sin paginación descrita aquí.
