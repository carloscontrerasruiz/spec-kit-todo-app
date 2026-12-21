# Investigación y decisiones: filtrado de tareas por estado

**Feature**: `002-status-filter-api`
**Fecha**: 2026-12-21
**Fuente**: `spec.md`, constitución v1.1.0 y código actual del repositorio.

## 1. Dónde aplicar el filtro: navegador o servidor

**Decisión**: El servidor aplica el filtro de estado. El selector existente de React usa el parámetro del endpoint para pedir el conjunto correspondiente.

**Evidencia y rationale**:

- `apps/frontend/src/App.tsx` ya filtra localmente `todos` en `visibleTodos` según `taskStatus` (`pending`, `completed` o `all`). Este comportamiento solo filtra la lista que recibió el navegador y no satisface por sí mismo la capacidad especificada para el servidor.
- `apps/frontend/src/api/todos.ts` exporta `list()` sin argumento y solicita `GET /api/v1/todos`.
- `apps/backend/src/todos/routes.ts` atiende el GET delegando en `repository.list()`.
- `apps/backend/src/todos/repository.ts` obtiene de PostgreSQL todos los registros con `ORDER BY created_at DESC, id DESC`.
- Filtrar en servidor permite a los clientes API solicitar únicamente el estado buscado, mantiene la clasificación alineada con el dato persistido y evita depender de que el cliente haya descargado el conjunto completo. El costo es una solicitud al cambiar el selector; se conserva el manejo de loading/error existente.

**Alternativa considerada — filtro solo en navegador**: es simple y la lógica ya existe en `App.tsx`, pero el endpoint seguiría devolviendo todas las tareas y una respuesta de API no cumpliría la nueva funcionalidad. Se descarta como implementación principal. El filtro local duplicado debe retirarse o quedar subordinado a los resultados del servidor para que la interfaz no presente resultados contradictorios.

**Comportamiento de errores en la interfaz**: si una solicitud de filtro falla, el frontend debe usar su estado de error y reintento sin mostrar como resultado actual las filas de la selección anterior. El cambio no altera el rollback de las mutaciones existentes.

## 2. Parámetro y compatibilidad

**Decisión**: Query parameter opcional `status`. Acepta `pending` y `completed`. Omitirlo significa todas las tareas; `status=all` no se admite.

**Rationale**: Esta convención quedó resuelta en la sesión de aclaración de `spec.md`. Es aditiva: clientes previos que no envían el parámetro conservan la respuesta original. No cambia URL base, método, forma de la lista ni campos del objeto Todo.

**Alternativa considerada**: un booleano `completed=true|false` reutilizaría el nombre del campo, pero no representaría de forma tan directa la categoría “pending” del selector y requeriría que clientes conocieran la inversión semántica. Se elige `status` con valores de categoría.

## 3. Validación de estados inválidos

**Decisión**: Validar `status` con los valores permitidos en el esquema de querystring Fastify. Un valor distinto debe usar el manejador existente y responder `400` con el sobre `{ error: { code, message, details? } }`, `code=VALIDATION_ERROR` y `details.field=status`.

**Evidencia**: `apps/backend/src/errors.ts` asigna `400` a `VALIDATION_ERROR`; `apps/backend/src/server.ts` transforma errores de Ajv a ese sobre y deriva `details.field` de la ruta del campo. `apps/backend/test/todos.routes.test.ts` verifica ese patrón para descripción, `completed` y fechas.

**Alternativa considerada**: aceptar silenciosamente un valor desconocido como si no hubiera filtro o como cero resultados confundiría un error de entrada con una consulta válida. Se descarta por los requisitos y la convención establecida.

## 4. Filtrado de persistencia y orden

**Decisión**: Añadir un argumento opcional de estado al listado del repositorio. Cuando no existe, conservar la consulta actual. Cuando existe, comparar la columna `completed` con un parámetro booleano SQL. En ambas variantes conservar `ORDER BY created_at DESC, id DESC`.

**Rationale**: `completed` ya es `boolean NOT NULL DEFAULT false` en `apps/backend/src/db/init.sql`. El repositorio actual ya mapea y devuelve ese campo. No se necesita columna, índice, tabla, migración o representación nueva de datos. El booleano de comparación se deriva solo de la enumeración validada, y se pasa como valor parametrizado.

## 5. Estado más reciente

**Decisión**: Cada solicitud GET lee el estado vigente en PostgreSQL. Tras el éxito del PATCH existente que cambia `completed`, una siguiente petición GET refleja la nueva clasificación.

**Rationale**: Esta respuesta fue confirmada en `spec.md`. El repositorio `update()` ya persiste el PATCH y devuelve la fila actualizada. El listado debe consultar la columna persistida en cada petición; no se introduce caché ni estado derivado almacenado.

## 6. Pruebas previstas

- `apps/backend/test/todos.routes.test.ts`: sin estado, ambos filtros, valor inválido con campo `status`, ausencia de coincidencias y orden.
- Cobertura de repositorio (en el mismo archivo o una prueba de repositorio si la fase de tareas determina una ubicación dedicada): valor booleano parametrizado, preservación de orden y clasificación después de un update persistido.
- `apps/frontend/test/App.test.tsx` y `apps/frontend/test/useTodos.test.ts`: selección del filtro, URL solicitada, transición después del cambio guardado y lista vacía/error.
- Las pruebas se escribirán y ejecutarán en implementación según el flujo TDD del proyecto; este plan no realiza cambios en código ni ejecuta la suite.

## Decisiones pendientes

No hay decisiones de producto pendientes. La elección de integrar el selector frontend con el filtro servidor es el diseño recomendado para que la aplicación use la capacidad añadida y tenga una sola fuente para los resultados.
