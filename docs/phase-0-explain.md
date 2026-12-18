# Phase 0 - Setup: what we built and why

Phase 0 gives us a running server, a running Angular app, two seeded accounts and a lint setup.
No features yet; every later phase builds on this.

## 1. Server (`server/`)

| File | What it does | Why |
|------|--------------|-----|
| `src/config.js` | Loads `server/.env` and exports one `config` object (port, Mongo URI, CORS origin, JWT secret, timings, demo mode) | Only one file reads `process.env`, so names live in one place. Refuses to start if `JWT_SECRET` is missing or under 32 chars (a weak secret lets anyone forge logins). |
| `src/app.js` | Builds the Express app: `helmet`, `cors`, JSON body limit | Kept apart from `server.js` so Socket.IO can share the same HTTP server in Phase 3. |
| `src/server.js` | Connects to MongoDB, then starts listening on `:3000` | Never accepts requests before the database is ready. Startup errors (Mongo down, port in use) print one clear line and exit. |
| `scripts/seed.js` | Creates the `admin` and the read-only `user` account from `.env` | There is no sign-up page, so without it nobody could log in. Safe to re-run: existing emails are skipped. |
| `.env` | Secrets and timings | Never committed (`.gitignore`). |
| `eslint.config.js` | ESLint 10 rules for Node (CommonJS) | Catches bugs like unused or misspelled variables. |

**Security already in place**
- `helmet` adds safe response headers (e.g. `X-Content-Type-Options: nosniff`).
- CORS only allows `http://localhost:4200`.
- Request bodies over 10 KB are rejected.
- Passwords are stored only as bcrypt hashes (cost 10, random salt); the 72-byte bcrypt limit is checked in bytes.
- Emails are stored lowercase, so one person cannot get two accounts by changing case.

**Server packages**
- `express` - web framework for the REST API.
- `mongoose` - MongoDB client with schemas.
- `dotenv` - loads `.env` into `process.env`.
- `helmet` - security headers.
- `cors` - lets the Angular app call the API.
- `bcrypt` - password hashing.
- Dev only: `eslint`, `@eslint/js`, `globals`, `prettier`, `eslint-config-prettier`.

## 2. Client (`client/`)

- Angular 17 standalone app, created with `ng new client --style=scss --routing --ssr=false --skip-git`.
- `@angular/material` for tables, dialogs, toggles and snackbars. Custom theme in `src/styles.scss` (brand colors come later).
- `echarts` 5 + `ngx-echarts` 17 for the dashboard charts in Phase 4.
- `@angular-eslint` (ESLint 8, the version Angular 17 supports) plus Prettier.

## 3. Shared

- `.prettierrc` at the root: single quotes, 2 spaces, 100 columns. Prettier looks up parent folders, so one file covers both apps.
- `npm run lint` checks code and formatting; `npm run format` fixes formatting. Both exist in `server/` and `client/`.
- Lint tools are dev dependencies: they never ship with the app and don't make it slower.

## 4. Decisions and doc changes made in Phase 0

- Latest versions on the server (Express 5, Mongoose 9); Angular 17 stack on the client, which runs on Node 22.
- Express 5 passes errors from `async` routes to the error middleware by itself, so routes need no wrapper.
- Roles are `admin` (everything) and `user` (read-only, can still see every list). The seed creates one of each.
- Dashboard has 4 KPI cards (Total Devices, Online, Offline, Total Users), matching the PRD.
- The seed writes straight to the `users` collection, because `models/User.js` only arrives in Phase 1. Field names already match the model.

## 5. Gotchas we hit

- **Packages installed in the wrong folder:** running `npm install` in the project root created a stray `package.json` there. Always install inside `server/` or `client/`.
- **`--skip-git`:** without it, `ng new` creates a second git repo inside `client/`.
- **`127.0.0.1`, not `localhost`, for MongoDB:** on Node 18+ `localhost` can resolve to IPv6 and fail to connect on Windows.
- **`EADDRINUSE` on port 3000:** an old server was still running. Stop it with Ctrl+C or `Stop-Process`.

## 6. How to run

```powershell
# terminal 1 - API
cd server
npm run dev          # MongoDB connected / API listening on http://localhost:3000

# terminal 2 - Angular
cd client
ng serve             # http://localhost:4200

# once, or after wiping the database
cd server
npm run seed
```
