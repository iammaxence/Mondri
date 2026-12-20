# Mondri

Mondri is a local-first whiteboard project for sketching software architecture, putting together moodboards, and sharing designs with an LLM.

The repository currently contains the frontend scaffold built with Vue 3, TypeScript, SCSS, and Vite.

## Planned features

- Project workspaces with multiple boards and a shared brief.
- Freehand drawing, shapes, images, and a shared library of reusable figures.
- Named elements with custom fields and labeled connectors that follow elements as they move.
- A downloadable LLM handoff with board previews, Markdown context, structured JSON, and referenced images.
- Offline use in a local container with data stored on your machine.

## Run locally

Use Node.js 22.22.2 or newer in the 22.x series, 24.15.0 or newer in the 24.x series, or Node.js 26 or newer. From the repository directory, run the following and open the local URL printed by Vite.

```sh
npm ci
npm run dev
```

## Development

```sh
npm test             # Run the Vitest suite
npm run lint         # Check ESLint rules
npm run typecheck    # Check TypeScript and Vue types
npm run build        # Build for production
```

See [AGENTS.md](AGENTS.md) for the architecture and links to the source, SCSS, and testing guidelines. Tests live in `__tests__/` folders next to the source they cover.

## License

[MIT](LICENSE)
