# Phase 2 - Devices: what we built and why

Phase 2 adds devices: a Device model with a secret key, a Devices API (list with search, filters and
20 per page, plus create, edit, delete and assign), and the Devices page. The `admin` role can add,
edit, delete and assign devices; the `user` role sees the same table, read-only. Deleting a user
now unassigns their devices.

## 1. Server (`server/`)

| File | What it does | Why |
|------|--------------|-----|
| `src/models/Device.js` | Schema: name 2-50, `serialNumber` 4-30 `[A-Z0-9-]` stored uppercase and unique, `type` enum, `location` 0-100, `status` (default `offline`), `lastSeen` (default null), `simulatedDown` (default false), `deviceKey`, `assignedTo` (ref User, default null). Indexes on `status`, `type`, `assignedTo`. Exports `DEVICE_TYPES` and `DEVICE_STATUSES`. | One place for the device rules. The routes import the same type and status lists, so they can't drift apart. |
| `src/routes/devices.routes.js` | `GET /api/devices?page=&status=&type=&q=` returns `{ items, total, page, pageSize }`; `GET /:id`; POST/PUT/DELETE admin-only; `PATCH /:id/assign` with `{ userId }` or `{ userId: null }` | Same pattern as the users routes: `requireAuth` on everything, `requireAdmin` on writes, express-validator rules, then `validate`. |
| `src/routes/users.routes.js` | DELETE now runs `Device.updateMany({ assignedTo: id }, { assignedTo: null })` | FR6: devices never point at a user that no longer exists. Phase 3 emits `device:updated` for each. |
| `src/app.js` | Mounts `/api/devices` before `notFound` and `errorHandler` | The error middleware must stay last. |

**How the list works**
- `status` and `type` are used only when they are allowed values. Anything else is **ignored, not
  rejected**, per the PRD edge case, so `?status=banana` lists every device.
- `q` searches name or serial number, ignoring case, cut to 50 characters.
- The newest devices come first; `_id` breaks ties, so a device never shows on two pages.
- The page and the total count run in parallel with `Promise.all`.
- `assignedTo` is populated to `{ _id, name }` or `null`.

**Security in this phase**
- `deviceKey`: `crypto.randomBytes(16)` gives 32 hex characters per device. It uses `select: false`
  **and** a `toJSON` transform that deletes it, so even the POST response (which holds the new key
  in memory) never sends it.
- POST and PUT keep only name, serial, type and location (`matchedData`), so `status`, `deviceKey`,
  `simulatedDown` and `assignedTo` can't be set through those routes.
- The search text is regex-escaped, so input like `(a+)+$` can't make MongoDB run a slow regex.
- Every write needs `requireAdmin`; hiding buttons in Angular is only cosmetic.
- Ids are checked with `isMongoId` (400 "Invalid device id"). Assign checks that the user exists
  (404 "User not found") and requires `userId`, so an empty body can't unassign by accident.
- A duplicate serial is caught by the unique index (Mongo error 11000), and `error.js` turns it
  into **409**.

**Packages:** none new. `crypto` comes with Node.

## 2. Client (`client/`)

| File | What it does |
|------|--------------|
| `models/device.model.ts` | `Device` (`assignedTo: { _id; name } \| null`), `DeviceInput`, `DevicePage`, `DeviceQuery`, the type and status lists, and `DEVICE_LIMITS`, the same numbers as the server. |
| `features/devices/device.service.ts` | One method per `/api/devices` endpoint; only filters that are set go into the URL. |
| `features/devices/devices-page.component.ts` | Filter bar (search, status, type), Material table (status dot + label, name, serial, type, location, assignee, last seen), paginator of 20. Add button and actions column exist only for admins. |
| `features/devices/device-form-dialog.component.ts` | 480 px Add/Edit dialog with validators matching the server. A 409 shows "That serial number is already in use" **under the Serial field**. |
| `features/devices/assign-dialog.component.ts` | Dropdown with "Unassigned" plus every user, starting on the current assignee. |
| `app.routes.ts`, `shell/shell.component.ts` | `/devices` route inside the shell, and the Devices link in the sidebar. |

**Angular ideas used:** a `FormGroup` for the filters with `valueChanges` + `debounceTime(300)`
(typing a word sends one request, not one per letter), `takeUntilDestroyed()` (stops listening when
the page closes), `MatPaginator` (counts pages from 0, while the API counts from 1), the `@for`
template loop, and `setErrors({ server })` to show a server error under one field.

## 3. Decisions and doc changes in Phase 2

- `GET /api/devices` returns `{ items, total, page, pageSize }`. Suggested edit to architecture.md §6.
- `device.service.ts` isn't named in the TODO, although architecture.md §4 lists it. Suggested edit:
  add it to Phase 2 task 4.
- Assign uses `returnDocument: 'after'`, because Mongoose 9 deprecates `new: true`.
- A filter change always goes back to page 1. Deleting the last device on the last page steps back
  one page.
- Still open from Phase 1: the architecture.md §8 wording about `adminGuard`.

## 4. Gotchas

- **CRLF line endings:** `npm run lint` and `prettier --check` still flag files that git checked
  out with CRLF (`app.js`, `users.routes.js`, `app.routes.ts`, `shell.component.ts`). Fix with a
  `.gitattributes` (`* text=auto eol=lf`) and `npm run format`.
- **Bundle-size warning:** now about 811 kB (budget 500 kB). Still only a warning; lazy-load pages
  in Phase 5.
- **Paging** can only be checked with more than 20 devices; Phase 3's seed creates 50.
- **`validateSync()`** is deprecated in Mongoose 9. Use `await doc.validate()`.

## 5. How to run

```powershell
# terminal 1 - API
cd server
npm run dev

# terminal 2 - Angular
cd client
ng serve             # http://localhost:4200
```

## 6. Test checklist (run again before the demo)

### Postman setup
1. Create an environment with `baseUrl` = `http://localhost:3000/api`.
2. **Admin login:** `POST {{baseUrl}}/auth/login`, Body -> raw -> JSON. Copy `email` and
   `password` from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `server/.env`. In
   **Scripts -> Post-response** (called **Tests** in older Postman):
   `pm.environment.set('adminToken', pm.response.json().token);`
3. **Read-only login:** the same with `SEED_USER_EMAIL` and `SEED_USER_PASSWORD`, saving `userToken`.
4. On every request below, set the Auth tab to **Bearer Token** with `{{adminToken}}`, unless the
   step says otherwise.

### Devices (admin token)
- [ ] 1. `POST {{baseUrl}}/devices` with
  `{"name":"Lab sensor 1","serialNumber":"lab-0001","type":"sensor","location":"Room 101"}` ->
  **201**, serial `LAB-0001`, `status: "offline"`, `assignedTo: null`, **no `deviceKey`**.
  Post-response: `pm.environment.set('deviceId', pm.response.json()._id);`
- [ ] 2. Send #1 again -> **409** "That serialNumber is already in use".
- [ ] 3. `POST {{baseUrl}}/devices` with `{"name":"X","serialNumber":"a b","type":"toaster"}` ->
  **400**, errors for name, serialNumber and type.
- [ ] 4. `POST {{baseUrl}}/devices` with
  `{"name":"Cam 1","serialNumber":"CAM-0001","type":"camera","status":"online","deviceKey":"hack"}`
  -> **201** with `status: "offline"` (extra fields stripped).
- [ ] 5. `GET {{baseUrl}}/devices` -> `{ items, total, page: 1, pageSize: 20 }`.
- [ ] 6. `GET {{baseUrl}}/devices?q=lab` -> only Lab sensor 1.
- [ ] 7. `GET {{baseUrl}}/devices?type=camera` -> only Cam 1.
- [ ] 8. `GET {{baseUrl}}/devices?status=banana` -> every device (bad filter ignored).
- [ ] 9. `PUT {{baseUrl}}/devices/{{deviceId}}` with
  `{"name":"Lab sensor 1b","serialNumber":"LAB-0001","type":"sensor","location":"Room 102"}` ->
  **200** with the new name.
- [ ] 10. `GET {{baseUrl}}/devices/abc` -> **400** "Invalid device id".

### Assign (admin token)
- [ ] 11. `GET {{baseUrl}}/users` -> copy the read-only user's `_id`.
- [ ] 12. `PATCH {{baseUrl}}/devices/{{deviceId}}/assign` with `{"userId":"<that _id>"}` -> **200**,
  `assignedTo: { _id, name }`.
- [ ] 13. The same PATCH with `{}` -> **400**.
- [ ] 14. The same PATCH with `{"userId":null}` -> **200**, `assignedTo: null`.

### Unassign on user delete (admin token)
- [ ] 15. Create a temporary user with `POST {{baseUrl}}/users`.
- [ ] 16. Assign the device to that user, as in #12.
- [ ] 17. `DELETE {{baseUrl}}/users/<the temporary user's _id>` -> **204**.
- [ ] 18. `GET {{baseUrl}}/devices/{{deviceId}}` -> `assignedTo: null`.

### Read-only role (Auth tab -> `{{userToken}}`)
- [ ] 19. `GET {{baseUrl}}/devices` -> **200**.
- [ ] 20. `POST {{baseUrl}}/devices` with the #1 body -> **403**.
- [ ] 21. `PATCH {{baseUrl}}/devices/{{deviceId}}/assign` -> **403**.
- [ ] 22. `DELETE {{baseUrl}}/devices/{{deviceId}}` -> **403**.

### Delete (admin token)
- [ ] 23. `DELETE {{baseUrl}}/devices/{{deviceId}}` -> **204**.
- [ ] 24. Send #23 again -> **404** "Device not found".

### Browser (`ng serve` running; keep F12 -> Console open, with no red errors)
- [ ] Log in as admin; **Devices** shows in the sidebar.
- [ ] Add device with a serial that already exists -> red message under the Serial field.
- [ ] Add a valid device -> "Device added"; it starts offline (red dot + "offline" label).
- [ ] Edit a device -> "Device updated".
- [ ] Assign a device with the person icon -> "Assignment saved", and the "Assigned to" column
  updates.
- [ ] Search, Status and Type filter the table after a short pause.
- [ ] Delete a device -> confirm box, "Device deleted".
- [ ] Log in as the `user` account -> the same table, no Add device button, no actions column.
- [ ] After Phase 3's seed (50 devices): the paginator shows 1-20 of 50, and page 2 works.
