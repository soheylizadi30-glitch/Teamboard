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
- Auth: Auth.js / JWT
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
- Decided: local PostgreSQL for development runs in Docker (docker-compose). Neon is kept for production deploy. Docker Desktop is being installed (needs WSL2).

**Next step:** finish installing Docker Desktop, add a `docker-compose.yml` with PostgreSQL, then set up Prisma and the database schema in `apps/api`.
