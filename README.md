# Mondri

Mondri is a local-first whiteboard project for sketching software architecture, putting together moodboards, and sharing designs with an LLM.

The current app supports named workspaces, multiple boards, a global finder, and shape editing. It uses Vue 3, TypeScript, SCSS, Vite, and local SQLite storage.

![Mondri whiteboard preview](./mondri-visual.png)

## Roadmap

| Priority | Focus | Skill developed |
| --- | --- | --- |
| P0 | Semantic model for elements and relationships | Domain-Driven Design |
| P0 | Context export for LLMs | AI Engineering |
| P0 | CI and architecture checks | Engineering Excellence |
| P1 | Board format versioning | Data Engineering |
| P1 | Undo/redo and edit integrity | System Design |
| P1 | Performance testing on large boards | Performance Engineering |
| P2 | MCP server | AI Integration |
| P2 | Change history | Data Modeling |
| P3 | Real-time collaboration | Distributed Systems |

Use **Export for LLM** to download a board as a ZIP with a PNG preview, a `context.md` file, versioned board JSON, and referenced images. Both export and import validate the archive with the local API. **Import** shows a summary before creating a new board in the selected workspace. Review the source instructions in the summary and opt in to use them in future LLM exports. Inactive instructions are retained as `importedInstructions` in the board JSON.

The semantic model builds on existing element types and metadata. In parallel, CI will run the test suites, lint, type checking, the production build, and checks for feature boundaries.

Undo and redo already work in the editor. The P1 goal is to verify edit integrity after saving, reloading, and handling revision conflicts.

## Run in Docker with HTTPS

Requires Docker with the Compose v2 plugin.

1. Run from the repository root. Compose generates the certificate and exports the public local CA to `certs/mondri-local-ca.crt`.

   ```sh
   docker compose up --build -d
   ```

2. Add the hostname to `/etc/hosts`.

   ```text
   127.0.0.1 mondri.dev.local
   ```

3. Trust the local CA once. On Ubuntu, run the commands below. If your browser uses its own certificate store, import the same public CA there.

   ```sh
   sudo install -m 0644 certs/mondri-local-ca.crt /usr/local/share/ca-certificates/mondri-local-ca.crt
   sudo update-ca-certificates
   ```

Open [https://mondri.dev.local](https://mondri.dev.local). The development containers use active polling to pick up edits on Windows-mounted drives through WSL.

- **Frontend**. Vite polls its watched files every 300 ms and applies edits under `src/` to the open page. Polling many files can use more CPU on a Windows-mounted drive.
- **API**. [The API watcher](server/src/watch-api.js) checks the API entry point and board archive modules every 300 ms and restarts the Node process after a change.

Rerun the Compose command after changing dependencies or Vite configuration. Workspaces and drawings are saved in `data/mondri.sqlite`.

The [Node API](server/) has its own dependencies and Docker image. To run it independently, install its dependencies with `npm ci` in `server/` and start it with `MONDRI_DATABASE=./mondri.sqlite npm start`. It listens on port 3000 by default.

## Development checks

```sh
npm test             # Run the Vitest suite
npm ci --prefix server
npm run test:api     # Run SQLite API tests
npm run lint         # Check ESLint rules
npm run typecheck    # Check TypeScript and Vue types
npm run build        # Build for production
```

See [AGENTS.md](AGENTS.md) for the architecture and links to the source, SCSS, and testing guidelines. Tests live in `__tests__/` folders next to the source they cover.

## License

[MIT](LICENSE)
