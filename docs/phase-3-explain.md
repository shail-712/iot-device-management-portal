# Phase 3 - Real-time and Demo Switch: what we built and why

Phase 3 makes the app live. Devices send heartbeats, the server marks silent devices offline, and
every change is pushed to open browsers over Socket.IO, so nobody has to refresh. In demo mode, an
admin can switch one device, or all of them, offline or online from the Devices page.

## 1. The big picture

```
simulator.js --heartbeat + x-device-key--> Express API --save--> MongoDB
statusSweeper (every SWEEP_MS) --marks silent devices offline--> MongoDB
API + sweeper --emit--> Socket.IO --device:* / stats:update--> every open browser
```

**Server decides, client obeys:** only the server sets online/offline and the counts. Browsers just
show what the server pushes, so every screen agrees.

## 2. What we built, and why

**Server (`server/`)**

| What | Why |
|------|-----|
| `POST /api/devices/:id/heartbeat` + `requireDeviceKey` | A device proves it is alive with its secret key (no login). Sets `online` and `lastSeen`; ignored (204) while switched off in the demo. |
| `services/statusSweeper.js` | Every `SWEEP_MS`, marks devices silent for over `OFFLINE_AFTER_MS` as offline (max 40 s, or 8 s with demo timings). |
| `socket/index.js` | Socket.IO on port 3000. Checks the JWT on connect; `emitDevice` sends `device:*` events, `emitStats` sends one `stats:update` at most 500 ms after a burst of changes. |
| `services/stats.service.js` | Counts (total, online, offline, by type, users) for `stats:update`; Phase 4 reuses it for `GET /api/stats`. |
| `demoOnly` + `PATCH /:id/simulate` + `PATCH /simulate-all` | The demo switch. Admin-only, and 404 unless `DEMO_MODE=true`. |
| Emits in device and user routes | Create, edit, delete, assign, and unassign-on-user-delete all reach open browsers at once. |
| `scripts/seed.js` | Now also creates 50 devices (`SIM-0001`...) and writes `scripts/devices.json` (id, key, serial). |
| `scripts/simulator.js` (`npm run simulate`) | Pretends to be every device in `devices.json`, one heartbeat each every `HEARTBEAT_MS`. |

**Client (`client/`)**

| What | Why |
|------|-----|
| `core/socket.service.ts` | One live connection for the whole app, sending the JWT. Pages listen with `on(event)`. |
| `shell/shell.component.ts` | Opens the connection after login, closes it on logout. |
| `devices-page.component.ts` | Applies live events to the table with a 600 ms row flash; adds the Simulate toggle column and the "Take all offline" / "Bring all online" buttons (admins + demo mode only). |
| `device.service.ts`, `device.model.ts`, `environment.ts` | `simulate` / `simulateAll` calls, the `DeviceStatusEvent` type, and `socketUrl`. |

**Packages:** `socket.io` (server: pushes events to browsers) and `socket.io-client` (browser side).

## 3. Security and key decisions

- 🔒 Device keys are compared in constant time, are never returned by the API, and
  `scripts/devices.json` (which holds them all) is git-ignored.
- 🔒 The heartbeat takes no body, so a device can't set its own status or time.
- 🔒 Heartbeat and sweeper updates are atomic, so a heartbeat can't undo "switch off" and the
  sweeper can't mark a device offline that just checked in.
- 🔒 Sockets need a valid JWT; demo routes need admin and `DEMO_MODE=true`.
- Heartbeats emit only when a device goes from offline to online, so rows don't flash every
  2 s. As a result, "Last seen" updates on a status change or a refresh, not live.
- Gotcha: demo mode needs **both** `DEMO_MODE=true` in `server/.env` (restart) and
  `demoMode: true` in `client/src/environments/environment.ts`.
- Suggested doc edits: Phase 4 task 1 now only needs `GET /api/stats` (stats.service.js exists);
  add `socketUrl` to environment.ts in architecture.md §4.

## 4. How to run

```powershell
# each line starts in the project root
cd server; npm run seed        # once: 50 devices + scripts/devices.json
cd server; npm run dev         # terminal 1 - API
cd server; npm run simulate    # terminal 2 - heartbeats
cd client; ng serve            # terminal 3 - http://localhost:4200
```

For the demo, set `DEMO_MODE=true` in `server/.env` and `demoMode: true` in
`client/src/environments/environment.ts`. Set both back to `false` afterwards.

## 5. Test checklist (run again before the demo)

Use the demo timings in `server/.env` (`HEARTBEAT_MS=2000`, `OFFLINE_AFTER_MS=6000`,
`SWEEP_MS=2000`) and turn demo mode on as described in section 4. Postman setup is the same as in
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
