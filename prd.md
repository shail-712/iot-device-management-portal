# IoT Device Management Portal - PRD
> **Status:** Draft | **Last updated:** 2026-12-18

## 1. Overview
The IoT Device Management Portal is a desktop web app where office admins manage portal users and IoT devices, assign devices to users, and watch a live dashboard of device health. Devices report in by sending a heartbeat every 5 s. The server marks a device offline after 30 s without one and pushes every change to open browsers through Socket.IO, so no one has to refresh the page. In demo mode, an admin can also switch any device, or all devices, offline or online from the Devices page and see the change at once. It is built by one developer in 3 days on MongoDB, Express, Angular, Node.js, Socket.IO and ECharts, and real devices are replaced by a simulator script.

## 2. Goals and Non-Goals
**Goals**
1. Admins can run full CRUD on users and devices and assign devices in under 30 s per action.
2. The dashboard shows correct total, online and offline counts, updated within 1 s of a server-side change.
3. A device that goes silent shows as offline on every open screen within 40 s (30 s timeout + 10 s sweep), or about 8 s with the demo timings. A device switched off in the UI shows as offline within 1 s.

**Non-Goals**
1. Real device protocols such as MQTT or CoAP. The simulator sends HTTP heartbeats instead (backlog).
2. Mobile layouts. The minimum supported width is 1280 px.
3. Password reset, email invites and SSO. Admins create accounts and set passwords directly.

## 3. User Stories
1. As an admin, I want to log in with email and password, so that only staff can reach the portal.
2. As an admin, I want to create, edit and delete users with a role, so that team access stays current.
3. As a user, I want read-only access to users, devices and the dashboard, so that I can monitor without risking changes.
4. As an admin, I want to register a device with name, serial number, type and location, so that it can be tracked.
5. As an admin, I want to edit, delete, search and filter devices, so that I can keep the inventory clean.
6. As an admin, I want to assign a device to a user or unassign it, so that everyone knows who owns what.
7. As an admin, I want a dashboard with total devices, online, offline and total users, and to open the matching list from each card, so that I can see fleet health at a glance and drill down.
8. As an admin, I want device status to change on screen as it happens, including when I switch a device on or off myself, so that I can act and demo without refreshing.

## 4. Features
| # | Feature | Priority | Phase | Story # |
|---|---------|----------|-------|---------|
| F1 | Login with JWT (`POST /api/auth/login`) | Must | 1 | 1 |
| F2 | User CRUD (`/api/users`, `UsersPageComponent`) | Must | 1 | 2 |
| F3 | Roles `admin` / `user` (user is read-only) with `adminGuard` + `requireAdmin` | Should | 1 | 3 |
| F4 | Device CRUD with search, filter, 20 per page | Must | 2 | 4, 5 |
| F5 | Assign/unassign (`PATCH /api/devices/:id/assign`) | Must | 2 | 6 |
| F6 | Heartbeat endpoint + `statusSweeper` + `simulator.js` | Must | 3 | 8 |
| F7 | Socket.IO live device status | Must | 3 | 8 |
| F8 | Dashboard: 4 KPI cards (Total Devices, Online, Offline, Total Users), status donut, type bar chart | Must | 4 | 7 |
| F9 | Live dashboard via `stats:update` | Must | 4 | 7, 8 |
| F10 | "Reconnecting…" banner + refetch on reconnect | Should | 5 | 8 |
| F11 | Online-count line chart, last 30 min | Nice | 5 | 7 |
| F12 | Demo switch: per-device toggle + "Take all offline" / "Bring all online" (`DEMO_MODE`) | Should | 3 | 8 |
| F13 | Clickable KPI cards open `/devices`, `/devices?status=online`, `/devices?status=offline` or `/users` | Should | 4 | 7 |

## 5. Requirements
**Functional**
- FR1: The system must answer a wrong email or password with 401 and the same message, "Invalid email or password", in both cases.
- FR2: The system must answer any POST, PUT, PATCH or DELETE on `/api/users` or `/api/devices` from a `user` with 403, and answer GET requests from a `user` normally.
- FR3: The system must reject a duplicate `serialNumber` or `email` with 409.
- FR4: The system must set a device to `online` on a valid heartbeat, and to `offline` within 40 s of its last heartbeat (about 8 s with the demo timings).
- FR5: The system must emit `device:status` and `stats:update` to every connected client within 1 s of a status change.
- FR6: The system must set `assignedTo` to null on all of a user's devices when that user is deleted.
- FR7: The system must return devices 20 per page, filterable by `status`, `type` and a name/serial search `q`.
- FR8: The system must refuse to delete or demote the last `admin` (409) and refuse self-deletion (400).
- FR9: When `DEMO_MODE=true`, the system must let an admin switch one device or all devices offline or online, and show the change on every open screen within 1 s. When `DEMO_MODE` is not `true`, these endpoints must return 404.
- FR10: The system must include `totalUsers` in `GET /api/stats` and `stats:update`, and emit `stats:update` within 1 s of a user being created or deleted.

**Non-functional**
- Performance: `GET /api/devices` p95 under 200 ms with 1,000 devices; first dashboard paint under 2 s; live update under 1 s.
- Security: bcrypt cost 10; JWT HS256 with 8 h expiry; 5 login attempts per 15 min per IP; `helmet` headers; all input validated; demo endpoints admin-only and off by default.
- Browser support: latest Chrome, Edge and Firefox on desktop, at 1280 px wide or more.
- Scale target: 1,000 devices, 50 users, 10 open browser sessions on a single Node instance.

## 6. Edge cases
- Edge case: a user with assigned devices is deleted -> the devices are unassigned and `device:updated` is emitted for each.
- Edge case: an admin tries to delete their own account -> 400, "You cannot delete yourself".
- Edge case: the last admin is deleted or changed to user -> 409, "At least one admin is required".
- Edge case: a duplicate serial number is entered -> 409, and the form shows the error under the Serial field.
- Edge case: the socket disconnects -> the banner shows "Reconnecting…"; on reconnect the app refetches `/api/stats` and the current device page.
- Edge case: the JWT expires while the app is in use -> `authInterceptor` gets a 401, clears the session and redirects to `/login`.
- Edge case: a heartbeat arrives for a deleted device or with a wrong key -> 404 or 401; nothing is stored or emitted.
- Edge case: the server restarts -> statuses load from MongoDB, and the sweeper corrects stale ones within 40 s.
- Edge case: a device is switched off in the UI while the simulator still sends its heartbeats -> the server answers 204 and ignores them; the device stays offline until it is switched on.
- Edge case: `DEMO_MODE` is not `true` and a simulate endpoint is called -> 404, and the switch and the two bulk buttons are hidden in the UI.
- Edge case: a `user` calls a write endpoint directly (for example with curl) -> 403 and nothing changes.
- Edge case: `/devices?status=` holds a value other than `online` or `offline` -> the filter is ignored and all devices are listed.

## 7. Risks
| Risk | Mitigation |
|------|------------|
| Live updates fail: socket JWT handshake, CORS, or Angular not re-rendering events | Build the socket end to end in Phase 3 with the simulator before the dashboard; use one `SocketService`; refetch on reconnect |
| 3-day scope slips | Must items first; anything Nice goes to the Backlog if Phase 4 is not done when Phase 5 starts |
| ECharts setup and bundle size eat time | Use `ngx-echarts` with only `PieChart` and `BarChart` imported |
| No time for automated tests | Seed script + manual "Done when" checks each phase + the edge-case pass in Phase 5 |