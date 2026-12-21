# Modelo de datos: filtrado de tareas por estado

**Feature**: `002-status-filter-api`
**Fecha**: 2026-12-21
**Fuente**: `spec.md` y modelo vigente en `specs/001-todo-app-mvp/data-model.md`.

## Entidades existentes

### Todo

Se conserva la entidad Todo personal existente y todos sus campos. Esta mejora no agrega, elimina ni cambia campos.

| Campo | Tipo existente | Relevancia para esta mejora |
|---|---|---|
| `id` | UUID | Identificador de salida y desempate del orden actual. |
| `description` | string no vacío, máximo 500 caracteres | Sin cambios. |
| `completed` | booleano, requerido, por omisión `false` | Fuente persistida del filtro: `false` significa pendiente y `true` significa completada. |
| `created_at` | `timestamptz` | Se conserva para el orden descendente existente. |
| `due_date` | `date` nullable | Sin cambios; no interviene en el filtro ni el orden. |

La propiedad API `completed` corresponde a la columna existente `todos.completed`. El filtro lee el valor guardado y no altera la tarea.

## Criterio de consulta

`status` es una entrada opcional de la petición, no un atributo de Todo ni un campo persistido:

| Valor recibido | Condición sobre el campo existente | Resultado |
|---|---|---|
| omitido | Sin predicado de estado | Todas las tareas personales |
| `pending` | `completed = false` | Tareas pendientes |
| `completed` | `completed = true` | Tareas completadas |
| cualquier otro valor | Entrada inválida | `400 VALIDATION_ERROR`, `details.field = "status"` |

Se aceptan literalmente los valores en minúscula `pending` y `completed`. El valor `all` no es válido: para todas las tareas se omite el parámetro.

## Orden y resultado vacío

La consulta sin filtro y ambas consultas filtradas conservan el orden `created_at DESC, id DESC`. Si una consulta válida no encuentra filas, la respuesta es una lista vacía (`200 []`); no se considera un error ni se modifica el estado.

## Persistencia y transiciones

El esquema relacional no cambia. Se conserva `apps/backend/src/db/init.sql`, incluyendo la tabla `todos` y la columna `completed boolean NOT NULL DEFAULT false`. No se requiere migración, nueva tabla, columna, índice o servicio de persistencia.

El PATCH existente puede cambiar `completed` entre `false` y `true`. Una solicitud de listado posterior clasifica la fila de acuerdo con el valor ya guardado. No se incorpora caché ni se almacena un estado de filtro.

## Validación

- `status` admite solo `pending` y `completed` cuando está presente.
- La ausencia de `status` es válida y mantiene la consulta original.
- `status=all`, cadena vacía, valor desconocido o valor no escalar no son valores admitidos; responder con el sobre vigente `VALIDATION_ERROR` y el campo `status`.
- No se aceptan ni definen parámetros de paginación en esta mejora.
