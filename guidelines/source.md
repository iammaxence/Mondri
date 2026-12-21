# Source guidelines

- Name folders in lowercase kebab-case, such as `board-editor/`. Use `__tests__/` for colocated specs. See the [testing guidelines](testing.md).
- Use PascalCase for Vue components, such as `BoardToolbar.vue`. Use descriptive camelCase names for TypeScript modules and prefix Vue composables with `use`.
- Use Vue single-file components with `<script setup lang="ts">` when a component needs scripting. Define typed props and emits.
- Keep `src/main.ts` focused on startup. Put the shell, global styles, and app-level composition in `src/app/`.
- Put each product feature in `src/features/<feature-name>/`. Keep its components, state, types, and styles together. Add subfolders as needed.
- Expose the parts a consumer needs through the feature's `index.ts`. Import a feature from its entry point. The app coordinates features through props and events, and each feature owns its internal state.
- Follow the dependency direction from app to features to shared code. Use `src/shared/` for components, utilities, and data contracts once multiple features consume them. Shared modules depend only on other shared modules and external libraries.
- Keep transient canvas interaction state close to the renderer. Commit completed gestures to the board model so undo, storage, and export can consume the same data.
