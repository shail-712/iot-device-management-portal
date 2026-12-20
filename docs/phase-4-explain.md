# Phase 4 - Dashboard: what we built and why

Phase 4 adds the Dashboard, the new home page after login: 4 KPI cards (Total Devices, Online,
Offline, Total Users), a status donut and a devices-by-type bar chart. It loads once from
`GET /api/stats`, then updates live from `stats:update`, so it changes within 1 s of any device
or user change without a refresh. Every role sees all of it.

## 1. The big picture

```
Dashboard opens --GET /api/stats--> first numbers
any change (heartbeat, sweep, demo switch, device or user CRUD) --stats:update--> new numbers
                                                     KPI cards + donut + bar chart redraw
```

**Server decides, client obeys:** the browser never counts devices. It shows the numbers the server
sends, so every open dashboard shows the same counts.

## 2. What we built, and why

**Server (`server/`)**

| What | Why |
|------|-----|
| `routes/stats.routes.js` -> `GET /api/stats` | First paint of the dashboard. JWT required, any role. Uses `getStats()` from `services/stats.service.js` (built in Phase 3). |
| `app.js` | Mounts `/api/stats` before the error middleware. |
| `users.routes.js` | `emitStats()` after creating or deleting a user (FR10: Total Users is live too). |

**Client (`client/src/app/`)**

| What | Why |
|------|-----|
| `features/dashboard/stats.service.ts` | Holds the latest `Stats` in a signal. `load()` fetches `/api/stats`; `liveUpdates()` applies every `stats:update`. If a live update arrives before the HTTP answer, the older HTTP answer is ignored. |
| `features/dashboard/dashboard.component.ts` | Page layout: title + pulsing "Live" pill, 4 KPI cards, 2 charts. Starts listening before it loads, so no update is missed. |
| `features/dashboard/kpi-card.component.ts` | One 120 px card (icon, label, 32 px number). The whole card is a link: `/devices`, `/devices?status=online`, `/devices?status=offline`, `/users`. Shows `-` while loading. |
| `features/dashboard/status-chart.component.ts` | Online/offline donut, green `#059669` / red `#DC2626`, with a legend and tooltip so colour is never alone. |
| `features/dashboard/type-chart.component.ts` | Bar chart of the 4 device types (always all 4 bars, whole numbers only). |
| `devices-page.component.ts` | Reads `?status=online|offline` from the URL and pre-sets the Status filter (F13). Any other value is ignored. |
| `app.routes.ts`, `shell.component.ts`, `login.component.ts` | `/dashboard` route and sidebar link; `/` and login now open the Dashboard. |
| `app.config.ts` | Sets up ngx-echarts with only the donut and bar parts of ECharts. |

**Packages:** none new. `echarts` and `ngx-echarts` were installed in Phase 0.

## 3. Key decisions

- **Charts animate instead of redraw:** each chart sets its base `[options]` once and sends new
  numbers through `[merge]`, so ECharts moves the slices and bars over 300 ms.
- **Signal inputs** (`input()`, `input.required()`) on the cards and charts; `computed()` turns
  the numbers into chart data.
- **Lazy loading (pulled forward from Phase 5):** the production build failed once the dashboard was
  added (1.85 MB, over the 1 MB error budget). Now each page and ECharts are downloaded only
  when first needed. The first load is 660 kB, smaller than after Phase 2, and the size message
  is back to a warning.
- **Repaired characters:** five comments from Phase 3 had a broken `§` sign (a file-encoding slip).
  They are fixed in this phase; the code itself was not affected.
- **Suggested doc edits:** TODO Phase 4 task 1 could say "`GET /api/stats` (stats.service.js
  exists since Phase 3)"; Phase 5's "lazy-load pages" note is already done.

## 4. How to run

```powershell
# each line starts in the project root
cd server; npm run seed        # once: 50 devices + scripts/devices.json
cd server; npm run dev         # terminal 1 - API
cd server; npm run simulate    # terminal 2 - heartbeats
cd client; ng serve            # terminal 3 - http://localhost:4200
```

For the demo switch, set `DEMO_MODE=true` in `server/.env` and `demoMode: true` in
`client/src/environments/environment.ts`, then restart both.

## 5. Test checklist (run again before the demo)

Postman setup as in phase-2-explain.md (`baseUrl`, `adminToken`, `userToken`).

### API (Postman)
- [ ] 1. `GET {{baseUrl}}/stats` with Auth **No Auth** -> **401**.
- [ ] 2. `GET {{baseUrl}}/stats` with `{{adminToken}}` -> **200**
  `{ total, online, offline, byType: { sensor, gateway, camera, thermostat }, totalUsers }`, and
  `online + offline = total`.
- [ ] 3. The same with `{{userToken}}` -> **200**, same numbers.
- [ ] 4. With the simulator running, `online` is about 50; stop it, wait 8 s, send again ->
  `offline` is about 50.

### Dashboard (browser, server + simulator + `ng serve` running; F12 -> Console, no red errors)
- [ ] 5. Log in as admin -> you land on **Dashboard**; the sidebar shows Dashboard, Devices, Users.
- [ ] 6. 4 cards: Total Devices 50, Online about 50, Offline about 0, Total Users (your count).
- [ ] 7. The "Live" pill pulses; the donut is green; the bar chart shows 4 bars of about 12-13.
- [ ] 8. Hover a slice or a bar -> tooltip with the name and count.
- [ ] 9. Click **Online** -> Devices opens with Status = online and only online devices.
  Click **Offline** -> Status = offline. **Total Devices** -> Status = All. **Total Users** -> Users.
- [ ] 10. Type `localhost:4200/devices?status=banana` -> Status = All, every device listed.
- [ ] 11. While on `/devices?status=offline`, click **Devices** in the sidebar -> the filter resets to All.

### Live updates (two windows: window A on Devices, window B on Dashboard)
- [ ] 12. **Done when:** in A, "Take all offline" -> in B, Offline goes to 50 and the donut turns
  all red within 1 s, no refresh. "Bring all online" -> back to green.
- [ ] 13. Flip one device's toggle in A -> B's Online/Offline change by 1.
- [ ] 14. Stop the simulator -> B's Offline climbs to 50 within about 8 s. Start it again -> back.
- [ ] 15. In A, add a device of type `camera` -> B: Total Devices +1, the camera bar grows.
  Delete it -> back.
- [ ] 16. In A, open Users and add a user -> B: Total Users +1 within 1 s. Delete it -> -1.
- [ ] 17. Log in as the `user` account in B -> the same dashboard with all 4 cards, updating live.

### Build and lint
- [ ] 18. `ng build` in `client/` -> "Application bundle generation complete" (only a size warning).
- [ ] 19. `npm run lint` in `server/` and `client/` -> ESLint clean (Prettier only flags old CRLF files).
