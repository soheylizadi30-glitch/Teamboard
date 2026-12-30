# Teamboard – project context for Claude

## Who I am and how to work with me
- I'm Soheyl Izadi, a developer moving from WordPress/web design to full-stack software engineering. Teamboard is the first of 5 portfolio projects I'm building to land an alternance (work-study) in France.
- **Reply to me in Persian (Farsi).** Code, commit messages, comments and docs stay in English.
- **One step at a time.** Give me one command or one change, explain briefly what it does and why, then wait for me to confirm before the next step.
- Before editing files, briefly say what you're about to change. I want to understand every part of the code so I can defend it in interviews.
- OS: Windows 10, terminal is PowerShell. Node v26.

## What Teamboard is
A project management SaaS for teams, inspired by Linear and Trello. Each user has workspaces, invites teammates, and moves tasks on a Kanban board.

### MVP features
- Sign up, log in, user profile
- Create a workspace and invite members by email
- Projects, tasks and subtasks
- Kanban board with drag & drop
- Task assignee, due date and labels
- Roles: OWNER, ADMIN, MEMBER

### Advanced version (after MVP)
- Live board updates for all members (Socket.io)
- Comments and @mentions
- Notifications
- Team dashboard and progress reports
- Activity log

### Main technical challenge
Multi-level access control: a user only sees data from their own workspaces, and each role can only do what it's allowed to. Implemented in the backend with NestJS Guards and proven with tests.

## Stack
- Language: TypeScript
- Frontend: Next.js (App Router, `src/` dir) + React, Tailwind CSS + shadcn/ui
- Backend: NestJS (CommonJS, Jest)
- Database: PostgreSQL + Prisma
- Auth: handled entirely by NestJS (no Auth.js). Short-lived JWT access token + refresh token in an `httpOnly` cookie, stored hashed in the DB, rotated on every refresh. Guards and Socket.io verify the same access token.
- Real-time: Socket.io
- Tests: Jest (backend), Playwright (e2e)
- DevOps: Docker + GitHub Actions

## Repo structure (monorepo, single git repo)
```
Teamboard/
  apps/
    web/   ← Next.js frontend
    api/   ← NestJS backend
```
Only the root has a `.git` folder. Do not create nested git repos.

## Database model (MVP draft, agreed)
- **User**: email, name, password hash, avatar
- **Workspace**: name. No `ownerId` column: the owner is the Membership with role OWNER (single source of truth).
- **Membership**: user ↔ workspace with role (OWNER / ADMIN / MEMBER)
- **Invitation**: email, token, expiry, status
- **Project**: belongs to a workspace
- **Task**: title, description, status (Kanban column), position/order, assignee, due date, parent task (for subtasks)
- **Label** and **TaskLabel**: labels and their link to tasks

Comments, notifications and activity log come later.

## Deployment plan
- Frontend (Next.js): Vercel
- Backend (NestJS + Socket.io): a host for long-running servers, e.g. Render or Railway (Vercel isn't suited for persistent WebSocket servers)
- PostgreSQL: a managed Postgres such as Neon
- Check current free-tier limits at deploy time.

## Build path
1. Database design (above) and main pages in Figma
2. Project structure, Docker and authentication
3. Project & task API + Kanban board in the frontend
4. Roles, member invitations and tests
5. Real-time, notifications, deploy and a complete README

## Quality standards for the repo
- One branch per feature, regular meaningful commits, Issues and a Milestone per version
- GitHub Actions running tests automatically
- Complete README: intro, features, screenshots/GIF, live demo link, tech stack, architecture diagram, database schema, API docs (Swagger), Docker setup guide

## Current status (Dec 21, 2026)
- GitHub repo created: github.com/soheylizadi30-glitch/Teamboard (README, Node .gitignore, MIT license)
- Cloned to `C:\Users\SOHEIL\Documents\Projects\Teamboard`
- `apps/web` created with create-next-app (TypeScript, Tailwind, ESLint, App Router, src dir)
- `apps/api` created with the NestJS CLI (CommonJS + Jest). The `@nestjs/observe` package that the CLI added was removed from the code and uninstalled.
- Project structure committed and pushed in two commits (`46ad744` api, `d3a8b0c` web + CLAUDE.md).
- Local dev database: PostgreSQL 17 in Docker via root `docker-compose.yml` (user/password/db all `teamboard`, port 5432). Neon is kept for production deploy. Docker Desktop + WSL2 installed.
- Prisma **7.10.1** (pinned to v7; Prisma 8.0.1 stable is out since Dec 2026, upgrade to be evaluated separately). Uses `@prisma/adapter-pg`; `prisma.config.ts` loads `.env` via `dotenv`. Client is generated to `apps/api/src/generated/prisma` with `moduleFormat = "cjs"` (git-ignored; run `npx prisma generate`).
- MVP schema and `init` migration done (8 tables). Design decisions: UUID keys, roles on Membership, invitation `tokenHash` (SHA-256), derived "expired" status, `Task.position Float` (midpoint ordering), fixed `TaskStatus` enum, workspace-level labels. Rules the DB can't enforce are noted as comments in `schema.prisma` for the service layer.
- PR #1 (`chore/database-setup`) merged into `main`. GitHub CLI (`gh`) installed and logged in.
- Run all Prisma/npm commands for the backend from `apps/api`, git commands from the repo root.
- Authentication done on branch `feat/auth` (NestJS 12):
  - `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`.
  - argon2id password hashing; same error and timing for unknown email vs wrong password.
  - Global `JwtAuthGuard` (APP_GUARD, secure by default) with `@Public()` and `@CurrentUser()`; HS256 only.
  - Refresh tokens: opaque, SHA-256 hashed in `RefreshToken` table, rotated on each use, `familyId` per session, reuse detection revokes the family. Cookie `refresh_token`: httpOnly, SameSite=Lax, Path=/api/auth, Secure in production.
  - `configureApp()` in `src/app.setup.ts` holds global pipes/middleware, shared by `main.ts` and tests.
- e2e tests: `npm run test:e2e` (18 tests). They use a separate `teamboard_test` database (created and migrated by `test/setup/global-setup.ts`, wiped before each test); override with `TEST_DATABASE_URL`. Jest maps `./x.js` imports to `.ts` for the generated Prisma client.
- PowerShell 5.1 `Invoke-WebRequest` drops a manually set `Cookie` header: use `curl.exe` for manual cookie tests.

- PR #2 (auth) and PR #3 (CI) merged. GitHub Actions (`.github/workflows/ci.yml`) runs on PRs and pushes to `main`: `api` job (lint, build, unit, e2e with a `postgres:17-alpine` service) and `web` job (lint, build). Node 26, `actions/checkout@v7`, `actions/setup-node@v7`.
- Workspaces API on branch `feat/workspaces`:
  - `POST /workspaces` (creator becomes OWNER via nested write), `GET /workspaces` (own only), `GET/PATCH/DELETE /workspaces/:workspaceId`, `GET /workspaces/:workspaceId/members`.
  - `@WorkspaceRole(minRole)` = metadata + `WorkspaceRoleGuard`. Role rank OWNER > ADMIN > MEMBER (`workspace-access.ts`). Non-member or unknown/invalid id → 404 (hides existence); member with too low a role → 403. Guard puts the membership on `request.membership` (`@CurrentMembership()`).
- PR #4 (workspaces) merged.
- Projects API on branch `feat/projects`, with **shallow nesting** (decided): collection routes under the parent (`POST/GET /workspaces/:workspaceId/projects`), single-resource routes standalone (`GET/PATCH/DELETE /projects/:projectId`). Tasks will follow the same pattern (`/projects/:projectId/tasks`, `/tasks/:taskId`).
  - `@WorkspaceRole(minRole, { resource })`: `resource` picks a resolver in `src/workspaces/workspace-access.ts` (`RESOURCE_RESOLVERS`) that loads the owning workspace **from the database** (prevents IDOR). To support tasks, add a `task` resolver; the guard does not change.
  - Permissions: projects readable by MEMBER; create/edit/delete need ADMIN.
- PR #5 (projects) merged.
- Tasks API on branch `feat/tasks`:
  - `POST/GET /projects/:projectId/tasks` (board = top-level tasks with assignee and subtask count), `GET/PATCH/DELETE /tasks/:taskId`, `POST /tasks/:taskId/move { status, afterTaskId }`. Guard resolver `task` (task → project → workspace).
  - Ordering: a "column" is (projectId, parentId, status). The server computes positions: new tasks go to the bottom (+1000); move puts the task at the midpoint between `afterTaskId` and the next task; the column is renumbered (1000, 2000...) when the gap is < 1e-6. Clients never send positions; status changes only through `move`.
  - Ids from the request body are checked in the service (the guard only sees the URL): assignee must be a workspace member, parent must be a top-level task of the same project, `afterTaskId` must be in the target column.
  - Permissions: any MEMBER can create/edit/move; delete = creator or ADMIN+ (ownership rule in the service).
- PR #6 (tasks) merged.
- Labels API on branch `feat/labels`:
  - `POST/GET /workspaces/:workspaceId/labels`, `PATCH/DELETE /labels/:labelId` (manage = ADMIN, read = MEMBER), `PUT/DELETE /tasks/:taskId/labels/:labelId` (MEMBER, idempotent: upsert / deleteMany, both `204`). Guard resolver `label`.
  - Duplicate name in a workspace → 409 (`P2002`). Color must be `#rrggbb`, stored lower-case.
  - On attach/detach only the task is guarded; the service checks the label belongs to the task's workspace (other workspace, missing or malformed → same 404).
  - Task responses (board, detail, create, update, move) include `labels` as plain label objects (`withLabels()` hides the TaskLabel join table).
- Backend for build-path step 3 (projects, tasks, labels) is complete. Invitations and member management are step 4.
- e2e: 83 tests. `test/utils/auth.ts` has `registerUser()`; tests add members directly with Prisma until invitations exist.

- PR #7 (labels) merged.
- **All API routes are under the `/api` global prefix** (`app.setGlobalPrefix('api')` in `configureApp`), branch `refactor/api-prefix`. Paths elsewhere in this file omit the prefix: `/auth/login` means `/api/auth/login`. e2e: 84 tests.

## Frontend architecture (decided Dec 29, 2026)
- Next.js **16.5.3**, React 19, Tailwind 4, with `cacheComponents` and `partialPrefetching` on. Next 16 renamed `middleware` to `proxy` (`proxy.ts`). Before writing frontend code, read the relevant guide in `apps/web/node_modules/next/dist/docs/` (see `apps/web/AGENTS.md`).
- The browser only talks to the frontend origin: a Next.js rewrite proxies `/api/*` to the NestJS server (same paths on both sides), so the refresh cookie stays first-party in production (Vercel + Render).
- Authenticated pages are client components using **TanStack Query** (cache, optimistic drag & drop, later Socket.io updates). Server Components only for layout and public pages. The backend auth design is unchanged.
- `AuthProvider`: silent refresh (`POST /api/auth/refresh`) on load; access token in memory only. API client adds the Bearer token and, on 401, refreshes once and retries. **Refresh is single-flight** (concurrent 401s share one refresh), otherwise reuse detection would revoke the session.
- Route protection is client-side (redirect to `/login` when refresh fails), not `proxy.ts`: the refresh cookie (Path=/api/auth) is not sent to page routes. Real authorization stays in the backend guards.
- Libraries: shadcn/ui, TanStack Query, dnd-kit, zod (check current versions on npm before installing).
- Pages: `/login`, `/register`, `/workspaces`, `/workspaces/[workspaceId]` (projects, members), `/projects/[projectId]` (Kanban board, task details in a side panel).

- PR #8 (`/api` prefix) merged.
- **Local dev:** API on port **4000** (`PORT` in `apps/api/.env`, `npm run start:dev`), web on **3000** (`npm run dev`, `API_URL` in `apps/web/.env.local`). Two terminals; both must keep running.
- Frontend auth on branch `feat/web-auth`:
  - shadcn/ui **4.24** with the default `base-nova` style (components built on **Base UI**, not Radix); `cn` comes from the `cn` package (by shadcn). TanStack Query 5, zod 4, Vitest 5 (`npm test`, files `src/**/*.test.ts`, config `vitest.config.mts`). `@types/node` is 26 to match Node.
  - `src/lib/api/client.ts` (`client-only`): in-memory access token, `apiFetch`, `ApiError { status, messages[] }`, single-flight `refreshSession()`; 401 on non-`/auth/*` routes → one refresh + one retry. Unit tested.
  - `src/lib/auth/auth-provider.tsx`: `useAuth()` with state `loading | authenticated | anonymous`, silent refresh on load, `login/register/logout`; clears the query cache on logout/expiry. `src/app/providers.tsx` wraps QueryClient + AuthProvider.
  - `RequireAuth` (client redirect to `/login?next=`), `safeRedirectPath()` blocks open redirects (unit tested).
  - Pages: `/` (landing), `/login`, `/register` (route group `(auth)`), `/workspaces` (placeholder). Forms validate with zod schemas mirroring the API DTOs.
  - CI web job now runs `npm test`.

- PR #9 (frontend auth) merged.
- Workspaces pages on branch `feat/web-workspaces`:
  - Route group `(app)` for logged-in pages. **Its layout always renders the header and `{children}`; each page wraps its content in `<Suspense><RequireAuth>…</RequireAuth></Suspense>`.** A layout that swaps `{children}` for a loading/login screen drops the pages from prerendering ("could not validate instant navigation" insight). The header shows the user and Log out only when authenticated.
  - `/workspaces` (list with role badges, create form → opens the new workspace) and `/workspaces/[workspaceId]` (projects; create-project form shown to ADMIN+; members). Dynamic params are read with `use(params)` behind Suspense. A 404 from the API shows "Workspace not found" (missing and not-a-member are indistinguishable by design).
  - Data layer: `src/lib/api/workspaces.ts`, TanStack Query hooks and keys in `src/lib/queries/workspaces.ts` (`["workspaces"]`, `["workspaces", id]`, `[..., "members"]`, `[..., "projects"]`), `src/lib/roles.ts` (UI-only role ranking), `src/lib/validation.ts`.
  - API errors with no message (5xx, proxy cannot reach the API) or network failures show "The server is not responding".
  - Web unit tests: 24.

**Next step:** merge the `feat/web-workspaces` PR, then the Kanban board page `/projects/[projectId]` (columns, cards, drag & drop with dnd-kit and optimistic `move`, task details panel).
