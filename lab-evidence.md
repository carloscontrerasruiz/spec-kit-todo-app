# Evidencia de laboratorio: Spec Kit, BMAD y la mejora de filtros

## Comparación breve

Según [`BMAD-vs-SpecKit.md`](./BMAD-vs-SpecKit.md), **Spec Kit** organiza una mejora pequeña alrededor de `spec.md`, `plan.md`, `tasks.md`, contrato y quickstart, con flujo lineal, rama y carpeta por funcionalidad. Para `002-status-filter-api` resulta ligero y suficiente: la mejora añade el filtro opcional al GET existente y delimita pruebas de regresión.

**BMAD** simula un equipo con roles separados (Analyst, PM, Architect, Scrum Master, Dev y QA), handoffs y artefactos más formales. Su análisis y trazabilidad podrían ayudar a resolver el desacuerdo sobre la inmutabilidad de la API, pero su ceremonia y aprendizaje son más costosos para esta funcionalidad acotada. La elección depende de cuánto rigor formal se necesite para esta decisión de producto.

## Instrucción 1 — Inspección de solo lectura

> Inspecciona únicamente en modo de lectura el repositorio y localiza la operación `GET /api/v1/todos`, el campo persistido y expuesto `completed`, el selector de estado del frontend (“Todas”, “Pendientes”, “Completadas”) y las pruebas existentes relacionadas. Informa rutas y símbolos reales, qué comportamiento se ejecuta actualmente y qué pruebas ya cubren. No edites archivos, no ejecutes Implement ni cambies de rama.

Rutas de referencia de esta inspección: `apps/backend/src/todos/routes.ts`, `apps/backend/src/todos/repository.ts`, `apps/frontend/src/App.tsx`, `apps/frontend/src/components/TaskStatusFilter.tsx`, `apps/frontend/src/api/todos.ts`, `apps/backend/test/todos.routes.test.ts`, `apps/frontend/test/App.test.tsx` y `apps/frontend/test/useTodos.test.ts`.

## Instrucción 2 — Pregunta de revisión sobre el contrato

> **Pregunta de revisión simulada:** ¿Qué significa para este producto que la API sea “absolutamente inmutable” frente a la propuesta de filtrar en el servidor?
>
> Una ampliación compatible agrega el parámetro opcional `status=pending|completed` al `GET /api/v1/todos`, conserva la ruta, la forma de respuesta, el orden y el comportamiento de clientes que omiten el parámetro. Un cambio incompatible exigiría el parámetro, alteraría la ruta o cambiaría la semántica o la forma de la respuesta que esperan los clientes actuales.
>
> ¿Se aprueba una ampliación aditiva compatible manteniendo el GET sin parámetro, o se aplica una prohibición absoluta de cualquier cambio al contrato existente y se descarta este filtro en esa ruta? Si la política es otra, indícala. No des por aprobada ninguna opción sin una decisión explícita.

## Instrucción 3 — Implementación futura condicionada (no ejecutar)

> **No ejecutar esta instrucción ahora.** Solo después de que la persona usuaria apruebe expresamente los cuatro documentos `specs/002-status-filter-api/spec.md`, `plan.md`, `tasks.md` y `adr.md`, implementar las tareas aprobadas de esta mejora. Escribir primero las pruebas previstas y comprobar que fallan antes de implementar; conservar llamadas sin `status`, `created_at DESC, id DESC`, `completed` persistido y el sobre `VALIDATION_ERROR`; no añadir dependencias, servicios, campos, tablas, autenticación ni paginación. No editar la constitución ni `specs/001-todo-app-mvp/contracts/openapi.yaml` sin una aprobación separada explícita. Detenerse si la revisión documental deja el conflicto de inmutabilidad sin resolver.

## Instrucción 4 — Revisión documental

> Revisa en modo de solo lectura `specs/002-status-filter-api/spec.md`, `plan.md`, `tasks.md`, `contracts/openapi.yaml`, `architecture.md` y `adr.md`. Comprueba que cada FR y escenario tenga tareas y pruebas previstas; que el parámetro sea opcional; que omitirlo conserve todas las tareas y el orden original; que los valores inválidos y las listas vacías tengan respuestas distintas; que el estado provenga de `completed` persistido; y que los diagramas, el ADR y las tareas no discrepen sobre la estrategia elegida. Comprueba que la ADR siga marcada **Propuesto** hasta que exista aprobación explícita. Informa hallazgos con rutas, identificadores y gravedad. No edites documentos, código, constitución ni contrato original; no ejecutes pruebas, tareas ni commits.
