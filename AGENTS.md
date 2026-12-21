# Mondri

## App summary

Mondri is a local-first whiteboard for sketches, software diagrams, and visual references. Workspaces organize boards and project context. Its planned LLM handoff packages board previews, structured elements and relationships, and referenced images.

## Architecture

Vite serves and builds the Vue 3 frontend. `src/main.ts` mounts the shell in `src/app/`, which owns app-wide layout and styles. Product features live in `src/features/`. The board editor is the first feature and owns the Konva canvas. Keep the board data model independent of Vue and Konva so storage and export can use it directly.

The workspace feature owns navigation, the global finder, and the API client. The app shell passes board scenes to the editor and saves completed edits through the local Node.js and SQLite service.

Vitest runs specs in `__tests__/` subfolders next to the source they cover. ESLint and TypeScript check the source.

## Guidelines

- [Creating a feature](guidelines/features.md) covers feature layout, exports, and app integration.
- [Functional programming](guidelines/functional-programming.md) covers pure domain logic, immutable state, and effects.
- [Source and folder naming](guidelines/source.md) covers how to organize and name Vue and TypeScript code.
- [SCSS](guidelines/scss.md) covers shared styles and component styles.
- [Tests](guidelines/testing.md) covers test structure, DOM-driven actions, and reusable fixtures.
