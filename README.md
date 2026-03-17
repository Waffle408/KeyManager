# Key Manager

In-house desktop key-management system: **Electron + Vue 3 + Vite + MySQL**.

## Setup

```bash
npm install
```

## Develop

Start the Vue dev server and Electron in one go (Vite on port 5173, then Electron loads it):

```bash
npm run dev
```

Or manually: run `npx vite` in one terminal, then `VITE_DEV_SERVER_URL=http://localhost:5173 electron .` in another.

## Build & run

```bash
npm run build
npm start
```

## Structure

- **electron/main.js** — Electron main process (DB, IPC, window)
- **electron/preload.js** — Preload script; exposes `window.api.db.*`
- **src/** — Vue 3 app (Vite)
- **schema.sql** — MySQL schema (employees, keys, cabinets, assignments, audit_log)
- **migrations/** — SQL for existing DBs; see `migrations/README.md`. If you see `Unknown column 'c.key_prefix'`, run `003_add_cabinet_key_prefix.sql`.

## API (renderer)

- `window.api.db.list()` — list saved DB profiles
- `window.api.db.create(config)` — create DB, run schema, verify tables, save profile
- `window.api.db.connect(id)` — connect to a saved profile
