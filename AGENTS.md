# Instrucciones del proyecto

## Contexto y reglas base

- Antes de trabajar, lee `README.md` y `.specify/memory/constitution.md`.
- Consulta `specs/001-todo-app-mvp/` solo como referencia. Nunca modifiques archivos de esa funcionalidad.
- Para la mejora actual, trabaja en `specs/002-status-filter-api/`, salvo que la persona usuaria confirme otra ruta.

## Selección y verificación de la funcionalidad Spec Kit

- Antes de usar cualquier comando Spec Kit, lee `.specify/feature.json`.
- Establece `SPECIFY_FEATURE_DIRECTORY` con la ruta confirmada y ejecuta:
  ```powershell
  $env:SPECIFY_FEATURE_DIRECTORY='specs/002-status-filter-api'
  .specify/scripts/powershell/check-prerequisites.ps1 -Json -PathsOnly
  ```
- Confirma que `FEATURE_DIR` y `FEATURE_SPEC` apuntan a la carpeta y el `spec.md` confirmados. Si no coinciden, detente antes de ejecutar cualquier script que escriba archivos.

## Autorización y alcance

- Hasta recibir autorización explícita para implementar, modifica únicamente documentos de la mejora, `AGENTS.md` y configuración de Spec Kit que la persona usuaria haya autorizado.
- No implementes ni ejecutes `$speckit-converge` hasta recibir autorización.
- Después de autorizar la implementación, sigue `spec.md`, `plan.md`, `tasks.md` y el ADR aprobados. Detente si no están aprobados o si se contradicen.

## Idioma y formato documental

- Redacta en español claro todos los documentos nuevos y reportes de Spec Kit, incluidos criterios, tareas, decisiones, descripciones de contratos y evidencia.
- Conserva los nombres técnicos, nombres de archivos, rutas, comandos, identificadores y valores.
- Conserva la estructura técnica de las plantillas y los encabezados literales requeridos por las herramientas.
- No traduzcas el contenido de `specs/001-todo-app-mvp/`, `.specify/memory/constitution.md` ni la sección administrada delimitada por `<!-- SPECKIT START -->` y `<!-- SPECKIT END -->`.
- No incluyas credenciales ni secretos.

## Comandos documentados

- Inicio con Docker: `docker compose up --build`
- Desarrollo: `npm run dev`
- Pruebas: `npm test`
- Build: `npm run build`
- Lint, si está configurado: `npm run lint`

<!-- SPECKIT START -->
<!-- SPECKIT END -->
