# Phase 1 - Auth and Users: what we built and why

Phase 1 adds logging in (JWT), a Users API where only admins can write, and the first real screens:
login, the app shell and the Users page. The `admin` role can add, edit and delete users; the `user`
role sees the same list, read-only.

## 1. Server (`server/`)

| File | What it does | Why |
|------|--------------|-----|
| `src/models/User.js` | Mongoose schema: name 2-50, email unique + lowercase + max 100, `passwordHash` with `select: false`, role `admin \| user` (default `user`), timestamps | One place for the user rules. `toJSON` removes `passwordHash` and `__v`, so even a query that loaded the hash can never send it. |
| `src/middleware/validate.js` | Runs after express-validator rules: 400 `{ message, errors }`, or keeps only the declared body fields | Unknown fields are stripped, so nobody can sneak `role: "admin"` into a route that doesn't expect it. |
| `src/middleware/auth.js` | `requireAuth` checks the `Bearer` token and loads the user; `requireAdmin` returns 403 for the `user` role | The user is loaded fresh on every request, so a deleted account or changed role takes effect at once. |
| `src/middleware/error.js` | `notFound` (404) and `errorHandler`: duplicate key -> 409, schema error -> 400, bad id -> 400, bad JSON -> 400, too big -> 413, other -> 500 | Every error has the same `{ message, errors? }` shape, and stack traces never reach the browser. |
| `src/routes/auth.routes.js` | `POST /api/auth/login` returns `{ token, user }`; `GET /api/auth/me` returns the current user | Login is rate limited to 5 failed tries per 15 min per IP. |
| `src/routes/users.routes.js` | `GET /api/users` for any logged-in account; POST/PUT/DELETE admin-only | Blocks deleting yourself (400) and deleting or demoting the last admin (409). PUT with a blank password keeps the old one. |
| `src/app.js` | Mounts `/api/auth`, `/api/users`, then `notFound` and `errorHandler` last | Error middleware must come after the routes. |
| `scripts/seed.js` | Now uses the `User` model instead of the raw collection | The seed gets the same validation as the API. `User.init()` waits for the unique email index first. |

**Security in this phase**
- Passwords: bcrypt cost 10; 8-72 checked in **bytes** (bcrypt ignores anything past 72 bytes).
- JWT: HS256 pinned on verify (blocks `alg: none` tricks), 8 h expiry, user id in `sub`.
- Same message for "unknown email" and "wrong password", so emails can't be probed.
- `requireAdmin` on every write: hiding buttons in Angular is only cosmetic.
- Validation on every route; unknown fields stripped; ObjectIds checked.

**Server packages**
- `jsonwebtoken` - creates and checks the signed login tokens.
- `express-rate-limit` - returns 429 after too many failed logins.
- `express-validator` - declares input rules per route.

## 2. Client (`client/`)

| File | What it does |
|------|--------------|
| `environments/environment.ts` | API URL, and `demoMode` for Phase 3. |
| `models/user.model.ts` | `User`, `UserInput`, `Role` types and `USER_LIMITS`, the same numbers as the server. |
| `core/auth.service.ts` | Login, logout, token in `sessionStorage`, current user in a signal, `isAdmin()`, and `restoreSession()` (calls `/me` after a page refresh). |
| `core/auth.interceptor.ts` | Adds `Authorization: Bearer <token>` to calls to our API only, so the token never goes to another site. |
| `core/auth.guard.ts` | No valid session -> redirect to `/login`. |
| `core/admin.guard.ts` | For admin-only routes; none exist yet, because the `user` role sees every page. |
| `features/login/login.component.ts` | Centered 400 px card; shows the server's message (401, 429) in red. |
| `shell/shell.component.ts` | 240 px dark sidebar, 56 px top bar with name, role and Log out. |
| `features/users/user.service.ts` | One method per `/api/users` endpoint. |
| `features/users/users-page.component.ts` | Material table (name, email, role, created). Add button and actions column exist only for admins. Snackbar messages last 3000 ms. |
| `features/users/user-form-dialog.component.ts` | 480 px Add/Edit dialog: reactive-form validators matching the server, a message under each field, and the server's 409 shown inline. |
| `app.routes.ts`, `app.config.ts` | `/login`, plus the shell protected by `authGuard`; HttpClient with the interceptor. |
| `styles.scss`, `index.html` | Brand theme (`#1F7A8C`), Inter font, 48 px rows, `#BFDBF7` row hover. |

**Angular ideas used:** standalone components, `inject()`, signals and `computed`, reactive forms,
functional guards and interceptors, Material table, dialog and snackbar.

## 3. Decisions and doc changes made in Phase 1

- TODO reordered: `requireAuth` and `validate.js` moved into task 3, because `/me` and login need them.
- Only **failed** logins count toward the rate limit (`skipSuccessfulRequests`).
- Editing a user with a blank password keeps the current password.
- Buttons are hidden with `auth.isAdmin()`; `adminGuard` is a route guard. Suggested edit to
  architecture.md §8: "`adminGuard` protects admin-only routes; Add, Edit, Delete, Assign and the demo
  switch are hidden with `auth.isAdmin()`."
- After login the app opens Users; Phase 4 changes this to the Dashboard.

## 4. Gotchas we hit

- **Docs live in `docs/`**, not in the repo root.
- **Placeholders pasted literally:** `<SEED_USER_EMAIL>` was sent as text -> 400, then empty token -> 401.
  Read the values from `.env` instead (see section 6).
- **Files created in the wrong folder:** the client `New-Item` command was run in `server/` too.
  Always check which folder a command runs in.
- **CRLF line endings:** `core.autocrlf=true` makes Prettier flag Phase 0 files in `npm run lint`.
  Fix later with a `.gitattributes` (`* text=auto eol=lf`) and `npm run format`.
- **Bundle-size warning** (about 758 kB, budget 500 kB): only a warning; lazy-load pages in Phase 5.
- **`app.component.spec.ts`** still tests the old welcome title and would fail under `ng test`.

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

Keep F12 -> Console open: no red errors should appear.

**API check** (in `client/`, server running):
```powershell
$e = @{}; Get-Content ..\server\.env | ForEach-Object { if ($_ -match '^\s*([^#=]+)=(.*)$') { $e[$matches[1].Trim()] = $matches[2].Trim().Trim('"') } }
$body = @{ email = $e.SEED_USER_EMAIL; password = $e.SEED_USER_PASSWORD } | ConvertTo-Json
$t = (Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/auth/login -ContentType 'application/json' -Body $body).token
curl.exe -s -o NUL -w "%{http_code}`n" -H "Authorization: Bearer $t" http://localhost:3000/api/users
curl.exe -s -o NUL -w "%{http_code}`n" -X POST -H "Authorization: Bearer $t" -H "Content-Type: application/json" -d "{}" http://localhost:3000/api/users
```
- [ ] Prints `200`, then `403`.

**1. Login page**
- [ ] Opening `/` while logged out sends you to `/login`.
- [ ] A wrong password shows "Invalid email or password" in red.
- [ ] Logging in as admin lands on Users.

**2. Admin: add, edit, delete**
- [ ] Add user opens a 480 px dialog.
- [ ] Save with empty fields: each shows "Required".
- [ ] Name `A` -> "At least 2 characters"; email `abc` -> "Enter a valid email"; password `short` -> "At least 8 characters".
- [ ] A valid user: the dialog closes, "User added", and the row appears at the top.
- [ ] The same email again: "That email is already in use" inside the dialog (409).
- [ ] Edit: fields are pre-filled, with the hint "Leave blank to keep the current password"; Save -> "User updated".
- [ ] Delete: a confirm box, then "User deleted", and the row is gone.
- [ ] Deleting your own row -> "You cannot delete your own account".

**3. `user` role (read-only)**
- [ ] Log out, then log in as the `user` account.
- [ ] The same list, but no Add user button and no edit/delete column.
- [ ] The top bar shows `Demo User (user)`.

**4. Session and guards**
- [ ] F5 while logged in keeps you logged in.
- [ ] Closing the tab and reopening the app shows login (`sessionStorage` was cleared).
- [ ] `localhost:4200/anything` while logged in redirects to Users.
- [ ] Log out, then the browser Back button: you stay out of the app.

**5. Look and feel**
- [ ] Dark 240 px sidebar and 56 px top bar; the active link is teal.
- [ ] Inter font, light-blue row hover, dates like `18 Dec 2026, 15:22`.
- [ ] Teal primary buttons; snackbars disappear after about 3 s.
