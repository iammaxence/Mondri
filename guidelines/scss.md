# Mondri design system

Liquid Modernism pairs an off-white canvas and thin dividers with cobalt controls, small primary-color accents, and translucent tools. The workspace pigment panel, active indicators, floating controls, and finder share the same liquid treatments.

## Token layers

| Layer | Source | Use |
| --- | --- | --- |
| Primitives | [tokens](../src/app/styles/tokens) | Raw palette, variable typography, spacing, dimensions, radii, borders, shadows, motion, and layers. Use `--primitive-color-*` when assigning a theme color. |
| Semantic | [light theme](../src/app/styles/themes/_light.scss) | Roles such as `--color-primary`, `--color-canvas`, `--color-selection`, `--color-focus`, and `--color-danger`. Brand pigments have their own `--color-brand-*` roles. |
| Component | [component tokens](../src/app/styles/components/_tokens.scss) | Values for individual controls and surfaces that reference shared roles, such as `--input-border` and `--sidebar-row-selection`. |

Use semantic or component colors in scoped component styles. Use the shared `--space-*`, `--size-*`, `--radius-*`, and typography scales for layout. Keep user drawing colors and saved geometry in the board editor's data model. The selection outline is interface chrome and uses the theme.

## Style organization

- [main.scss](../src/app/styles/main.scss) loads the tokens, theme, base rules, and reduced-motion overrides.
- Keep Vue component styles in scoped SCSS. Use lowercase kebab-case for names and Sass `@use` or `@forward` for dependencies.
- Use `controls.button` and `controls.input` for shared control styles. Use the `liquid` mixins for glass, pigment chips, or active controls. Glass stays on compact surfaces and includes a solid background fallback.
- Use `abstracts.at-most(compact)` or `abstracts.at-most(tablet)` for responsive layouts and `abstracts.focus-ring` when a component needs its own focus-ring placement.

## Themes and accents

Light is the default. Add a new theme module under `themes/`, forward it from `themes/_index.scss`, and include it on a `[data-theme='…']` selector in `main.scss`. Map the same semantic roles to the new palette and verify text, focus, selection, and feedback contrast. Keep shared component tokens pointing at these roles so they inherit the new theme automatically. Inter Variable is bundled locally for offline use.

To give different workspaces their own color composition, override `--workspace-pigment-blue`, `--workspace-pigment-red`, and `--workspace-pigment-yellow` on the pigment panel or its workspace container. The shared gradient uses these properties directly.
