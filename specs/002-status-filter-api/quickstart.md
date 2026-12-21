# Inicio rápido: filtro de tareas por estado

**Feature**: `002-status-filter-api`
**Audiencia**: Desarrollo y revisión funcional después de implementar la mejora.

Esta guía valida el comportamiento propuesto sin cambiar el flujo de inicio existente. Para levantar los servicios, seguir [quickstart de Todo App MVP](../../001-todo-app-mvp/quickstart.md).

## Prerrequisitos

- Docker Desktop o Docker Engine con Compose v2, o el entorno híbrido documentado por el MVP.
- Una instancia de la aplicación ejecutándose en `http://localhost:3000` para llamadas directas al backend, o el proxy de frontend en `http://localhost:8080`.
- Tareas personales con ambos valores de `completed` para verificar los dos filtros.

## Verificación manual del contrato

Las llamadas siguientes usan el backend local:

```bash
# Sin filtro: lista completa en orden de creación descendente y luego id descendente
curl -sS 'http://localhost:3000/api/v1/todos' | jq

# Solo pendientes: completed=false
curl -sS 'http://localhost:3000/api/v1/todos?status=pending' | jq

# Solo completadas: completed=true
curl -sS 'http://localhost:3000/api/v1/todos?status=completed' | jq

# Estado inválido: esperar HTTP 400 y VALIDATION_ERROR, no una lista vacía
curl -sS -i 'http://localhost:3000/api/v1/todos?status=other'
```

La respuesta inválida conserva el sobre `{ "error": { "code", "message", "details" } }` e incluye `details.field = "status"`. `status=all` también es inválido; omitir el parámetro es la única forma de pedir todas las tareas.

## Casos de aceptación

1. Con tareas pendientes y completadas, comparar los tres listados con los valores guardados. Cada lista conserva `createdAt DESC, id DESC`.
2. Consultar un estado que no tenga coincidencias; esperar `200` y `[]`.
3. Cambiar una tarea con el PATCH existente, por ejemplo `{"completed":true}`, esperar `200`, y volver a consultar ambos filtros. La siguiente lectura debe incluirla en `status=completed` y excluirla de `status=pending`.
4. Omitir `status` y confirmar que se mantiene la respuesta completa anterior.
5. Cambiar “Pendientes”, “Completadas” y “Todas” en el selector existente. Esperar que el cliente solicite `status=pending`, `status=completed` o que omita el parámetro, respectivamente, y muestre el conjunto devuelto.
6. Probar un valor inválido desde un cliente API y confirmar que la respuesta de validación se diferencia del estado vacío.
7. Detener el backend, cambiar el filtro y confirmar que la interfaz muestra un error con posibilidad de reintentar, sin presentar como actual una lista obtenida para el filtro anterior.

## Pruebas de regresión automatizadas previstas

Después de implementar, ejecutar desde la raíz:

```bash
npm test
```

La cobertura prevista está descrita en `plan.md` y se centra en `apps/backend/test/todos.routes.test.ts`, `apps/frontend/test/App.test.tsx` y `apps/frontend/test/useTodos.test.ts`. Esta guía documenta los resultados esperados; no implementa ni ejecuta pruebas.

## Límites de esta mejora

- No requiere cambiar `.env`, Compose, Nginx ni Vite.
- No agrega campos, tablas, índices o migraciones.
- No define paginación, autenticación, propiedad por usuario ni otros parámetros de consulta.
- El contrato OpenAPI propuesto está en [`contracts/openapi.yaml`](./contracts/openapi.yaml); no se modifica el contrato original del MVP.
