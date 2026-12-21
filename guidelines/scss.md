# SCSS guidelines

- Keep global styles and shared CSS custom properties in `src/app/styles/main.scss`.
- Keep component-specific styles in `<style scoped lang="scss">` blocks.
- Use lowercase kebab-case for SCSS filenames, CSS classes, and custom properties.
- Use shared custom properties for recurring visual values and Sass modules via `@use` when splitting styles into multiple files.
