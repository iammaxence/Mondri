# Testing guidelines

## Test structure

Use explicit comments to divide each test into **Given**, **When**, and **Then**.

- **Given** sets up the initial state, test data, component, and any fixtures.
- **When** performs the action under test.
- **Then** asserts the expected outcome.

For an initialization test, use **Given** and **Then**. Mounting the component or initializing the subject is part of **Given**.

## Behavior

- Cover one behavior per test. Name every test `should <expected behavior> when <condition or action>` so developers can understand what the source file should do by reading the tests. For initialization tests, use the initialization condition in the `when` clause.
- Add colocated unit tests for TypeScript modules that contain runtime behavior. Call the module's public functions directly to verify their results and edge cases. Stub dependencies at boundaries such as network requests or canvas drawing. Type-only modules are checked by TypeScript.
- When testing a UI action, find the relevant DOM element and perform the action through it, such as clicking a button or dispatching an input event. This exercises the connection between the rendered element and its handler.
- When a mock or stub is needed across tests, put a reusable fixture in `tests/fixtures/`. Import it where needed and provide fresh state for each test to avoid coupling tests.

## Placement and commands

- Place each spec in a `__tests__/` subfolder of the directory containing the source file it covers. Use the same base name with the `.spec.ts` suffix. For example, `src/features/board-editor/components/BoardToolbar.vue` has its spec at `src/features/board-editor/components/__tests__/BoardToolbar.spec.ts`.
- Use Vitest and Vue mounts to check rendered output and user-visible behavior. Import test functions from `vitest`.
- Run `npm test` once or `npm run test:watch` during development.
