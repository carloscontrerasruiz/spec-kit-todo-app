# Arquitectura: consulta de tareas por estado

**Feature**: `002-status-filter-api`
**Estado del diseño**: Propuesta
**Base de rutas y contratos**: `GET /api/v1/todos`, `specs/002-status-filter-api/contracts/openapi.yaml`, `apps/backend/src/todos/routes.ts`, `apps/backend/src/todos/repository.ts`, `apps/frontend/src/api/todos.ts` y `apps/frontend/src/App.tsx`.

## Participantes y componentes existentes

- **Usuario**: elige Todas, Pendientes o Completadas en el selector de estado.
- **Frontend React/Vite**: React corre en el navegador; Vite lo sirve en desarrollo. `apps/frontend/src/App.tsx` tiene el estado del selector y actualmente deriva `visibleTodos` en el navegador. `apps/frontend/src/api/todos.ts` contiene el cliente HTTP.
- **API Fastify**: `apps/backend/src/todos/routes.ts` registra `GET /api/v1/todos` bajo el prefijo de ruta existente; `apps/backend/src/todos/repository.ts` consulta las tareas.
- **Base de datos PostgreSQL**: almacena las tareas en la tabla existente `todos`; `completed` determina si cada tarea está pendiente o completada.

Los diagramas muestran solo el navegador, la API y PostgreSQL, que ya existen en la aplicación. En desarrollo el navegador usa el proxy de Vite; en Docker, la SPA existente se sirve mediante Nginx. No se propone ningún servicio nuevo.

## Alternativa A: el navegador filtra la lista completa

El frontend pide el listado sin parámetro. La API y PostgreSQL entregan todas las tareas en el orden existente; React filtra localmente por `completed`. Este flujo refleja el comportamiento actual de `App.tsx`.

```mermaid
sequenceDiagram
    actor Usuario
    participant React as Frontend React/Vite (navegador)
    participant API as API Fastify
    participant DB as Base de datos PostgreSQL
    Usuario->>React: Selecciona Pendientes o Completadas
    React->>API: GET /api/v1/todos
    API->>DB: SELECT todas las tareas ORDER BY created_at DESC, id DESC
    DB-->>API: Todas las tareas, con completed
    API-->>React: 200 + lista completa
    React->>React: Filtra localmente por completed
    React-->>Usuario: Muestra el subconjunto seleccionado
```

## Alternativa B: el servidor filtra por estado

El selector de React solicita `status=pending` o `status=completed`. Para Todas omite `status`, de modo que se conserva la petición original. Fastify valida el valor y el repositorio pide a PostgreSQL el subconjunto que corresponda, manteniendo el orden existente.

```mermaid
sequenceDiagram
    actor Usuario
    participant React as Frontend React/Vite (navegador)
    participant API as API Fastify
    participant DB as Base de datos PostgreSQL
    Usuario->>React: Selecciona Pendientes o Completadas
    React->>API: GET /api/v1/todos?status=pending|completed
    API->>API: Valida status
    API->>DB: SELECT tareas coincidentes ORDER BY created_at DESC, id DESC
    DB-->>API: Tareas cuyo completed corresponde al filtro
    API-->>React: 200 + lista filtrada
    React-->>Usuario: Muestra las tareas recibidas
    Note over React,API: Para Todas, omitir status conserva GET /api/v1/todos
```

Un valor no admitido termina en `400 VALIDATION_ERROR` con el sobre de error existente. Si un filtro válido no tiene coincidencias, la API responde `200` con `[]`. Una consulta posterior a guardar un cambio en `completed` lee el valor persistido vigente.

## Comparación

| Criterio | A: filtrar en el navegador | B: filtrar en el servidor |
|---|---|---|
| Transferencia de datos | Envía todas las tareas en cada listado, aunque la vista muestre una sola categoría. | Envía solo las coincidencias para `pending` o `completed`; sin parámetro envía todas como hoy. |
| Complejidad | Menos cambios: `App.tsx` ya filtra localmente. No cumple por sí sola la nueva capacidad de consulta del API. | Requiere propagar el estado por el cliente/hook, validarlo en Fastify y filtrarlo en el repositorio. Reutiliza dependencias y componentes existentes. |
| Compatibilidad | El contrato y las peticiones actuales no cambian, pero otros clientes no pueden pedir el subconjunto al servidor. | El parámetro opcional es aditivo. La ausencia conserva la respuesta y el orden actuales. Los clientes existentes pueden seguir sin enviar `status`. |
| Errores y vacío | Un estado inválido del API no aplica porque el navegador no envía filtro. El conjunto completo debe estar disponible para filtrar. | Un valor inválido responde `400 VALIDATION_ERROR`; un filtro válido sin coincidencias responde `200 []`. La UI distingue el vacío filtrado del listado global vacío. |
| Pruebas | Principalmente pruebas del filtrado local de `App.tsx`; no comprueban la nueva semántica de consulta del backend. | Pruebas de ruta y repositorio para valores, omisión, orden, vacío y estado persistido; pruebas frontend para la URL y la vista resultante. |
| Hipótesis de paginación futura | Si se paginara la respuesta completa, el navegador solo podría filtrar las tareas ya cargadas; para un resultado global correcto tendría que descargar todas las páginas. | La consulta ya filtra en la fuente de datos, por lo que una paginación futura podría aplicarse al subconjunto y conservar el orden estable. Esa paginación requeriría una especificación aparte. |

## Síntesis

Se recomienda B porque la necesidad aprobada es que el servidor pueda devolver tareas por estado. A es simple y ya existe para la presentación local, pero mantiene la lista completa en tránsito y no implementa el contrato solicitado. La API mantiene el comportamiento previo al omitir el filtro. No se implementan ni se definen parámetros de paginación en esta mejora.
