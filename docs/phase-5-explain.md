# Phase 5 - Hardening and Demo: what we built and why

Phase 5 makes the app hold up in front of an audience. It recovers from a lost connection and an
expired login, shows loading, empty and error states, adds small motion touches that can be
switched off, and gets a README with a 5-minute demo script. It also checks every PRD edge case
and cleans up the code.

## 1. What we built, and why

| What | Where | Why |
|------|-------|-----|
| "Reconnecting…" banner | `core/socket.service.ts` (`connectionLost` signal), `shell/shell.component.ts` | Shows when the live connection drops (server restart, network). Socket.IO reconnects by itself. |
| Refetch on reconnect | `socket.service.ts` (`reconnected`), Devices page, Dashboard | Events sent while disconnected are lost, so the current device page and `/api/stats` are loaded again (PRD §6). |
| Logout on 401 | `core/auth.interceptor.ts` | An expired token or a deleted account ends the session and opens `/login`. The login call is skipped: its 401 means "wrong password". |
| Logout on socket "Unauthorized" | `socket.service.ts` | Same rule for the live connection, which does not retry after the server refuses a token. |
| Loading states | Users, Devices, Dashboard | A thin Material progress bar in a reserved 4 px slot, so the table doesn't jump. |
| Empty states | Devices, Dashboard | Icon, one line, one action: "Clear filters", "Add device" (admins) or "Open Devices". Users has none: the list always holds your own account. |
| Error states | Users, Devices, Dashboard | A 3000 ms snackbar with a **Retry** button. |
| Motion | Devices page, `kpi-card`, `styles.scss` | Status dot fades in 300 ms, KPI number pops (200 ms, scale 1.1), KPI card lifts 2 px on hover (150 ms), each page fades in (150 ms). |
| Reduced motion | `styles.scss`, `app.config.ts`, both charts | One CSS rule stops every animation and transition; Material and the charts check the same setting in code. |
| README | `README.md` | Setup, `.env` with normal and demo timings, run commands, a 5-minute demo script, troubleshooting. |
| Line endings | `.gitattributes` | `* text=auto eol=lf`: files are LF on every OS, so `npm run lint` is clean (the CRLF gotcha from Phases 1-4). |
| Clean-up | `app.component.*`, comments | Removed the unused `title`, the empty `app.component.html`/`.scss`, the welcome-page tests, and stale "Phase N" comments. |

## 2. Fixes found while hardening

- **Toggle and fades need stable rows:** the Devices table now uses `trackBy` (by `_id`), so a
  live update changes the existing row instead of replacing it. Without it, the dot could not
  fade and a failed toggle could not be flipped back.
- **Out-of-order answers:** every device list request now goes through one `switchMap`, so a
  slow answer for old filters can never overwrite the answer for new ones.
- **Failed toggle:** if the switch request fails, the toggle flips back by itself (nothing
  changed on the server).

## 3. Edge cases (PRD §6)

Run automatically against a throwaway database (`iot-portal-e2e`, deleted afterwards): **33 of 33
checks passed**, including live updates in about 0.4-0.6 s and the sweeper in 6.9 s with demo
timings. Two checks could not run because the local MongoDB stopped answering reliably: the
**server restart** case and **`DEMO_MODE=false` -> 404**. The second one already passed in
Phase 3. Both are in the checklist below.

**Suggested PRD edit:** PRD §6 quotes "You cannot delete yourself" and "At least one admin is
required". The app says "You cannot delete your own account" and "You cannot delete / demote the
last admin". The status codes (400, 409) match; the app's messages are more specific, so update
the PRD text rather than the code.

**Not done:** F11 (online-count line chart), marked "only if time is left". It needs a history
endpoint that architecture.md doesn't have yet. It stays in the Backlog.

## 4. Other doc notes

- architecture.md §4: `environment.ts` also has `apiUrl` and `socketUrl`.
- architecture.md §8: "`adminGuard` protects admin-only routes; the buttons and the demo switch
  are hidden with `auth.isAdmin()`" (`adminGuard` is still unused, kept for future admin pages).
- PRD §6 lists 12 edge cases, the TODO says 10. All 12 are covered.

## 5. Test checklist (run again before the demo)

Run with demo timings and demo mode on (see README). Postman setup as in phase-2-explain.md.

### Connection and session
- [ ] 1. With the app open on Devices, stop `npm run dev` -> a yellow "Reconnecting… Live updates
  are paused." banner appears within a few seconds.
- [ ] 2. Start `npm run dev` again -> the banner disappears and the table reloads (statuses are
  current).
- [ ] 3. **Edge: server restart.** Stop the simulator, restart the server -> devices first show
  their saved status, then turn offline within 8 s (40 s with normal timings).
- [ ] 4. Same on the Dashboard: stop and start the server -> the numbers are correct afterwards.
- [ ] 5. **Edge: expired login.** F12 -> Application -> Session Storage -> change one character of
  `iot.token`, then click Users -> you land on `/login`.
- [ ] 6. In window A (admin) delete the account that window B is logged in with -> B's next click
  (or its live connection) sends it to `/login`.
- [ ] 7. A wrong password on the login page still shows "Invalid email or password" (it must not
  log out or redirect).

### States
- [ ] 8. Devices: search for `zzzz` -> "No devices match these filters." + **Clear filters** brings
  everything back.
- [ ] 9. Dashboard with an empty database (or before seeding) -> "No devices yet" + **Open Devices**.
- [ ] 10. Stop the server and press F5 on Devices -> a snackbar with **Retry**; start the server and
  click Retry -> the list loads.
- [ ] 11. A thin progress bar shows while a list loads (throttle in F12 -> Network -> Slow 3G to see it).

### Motion
- [ ] 12. Toggle a device -> its dot fades between red and green, and the row flashes light blue.
- [ ] 13. Dashboard: when a number changes it briefly pops; hovering a card lifts it slightly.
- [ ] 14. Switching pages fades the page in.
- [ ] 15. Windows Settings -> Accessibility -> Visual effects -> Animation effects **off**, reload ->
  no fades, pops, pulse or chart animation.

### Edge cases (Postman; all 12 from PRD §6)
- [ ] 16. Delete a user who has devices -> 204; their devices show "Unassigned" in another window.
- [ ] 17. `DELETE {{baseUrl}}/users/<your own _id>` -> **400**.
- [ ] 18. `PUT {{baseUrl}}/users/<the only admin's _id>` with role `user` -> **409**.
- [ ] 19. Duplicate serial in the Add device form -> error under the Serial field (409).
- [ ] 20. Socket disconnect -> covered by 1-2.  21. Expired JWT -> covered by 5.
- [ ] 22. Heartbeat with a wrong key -> **401**; for a deleted device -> **404**.
- [ ] 23. Server restart -> covered by 3.
- [ ] 24. Switch a device off while the simulator runs -> it stays offline (heartbeats answered 204).
- [ ] 25. **Edge: `DEMO_MODE=false`** in `server/.env`, restart -> `PATCH {{baseUrl}}/devices/simulate-all`
  with `{"down":true}` -> **404**; with `demoMode: false` in the client the Simulate column and
  buttons are gone.
- [ ] 26. `POST {{baseUrl}}/devices` with `{{userToken}}` -> **403**, nothing created.
- [ ] 27. `localhost:4200/devices?status=banana` -> every device listed.

### Phase Done-when
- [ ] 28. Two windows, both on **Dashboard**, a third on Devices (or switch A between them):
  "Take all offline" -> both dashboards show Offline = 50 within 1 s, no refresh.

### Build and lint
- [ ] 29. `npm run lint` in `server/` and `client/` -> both fully clean, Prettier included.
- [ ] 30. `ng build` in `client/` -> complete (one size warning, about 680 kB).
- [ ] 31. Follow the README from a fresh clone into a new folder -> the app runs.
