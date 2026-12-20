# IoT Device Management Portal - Todo

> **Last updated:** 2026-12-20

## Phase 0 - Setup (~1.75 h)

- [x] Scaffold `server/` (Express, Mongoose, helmet, cors, dotenv) and `client/` (Angular 17, Material, ngx-echarts); add `.env` with `JWT_SECRET`, `HEARTBEAT_MS`, `OFFLINE_AFTER_MS`, `SWEEP_MS`, `DEMO_MODE` (1 h)
- [x] `scripts/seed.js`: create an admin from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`, and a read-only account from `SEED_USER_EMAIL` and `SEED_USER_PASSWORD` (both in `.env`) (30 min)
- [x] ESLint + Prettier on `server/` and `client/` (single quotes, 2 spaces, 100 columns) and an `npm run lint` script (20 min)

Done when: the server starts on `:3000`, the Angular app loads on `:4200`, and the seeded admin exists in MongoDB.

## Phase 1 - Auth and Users (~8 h)

- [x] `models/User.js` with validation limits (name 2-50, email max 100, role enum) (45 min)
- [x] `models/user.model.ts` interface, and reactive-form validators in `user-form-dialog.component.ts` that match the server limits (30 min)
- [x] `POST /api/auth/login`, `GET /api/auth/me`, login rate limit 5 per 15 min; `requireAuth` in `middleware/auth.js` and `middleware/validate.js`, which `/me` and login need (1 h)
- [x] `middleware/auth.js`: `requireAdmin`; `middleware/error.js` (45 min)
- [x] `users.routes.js`: GET `/api/users` for any logged-in account; POST/PUT/DELETE admin-only, with last-admin (409) and self-delete (400) checks (1.5 h)
- [x] `auth.service.ts`, `auth.interceptor.ts`, `auth.guard.ts`, `admin.guard.ts`, `login.component.ts` (1.5 h)
- [x] `shell.component.ts` (240 px sidebar, 56 px top bar) + `users-page.component.ts` + `user-form-dialog.component.ts`; Add/Edit/Delete shown only to admins (2 h)

Done when: the admin logs in, creates, edits and deletes a user in the UI; the `user` account logs in, sees the Users list with no action buttons, and `curl` with its token returns 200 on `GET /api/users` and 403 on `POST /api/users`.

## Phase 2 - Devices (~5 h)

- [x] `models/Device.js` with limits, indexes, a `deviceKey` from `crypto.randomBytes(16)`, and `simulatedDown` (default false) (45 min)
- [x] `devices.routes.js`: CRUD, `?page=&status=&type=&q=` at 20 per page, 409 on duplicate serial (2 h)
- [x] `PATCH /api/devices/:id/assign`; deleting a user unassigns their devices (45 min)
- [x] `devices-page.component.ts` + `device-form-dialog.component.ts` + `assign-dialog.component.ts`; Add, Edit, Delete and Assign shown only to admins (2 h)
- [x] `models/device.model.ts` (`assignedTo: { _id: string; name: string } | null`), and reactive-form validators in `device-form-dialog.component.ts` that match the server limits (30 min)

Done when: you can create, edit, delete, search, filter and assign devices in the UI, and a duplicate serial returns 409.

## Phase 3 - Real-time and Demo Switch (~5.75 h)

- [x] `POST /api/devices/:id/heartbeat` + `requireDeviceKey` (returns 204 and changes nothing while `simulatedDown`) + `services/statusSweeper.js`, timings from `.env` (1 h)
- [x] `socket/index.js`: JWT handshake, `emitDevice`, `emitStats` with 500 ms debounce (1 h)
- [x] Extend `seed.js`: create 50 devices and write `scripts/devices.json` (id, key, serial) (30 min)
- [x] `scripts/simulator.js`: read `devices.json`, send a heartbeat per device every `HEARTBEAT_MS` (30 min)
- [x] Demo switch API: `demoOnly` middleware, `PATCH /api/devices/:id/simulate`, `PATCH /api/devices/simulate-all` (declared before `/:id`), emit `device:status` + `stats:update` (1 h)
- [x] `socket.service.ts`: apply `device:*` events to the table, with a 600 ms row flash (1 h)
- [x] Demo switch UI: "Simulate" column with a slide toggle, "Take all offline" and "Bring all online" buttons, shown only to admins when `environment.demoMode` is true (45 min)

Done when: with `simulator.js` running 50 devices, flipping a device's switch turns its dot red within 1 s and green again within 1 s in two browser windows without a refresh, and stopping `simulator.js` turns all dots red within 40 s.

## Phase 4 - Dashboard (~4.25 h)

- [x] `stats.service.js` aggregation (incl. `totalUsers`) + `GET /api/stats`; emit `stats:update` when a user is created or deleted (45 min)
- [x] `dashboard.component.ts` + 4 `kpi-card.component.ts` (Total Devices, Online, Offline, Total Users), each linking to its list; Total Users shown to every role (1 h)
- [x] `status-chart.component.ts` (donut) + `type-chart.component.ts` (bar), 300 ms animation (1.5 h)
- [x] `stats.service.ts`: load `/api/stats`, then apply `stats:update` (1 h)

Done when: "Take all offline" on the Devices page moves the Offline KPI to 50 and the donut chart to all red within 1 s with no refresh, and "Bring all online" reverses it.

## Phase 5 - Hardening and Demo (~5.5 h)

- [x] "Reconnecting…" banner, refetch on reconnect, and logout on 401 (1 h)
- [x] Test all 10 PRD edge cases and fix failures (1.5 h)
- [x] README with setup steps, `.env` values for normal and demo timings, and a 5-minute demo script (45 min)
- [ ] ~~Nice-to-have, only if time is left: F11 online-count line chart (30 min)~~ skipped, stays in the Backlog
- [x] Motion polish: status dot fade, KPI number pop, card hover lift, page fade-in, and `prefers-reduced-motion` off switch (30 min)
- [x] Loading, empty and error states on Users, Devices and Dashboard, plus date formatting (45 min)
- [x] Readability pass: remove dead code, check names against `architecture.md`, comment only where the why isn't obvious, `npm run lint` clean (30 min)

Done when: in two browser windows, "Take all offline" makes both dashboards show Offline = 50 within 1 s without a refresh, and all 10 edge cases pass.

## Backlog

- Online-count history chart (F11) if not done in Phase 5
- Simulator with random drop-outs to mimic real network failures
- Device detail page with a heartbeat log
- MQTT ingestion in place of HTTP heartbeats
- httpOnly cookie sessions + refresh tokens
- Password reset and email invites
- CSV import and export of devices
- Audit log of who changed what
- Dark mode
- Docker Compose for one-command setup
- Unit tests (Jest) and e2e tests (Playwright)
