# Mondri design system

Liquid Modernism pairs an off-white canvas and thin dividers with cobalt controls, small primary-color accents, and translucent tools. The workspace pigment panel, active indicators, floating controls, and finder share the same liquid treatments.

## Token layers

| Layer | Source | Use |
| --- | --- | --- |
| Primitives | [tokens](../src/app/styles/tokens) | Raw palette, variable typography, spacing, dimensions, radii, borders, shadows, motion, and layers. Use `--primitive-color-*` when assigning a theme color. |
| Semantic | [light theme](../src/app/styles/themes/_light.scss) | Roles such as `--color-primary`, `--color-canvas`, `--color-selection`, `--color-focus`, and `--color-danger`. Brand pigments have their own `--color-brand-*` roles. |
| Component | [component tokens](../src/app/styles/components/_tokens.scss) | Values for individual controls and surfaces that reference shared roles, such as `--input-border` and `--toolbar-button-size`. |

Use semantic or component colors in scoped component styles. Use the shared `--space-*`, `--size-*`, `--radius-*`, and typography scales for layout. Keep user drawing colors and saved geometry in the board editor's data model. The selection outline is interface chrome and uses the theme.

## Style organization

- [main.scss](../src/app/styles/main.scss) loads the tokens, theme, base rules, and reduced-motion overrides.
- Keep Vue component styles in scoped SCSS. Use lowercase kebab-case for names and Sass `@use` or `@forward` for dependencies.
- Use `controls.button` and `controls.input` for shared control styles. Use the `liquid` mixins for glass, pigment chips, or active controls. Glass stays on compact surfaces and includes a solid background fallback.
- Use `abstracts.at-most(compact)` or `abstracts.at-most(tablet)` for responsive layouts and `abstracts.focus-ring` when a component needs its own focus-ring placement.

## Themes and accents

Light is the default. Add a new theme module under `themes/`, forward it from `themes/_index.scss`, and include it on a `[data-theme='…']` selector in `main.scss`. Map the same semantic roles to the new palette and verify text, focus, selection, and feedback contrast. Keep shared component tokens pointing at these roles so they inherit the new theme automatically. Inter Variable is bundled locally for offline use.

## Liquid Identity

Click the active workspace's banner or a workspace's palette button to choose a preset or combine pigments. SQLite stores the ordered pigment IDs. The first pigment supplies the navigation accent, and workspaces with no saved identity use the Original preset.

- [workspaceIdentity.ts](../src/features/workspaces/domain/workspaceIdentity.ts) defines available pigments, presets, and token resolution. To add a pigment, define its `--color-brand-*` role in the theme, add its ID and label to the workspace palette, and allow the same ID in [the API validator](../server/workspaces.js). To add a preset, add a named, ordered pigment list in the same TypeScript module.
- [Workspace theme roles](../src/app/styles/themes/_workspace.scss) derive navigation colors from `--workspace-pigment-primary`, `--workspace-pigment-secondary`, and `--workspace-pigment-tertiary`. A `data-workspace-identity` scope recomputes these roles for the shell or workspace row. Selection text mixes the accent with the theme's text color, and the background uses a lighter tint. Board content and feedback use their own roles.
- [LiquidComposition](../src/shared/liquid-composition/LiquidComposition.vue) accepts CSS colors, a stable seed, dimensions, and an animation option. Layered CSS gives the small banner curved pigment boundaries and reflected highlights. CSS transforms and opacity transition only when the composition changes, with an immediate change for reduced motion. A static pigment fill is available as a fallback.
- SVG paths could give finer path control. Canvas and WebGL are options for greater rendering complexity and would introduce a separate drawing pipeline. To introduce a renderer, keep the same color, seed, dimension, and animation inputs so workspace state and persistence can use it directly.
