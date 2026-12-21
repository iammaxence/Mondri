# Creating a feature

## Start with a feature folder

Create a lowercase kebab-case folder under `src/features/` named for the capability it owns. The board editor is the starting example.

```text
src/features/board-editor/
├── index.ts
├── BoardEditor.vue
└── __tests__/
    └── BoardEditor.spec.ts
```

Keep the feature's components, composables, state, types, and styles together. Start with a flat folder and add subfolders as the feature grows.

## Connect the feature to the app

Export the components and types consumers need through the feature's `index.ts`. Import those exports in `src/app/` where the feature is used. Keep internal modules inside the feature and let the app coordinate features through props and events.

Follow the dependency direction `app → features → shared`. Put components, utilities, or data contracts in `src/shared/` once multiple features consume them.

Keep domain logic pure and apply effects at the feature boundary. See the [functional programming guidelines](functional-programming.md).

## Add tests and styles

Place each spec in a `__tests__/` subfolder beside the source it covers. Follow the [testing guidelines](testing.md) for behavior, naming, and fixtures, the [SCSS guidelines](scss.md) for styling, and the [source guidelines](source.md) for file naming.
