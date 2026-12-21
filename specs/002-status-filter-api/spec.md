# Especificación de funcionalidad: Filtrado de tareas por estado

**Feature Branch**: `[002-status-filter-api]`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "Ampliar la aplicación Todo App para que el servidor pueda devolver las tareas según el estado solicitado: todas, pendientes o completadas. Conservar la consulta original cuando no se solicita filtro y el orden existente. Si no hay coincidencias, devolver una lista vacía; distinguir un estado inválido de una consulta correcta. Las tareas siguen siendo personales y su estado se conserva en la base de datos. Excluir autenticación, paginación, cambios al modelo de datos y servicios nuevos. Incluir pruebas de regresión previstas."

## Clarifications

### Session 2026-12-21

- Q: ¿Qué nombre debe tener el parámetro para solicitar solo tareas pendientes o solo completadas? → A: Usar `status=pending` o `status=completed`; omitir `status` devuelve todas.
- Q: Después de que se guarde un cambio de estado, ¿qué debe ocurrir en la siguiente consulta filtrada? → A: Debe reflejar el estado guardado en esa siguiente consulta.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consultar tareas por estado (Priority: P1)

Como persona que usa la aplicación, quiero pedir todas mis tareas, solo las pendientes o solo las completadas, para encontrar con claridad las tareas que necesito ver.

**Why this priority**: Es la capacidad central de la mejora. El filtro del servidor debe complementar el selector de estado existente y permitir consultar los resultados por separado.

**Independent Test**: Con tareas personales pendientes y completadas, solicitar cada estado y comprobar que cada respuesta contiene exactamente las tareas correspondientes; comprobar también que no haya coincidencias devuelve una lista vacía.

**Acceptance Scenarios**:

1. **Given** tareas personales pendientes y completadas, **When** se consulta sin parámetro `status`, **Then** se devuelven ambos grupos en el orden existente: más recientes primero y, en empate, por identificador descendente.
2. **Given** tareas personales pendientes y completadas, **When** se consulta con `status=pending`, **Then** solo se devuelven las tareas cuyo estado guardado indica que siguen pendientes, respetando el orden existente.
3. **Given** tareas personales pendientes y completadas, **When** se consulta con `status=completed`, **Then** solo se devuelven las tareas cuyo estado guardado indica que están completadas, respetando el orden existente.
4. **Given** que no hay tareas del estado solicitado, **When** se consulta ese estado válido, **Then** la respuesta es una lista vacía y la consulta se considera correcta.
5. **Given** una petición con un valor de estado no admitido, **When** se consulta la lista, **Then** se devuelve el error de validación establecido por la API y no se presenta la petición como una consulta válida sin resultados.
6. **Given** una petición sin filtro, **When** se consulta la lista, **Then** se conserva el comportamiento original de devolver todas las tareas en el orden existente.
7. **Given** que el estado de una tarea se ha guardado con éxito, **When** se realiza la siguiente consulta con `status=pending` o `status=completed`, **Then** la tarea aparece solo en el resultado que corresponda a su estado guardado actual.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST permitir filtrar tareas personales mediante el parámetro `status`, aceptando `pending` y `completed`; cuando `status` se omite, MUST devolver todas las tareas personales.
- **FR-002**: El sistema MUST mantener la consulta original cuando no se proporciona un filtro de estado: devolver todas las tareas personales.
- **FR-003**: El sistema MUST seleccionar las tareas pendientes y completadas según el valor persistido de `completed`; no MUST alterar ni sustituir ese estado al filtrar.
- **FR-004**: El sistema MUST preservar en todas las consultas el orden actual: fecha de creación descendente y, a igualdad de fecha, identificador descendente.
- **FR-005**: El sistema MUST responder con HTTP 200 y una lista vacía cuando una consulta válida no encuentre tareas coincidentes.
- **FR-006**: El sistema MUST rechazar valores de estado no admitidos con HTTP 400 y el error `VALIDATION_ERROR`, diferenciándolos de una consulta válida cuyo resultado es una lista vacía.
- **FR-007**: El sistema MUST conservar el alcance personal existente de las tareas y no MUST introducir autenticación ni propiedad por usuario.
- **FR-008**: El sistema MUST incluir pruebas de regresión previstas para el listado sin filtro, cada estado admitido, el resultado vacío, los valores inválidos y el orden de los resultados.
- **FR-009**: La mejora MUST limitarse al filtrado de la consulta existente; no MUST introducir paginación, cambios al modelo de datos ni servicios nuevos.
- **FR-010**: Cada consulta filtrada MUST seleccionar según el estado que esté guardado en ese momento; una consulta posterior a un cambio de estado guardado MUST reflejar el nuevo estado.

### Key Entities *(include if feature involves data)*

- **Tarea personal**: Elemento Todo existente, con el campo booleano `completed` ya persistido. El filtrado solo determina qué elementos se devuelven; no cambia los datos ni su estado.
- **Criterio de estado de consulta**: Parámetro opcional `status`; `pending` incluye solo pendientes, `completed` incluye solo completadas y omitirlo incluye todas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En pruebas de regresión, el 100 % de las consultas válidas para todas, pendientes y completadas devuelve únicamente el conjunto correspondiente y conserva el orden existente.
- **SC-002**: El 100 % de las consultas válidas sin coincidencias devuelve una lista vacía, sin error de validación.
- **SC-003**: El 100 % de los valores de estado no admitidos produce una respuesta de validación diferenciable de una lista vacía.
- **SC-004**: El 100 % de las pruebas de regresión para peticiones sin filtro confirma que se conserva la respuesta original con todas las tareas.
- **SC-005**: La mejora no requiere campos nuevos, migraciones del modelo de datos, autenticación, paginación ni servicios adicionales.
- **SC-006**: En el 100 % de las pruebas de regresión, una consulta filtrada posterior a guardar un cambio de estado refleja el estado guardado más reciente.

## Assumptions

- Se conserva el recurso de listado existente y su contrato de respuesta como lista de tareas; el filtro cambia únicamente qué tareas incluye la respuesta.
- “Pendientes” corresponde a `completed=false`; “completadas” corresponde a `completed=true`.
- La API conserva su sobre de error de validación existente para valores inválidos.
- No solicitar filtro equivale a la consulta anterior, que devuelve todas las tareas personales.
- “Todas” se representa únicamente omitiendo el filtro. No se admite un valor explícito `status=all`.
- Las pruebas aquí descritas son entregables previstos; esta especificación no implementa ni ejecuta cambios.
