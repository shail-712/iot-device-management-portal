# IoT Device Management Portal

A desktop web app for managing portal users and IoT devices, assigning devices to users, and
watching a live dashboard of device health. Devices send a heartbeat every few seconds; the server
marks a silent device offline and pushes every change to open browsers over Socket.IO, so nobody
has to refresh. A simulator script stands in for real devices.

**Stack:** Angular 17 + Angular Material + ECharts (client), Node 22 + Express 5 + Socket.IO 4 +
Mongoose 9 (server), MongoDB.

Plan and design: [docs/prd.md](docs/prd.md), [docs/architecture.md](docs/architecture.md),
[docs/TODO.md](docs/TODO.md). What each phase built: `docs/phase-*-explain.md`.

## Requirements

- Node.js 22 and npm
- MongoDB 7 or newer, running on `127.0.0.1:27017`
- Angular CLI 17 (`npm install -g @angular/cli@17`), or use `npx ng` instead of `ng`

## Setup

Run these once. Each block says which folder it runs in. Never run `npm install` in the project
root.

```powershell
# in server/
npm install

# in client/
npm install
```

Create `server/.env` (it is git-ignored, never commit it):

```ini
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/iot-portal
CLIENT_ORIGIN=http://localhost:4200

# At least 32 characters. Generate one with:
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
JWT_SECRET=

# Timings in ms - see "Normal and demo timings" below
HEARTBEAT_MS=5000
OFFLINE_AFTER_MS=30000
SWEEP_MS=10000

# true only during a demo: turns on the demo switch endpoints
DEMO_MODE=false

# Accounts created by npm run seed (passwords 8-72 characters)
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=
SEED_USER_EMAIL=viewer@example.com
SEED_USER_PASSWORD=
```

Then seed the database:

```powershell
# in server/
npm run seed
```

This creates the admin and the read-only `user` account, 50 devices (`SIM-0001` to `SIM-0050`),
and `server/scripts/devices.json`, which holds every device's secret key for the simulator. That
file is git-ignored: never commit it. The seed is safe to re-run; it skips what already exists and
rewrites `devices.json` (so devices added in the UI are simulated too).

## Run

Three terminals:

```powershell
# terminal 1, in server/ - the API and Socket.IO on http://localhost:3000
npm run dev

# terminal 2, in server/ - sends a heartbeat for every device in devices.json
npm run simulate

# terminal 3, in client/ - the app on http://localhost:4200
ng serve
```

Log in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (can change everything) or
`SEED_USER_EMAIL` / `SEED_USER_PASSWORD` (read-only: sees everything, changes nothing).

## Normal and demo timings

| Setting | Normal | Demo | Meaning |
|---------|--------|------|---------|
| `HEARTBEAT_MS` | 5000 | 2000 | How often the simulator sends a heartbeat per device |
| `OFFLINE_AFTER_MS` | 30000 | 6000 | Silence after which a device counts as offline |
| `SWEEP_MS` | 10000 | 2000 | How often the server checks for silent devices |
| `DEMO_MODE` | `false` | `true` | Turns on the demo switch |

A silent device shows as offline within `OFFLINE_AFTER_MS + SWEEP_MS`: 40 s normally, 8 s with
demo timings. Restart `npm run dev` and `npm run simulate` after changing `.env`.

**Demo switch:** it needs two settings that must match:
`DEMO_MODE=true` in `server/.env`, and `demoMode: true` in
`client/src/environments/environment.ts`. Then admins see a "Simulate" toggle on each device and
"Take all offline" / "Bring all online" buttons. Set both back to `false` after the demo, so
nobody can fake device status.

## 5-minute demo script

Before you start: demo timings and demo mode on (see above), `npm run seed` done, all three
terminals running. Open two browser windows side by side, the second one private (each tab has
its own login), both logged in as the admin. Window A on **Devices**, window B on **Dashboard**.

1. **Login and roles (30 s).** Show the login page; a wrong password gives "Invalid email or
   password". Log in as admin: you land on the Dashboard.
2. **Dashboard (45 s).** Four cards: Total Devices 50, Online 50, Offline 0, Total Users. The
   green donut and the bar chart by device type. Point at the pulsing "Live" pill. Click the
   **Online** card: it opens the device list filtered to online devices. Go back.
3. **Device management (60 s).** In A: search for a serial, filter by type, add a device (a
   duplicate serial shows an error under the field), edit it, assign it to a user. B's Total
   Devices goes up by one with no refresh.
4. **Live status (60 s).** In A, switch one device off with its toggle: its dot turns red within
   1 s, and B's Offline card goes to 1. Switch it back on.
5. **Take all offline (45 s).** In A, click **Take all offline**: every dot turns red and B's
   donut goes all red with Offline = 50, within 1 s. Click **Bring all online**: everything turns
   green again.
6. **Real outage (45 s).** Stop the simulator with Ctrl+C. Within about 8 s, the server marks
   every device offline on its own and both windows follow. Start the simulator again: all green.
7. **Read-only role (30 s).** Log in as the `user` account in B: the same lists and dashboard,
   updating live, but no Add, Edit, Delete, Assign or Simulate controls. (The API answers 403
   if it tries anyway.)
8. **Resilience (optional, 15 s).** Stop the API server: a "Reconnecting…" banner appears.
   Start it again: the banner goes away and the data reloads.

## Scripts

| Folder | Command | What it does |
|--------|---------|--------------|
| `server/` | `npm run dev` | API with auto-restart on file changes |
| `server/` | `npm start` | API without auto-restart |
| `server/` | `npm run seed` | Accounts, 50 devices, `scripts/devices.json` |
| `server/` | `npm run simulate` | Heartbeats for every device in `devices.json` |
| `server/`, `client/` | `npm run lint` | ESLint + Prettier check |
| `server/`, `client/` | `npm run format` | Fix formatting with Prettier |
| `client/` | `ng serve` / `ng build` | Dev server / production build in `client/dist/` |

## Troubleshooting

- **`EADDRINUSE` on port 3000:** an old server is still running. Stop it with Ctrl+C in its
  terminal.
- **"MongoDB" errors at start:** check that MongoDB runs; use `127.0.0.1`, not `localhost`, in
  `MONGO_URI` (Node can try IPv6 first on Windows).
- **`JWT_SECRET must be set...`:** the secret is missing or shorter than 32 characters.
- **Simulator prints `scripts/devices.json not found`:** run `npm run seed` first.
- **Simulator prints `HTTP 404` for some devices:** they were deleted; run `npm run seed` again to
  rewrite `devices.json`.
- **Toggles show but every click says "Not found":** `demoMode` is on in the client but
  `DEMO_MODE` is not `true` in `server/.env` (or the server was not restarted).
- **Logged out unexpectedly:** the login lasts 8 hours, and closing the tab ends it.
