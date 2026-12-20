# Source guidelines

- Name folders in lowercase kebab-case, such as `board-editor/`. Use `__tests__/` for colocated specs. See the [testing guidelines](testing.md).
- Use PascalCase for Vue components, such as `BoardToolbar.vue`. Use descriptive camelCase names for TypeScript modules and prefix Vue composables with `use`.
- Use Vue single-file components with `<script setup lang="ts">` when a component needs scripting. Define typed props and emits.
- Keep the entry point focused on startup and the app shell focused on layout. Group a feature's components, state, and types by feature as the code grows.
- Keep transient canvas interaction state close to the renderer. Commit completed gestures to the board model so undo, storage, and export can consume the same data.
