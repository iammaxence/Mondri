# Mondri

## App summary

Mondri is a local-first whiteboard for sketches, software diagrams, and visual references. Its planned workspaces organize boards and project context. Its planned LLM handoff packages board previews, structured elements and relationships, and referenced images.

## Architecture

Vite serves and builds the Vue 3 frontend. `src/main.ts` mounts the app shell in `src/App.vue` and loads global SCSS from `src/styles/`. Vitest runs specs in `__tests__/` subfolders next to the source they cover. ESLint and TypeScript check the source.

The planned board editor uses Konva on Canvas 2D for drawing, dragging, and zooming. Vue owns the surrounding interface. Keep the board data model independent of both so storage and export can use it directly.

## Guidelines

- [Source and folder naming](guidelines/source.md) covers how to organize and name Vue and TypeScript code.
- [SCSS](guidelines/scss.md) covers shared styles and component styles.
- [Tests](guidelines/testing.md) covers test structure, DOM-driven actions, and reusable fixtures.
