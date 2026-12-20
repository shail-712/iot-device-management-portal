# Phase 3 - Real-time and Demo Switch: what we built and why

Phase 3 makes the app live. Devices send heartbeats, the server marks silent devices offline, and
every change is pushed to open browsers over Socket.IO, so nobody has to refresh. In demo mode, an
admin can switch one device, or all of them, offline or online from the Devices page.

## 1. Server (`server/`)

| File | What it does | Why |
|------|--------------|-----|
| `src/middleware/auth.js` | Adds `requireDeviceKey` (checks `x-device-key`, 404 unknown device, 401 wrong key) and `demoOnly` (404 unless `DEMO_MODE=true`) | A device has no JWT; its 32-hex key is its password. The demo routes don't exist outside a demo. |
| `src/routes/devices.routes.js` | `POST /:id/heartbeat` (above `requireAuth`), `PATCH /simulate-all` and `PATCH /:id/simulate` (before the `/:id` routes), and an emit after every write | Heartbeats need a key, not a login. `simulate-all` must come first or Express reads it as an id. |
| `src/services/statusSweeper.js` | Every `SWEEP_MS`, sets `offline` on online devices silent for more than `OFFLINE_AFTER_MS`, and emits `device:status` for each | "Server decides, client obeys": no browser timers, so every screen agrees. |
| `src/socket/index.js` | `initSocket` (JWT handshake), `emitDevice`, `emitStats` (500 ms) | One place that talks to browsers. A bad or missing token gets `connect_error: Unauthorized`. |
| `src/services/stats.service.js` | `getStats()` returns `{ total, online, offline, byType, totalUsers }` | `stats:update` needs these counts now; Phase 4's `GET /api/stats` reuses the same function. |
| `src/routes/users.routes.js` | Deleting a user emits `device:updated` for each device that gets unassigned | The PRD §6 edge case; open Devices pages show "Unassigned" at once. |
| `src/server.js` | Calls `initSocket(server)`, then `startStatusSweeper()` after MongoDB connects | Socket.IO shares port 3000 with Express. |
| `scripts/seed.js` | Also creates `SIM-0001` ... `SIM-0050` (the 4 types in turn) and writes `scripts/devices.json` | Re-runnable: existing serials are skipped. The file lists **every** device, so devices added in the UI are simulated too after a re-seed. |
| `scripts/simulator.js` | Reads `devices.json` and sends one heartbeat per device every `HEARTBEAT_MS`; prints `50/50 heartbeats accepted` each round | Stands in for real devices (no MQTT). Ctrl+C stops it, and every device goes offline. |
| `package.json` | New script `npm run simulate` | |

**Which event is sent when**

| Change | Events |
|--------|--------|
| Heartbeat turns a device **from offline to online** | `device:status`, `stats:update` |
| Heartbeat for a device that is already online | none (only `lastSeen` is saved) |
| Sweeper turns a device offline | `device:status` per device, then one `stats:update` |
| Create / edit / delete a device | `device:created` / `device:updated` / `device:deleted`, `stats:update` |
| Assign | `device:updated` |
| Simulate one / all | `device:status` per device, `stats:update` |
| Delete a user who had devices | `device:updated` per device |

**How the timing works**
- Offline after silence: at most `OFFLINE_AFTER_MS + SWEEP_MS` (30 + 10 = 40 s; demo 6 + 2 = 8 s).
- `stats:update` "debounce": the first change starts a 500 ms timer and later changes join it, so
  50 status changes give one `stats:update`, never more than 500 ms late.
- Switching a device **on** sets it online with `lastSeen` = now. If no simulator is running,
  the sweeper turns it offline again after `OFFLINE_AFTER_MS`, which is correct, because nothing
  is sending heartbeats.

**Security in this phase**
- 🔒 The device key is compared with `crypto.timingSafeEqual`, so response timing can't leak it.
- 🔒 The heartbeat reads no body: a device can only say "I'm alive". The server sets the status
  and the time.
- 🔒 The heartbeat is **one atomic update** that only matches when `simulatedDown` is false, so a
  heartbeat arriving at the same moment as "switch off" can never turn the device back on.
- 🔒 The sweeper re-checks "still online and still stale" per device when it updates, so it never
  marks a device offline that checked in a moment ago.
- 🔒 The socket handshake verifies the JWT (HS256 pinned) and that the account still exists.
- 🔒 Simulate routes: `requireAuth` -> `demoOnly` -> `requireAdmin` -> `down` must be a real boolean.
  With `DEMO_MODE=false` they answer 404, even to admins.
- 🔒 `scripts/devices.json` holds every device key, so it is in `server/.gitignore`.

**Packages**
- `socket.io` (server) - the WebSocket server that pushes events to browsers, with auto-reconnect.

## 2. Client (`client/`)

| File | What it does |
|------|--------------|
| `core/socket.service.ts` | The app's one connection. `connect()` sends `auth: { token }` (a function, so a reconnect sends the current token); `on<T>(event)` returns an Observable and removes its listener when you unsubscribe. |
| `shell/shell.component.ts` | Opens the socket when the shell appears (after login) and closes it when the shell goes away (logout). |
| `features/devices/devices-page.component.ts` | Applies `device:status` and `device:updated` to the row in place, with a 600 ms `#BFDBF7` flash; reloads the page on `device:created` and on `device:deleted` (only when that row is shown). Adds the 96 px "Simulate" column and the "Take all offline" / "Bring all online" buttons. |
| `features/devices/device.service.ts` | `simulate(id, down)` and `simulateAll(down)`. |
| `models/device.model.ts` | `DeviceStatusEvent` `{ id, status, lastSeen, simulatedDown }`. |
| `environments/environment.ts` | `socketUrl: 'http://localhost:3000'`. |

**The toggle:** **on** means the device is allowed to be online. **Off** means it is switched off
and its heartbeats are ignored. The toggle shows `!simulatedDown`, and the row changes only when
the server's `device:status` arrives. If the request fails, the page reloads so the toggle snaps
back to what the server says.

**Angular ideas used:** wrapping a callback API in `new Observable(...)` with a teardown function,
`takeUntilDestroyed()` for every socket listener, `DestroyRef.onDestroy`, a `ReadonlySet` signal
for the flashing rows, `[class.flash]` on `mat-row`, and a CSS `@keyframes` animation.

**Packages**
- `socket.io-client` (client) - the browser side of Socket.IO; connects with the JWT and receives events.

## 3. Decisions and doc changes in Phase 3

- **`stats.service.js` was built in Phase 3**, because `emitStats` needs the counts. Suggested
  TODO edit: Phase 4 task 1 becomes "`GET /api/stats` (uses `getStats()`); emit `stats:update`
  when a user is created or deleted".
- **Heartbeats emit only on a status change**, not every 2 s per device. That would be 25 events
  per second for 50 devices, and every row would flash all the time. As a result, "Last seen"
  in the table updates on a status change or a refresh, not live.
- **New and deleted devices reload the current page** instead of patching the list, because
  they can move rows between pages and filters.
- **`environment.socketUrl`** was added. Suggested edit to architecture.md §4: "environment.ts
  (apiUrl, socketUrl, demoMode)".
- **`npm run simulate`** was added in `server/package.json`. Suggested edit: mention it in the
  README (Phase 5).
- **`devices.json` lists every device in the database**, not only the 50 seeded ones.
- Not done here (later phases): logging out on a socket `connect_error` and the "Reconnecting…"
  banner (Phase 5), and `stats:update` on user create/delete (Phase 4).

## 4. Gotchas

- **Files in the wrong folder (again):** `statusSweeper.js` was first created in
  `major-project\src\services\`. It was moved to `server\src\services\`. Run `New-Item` from
  the folder the step names.
- **Demo mode needs two switches**, and they must match: `DEMO_MODE=true` in `server/.env`
  (restart the server) **and** `demoMode: true` in `client/src/environments/environment.ts`.
  With only the client on, the toggles show but every click gives 404 "Not found".
- **CRLF line endings** still make `prettier --check` complain about older files. The new code
  passes with `--end-of-line auto`. The fix from Phase 1 (`.gitattributes` + `npm run format`)
  still applies.
- **Bundle size:** about 1.9 MB in the dev build (Socket.IO client added); still only a warning.
- **`npm audit` in `client/`** reports issues in Angular 17's build tools, which were there before
  this phase; `npm audit fix --force` would jump to Angular 21, so don't run it.
- **A socket refused with "Unauthorized"** does not retry by itself. Log in again (or refresh the
  page) to reconnect.

## 5. How to run

```powershell
# once, or after wiping the database (in server/): 50 devices + scripts/devices.json
cd server
npm run seed

# terminal 1 - API (in server/)
cd server
npm run dev          # ... Status sweeper: every 2000 ms, offline after 6000 ms

# terminal 2 - simulator (in server/)
cd server
npm run simulate     # 50/50 heartbeats accepted, every HEARTBEAT_MS

# terminal 3 - Angular (in client/)
cd client
ng serve             # http://localhost:4200
```

For the demo, set `DEMO_MODE=true` in `server/.env` and `demoMode: true` in
`client/src/environments/environment.ts`. Set both back to `false` afterwards.

## 6. Test checklist (run again before the demo)

Use the demo timings in `server/.env` (`HEARTBEAT_MS=2000`, `OFFLINE_AFTER_MS=6000`,
`SWEEP_MS=2000`) and turn demo mode on as described in section 5. Postman setup is the same as in
phase-2-explain.md (`baseUrl`, `adminToken`, `userToken`).

### Seed and simulator (terminal)
- [ ] 1. `npm run seed` in `server/` -> "Devices: created 50 ..." and "Wrote N devices to
  scripts/devices.json". Run it again -> "created 0, skipped 50".
- [ ] 2. `git status` in the project root -> `devices.json` is **not** listed.
- [ ] 3. `npm run simulate` in `server/` -> every 2 s, "50/50 heartbeats accepted" (more if you
  added devices in the UI).

### Heartbeat (Postman, Auth tab -> **No Auth**)
Open `server/scripts/devices.json` and copy the first entry's `id` into a Postman variable
`deviceId`, and its `key` into `deviceKey`.
- [ ] 4. `POST {{baseUrl}}/devices/{{deviceId}}/heartbeat`, header `x-device-key` = `{{deviceKey}}`,
  no body -> **204**.
- [ ] 5. The same with the last character of the key changed -> **401** "Invalid device key".
- [ ] 6. The same without the header -> **401**.
- [ ] 7. `POST {{baseUrl}}/devices/000000000000000000000000/heartbeat` -> **404** "Device not found".
- [ ] 8. `POST {{baseUrl}}/devices/abc/heartbeat` -> **400** "Invalid device id".

### Sweeper (simulator stopped)
- [ ] 9. Stop the simulator, send #4 once, then `GET {{baseUrl}}/devices/{{deviceId}}` with
  `{{adminToken}}` -> `online`. Wait 10 s and send the GET again -> `offline`.

### Demo switch (Postman, `{{adminToken}}`, `DEMO_MODE=true`)
- [ ] 10. `PATCH {{baseUrl}}/devices/{{deviceId}}/simulate` with `{"down":true}` -> **200**,
  `status: "offline"`, `simulatedDown: true`.
- [ ] 11. Send #4 again -> **204**, but the GET still shows `offline` (heartbeat ignored).
- [ ] 12. #10 with `{"down":false}` -> **200**, `online`, `simulatedDown: false`.
- [ ] 13. #10 with `{"down":"yes"}` -> **400** "down must be true or false".
- [ ] 14. `PATCH {{baseUrl}}/devices/simulate-all` with `{"down":true}` -> **200** `{ "updated": 50 }`
  (or your device count). Then with `{"down":false}` to undo.
- [ ] 15. #14 with `{{userToken}}` -> **403**.
- [ ] 16. Set `DEMO_MODE=false`, restart the server, send #10 with `{{adminToken}}` -> **404**
  "Not found". Turn it back on.

### Browser (`ng serve` + server + simulator running; F12 -> Console, no red errors)
- [ ] 17. Log in as admin, open Devices: the paginator shows 1-20 of 50, and the dots turn green
  within a few seconds.
- [ ] 18. F12 -> Network -> WS: one `socket.io` connection with status 101.
- [ ] 19. The "Simulate" column and the "Take all offline" / "Bring all online" buttons are shown.
- [ ] 20. Open a second window (another browser or a private window, because `sessionStorage` is
  per tab) and log in as admin, on the same Devices page.
- [ ] 21. Flip a device's toggle off -> in **both** windows its dot turns red within 1 s and the
  row flashes light blue. Flip it on -> green within 1 s.
- [ ] 22. "Take all offline" -> "50 devices switched off", every dot on the page turns red in both
  windows. "Bring all online" -> all green.
- [ ] 23. Stop the simulator (Ctrl+C) -> every dot turns red within 8 s (40 s with normal timings).
  Start it again -> all green within about 2 s.
- [ ] 24. In window 1, edit a device's name -> window 2 shows the new name with a flash, no refresh.
- [ ] 25. In window 1, add a device -> window 2's list reloads and shows it on page 1.
- [ ] 26. Delete a user who has devices assigned -> those rows show "Unassigned" in the other window.
- [ ] 27. Log in as the `user` account -> dots change live, but no Simulate column and no demo
  buttons.
- [ ] 28. Set `demoMode: false` in `environment.ts` -> admins no longer see the column or buttons.
- [ ] 29. Log out -> the WS connection in the Network tab closes.

### Lint
- [ ] 30. `npm run lint` in `server/` and in `client/` -> ESLint clean (Prettier only flags old CRLF
  files; see Gotchas).
