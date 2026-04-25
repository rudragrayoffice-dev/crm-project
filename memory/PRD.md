# Multi-Team Concern & Bonus Management CRM — PRD

## Original Problem Statement
Production-ready web app: multi-team access control, concern management (CHECKING→PENDING→SUCCESS/REFUNDED/SOLVED→RESOLVED), bonus management (WELCOME 10%, DAY_DEPOSIT 5%, daily restriction, PENDING→DONE/CANCEL→CLAIMED/DECLINE), real-time updates, in-app notifications, analytics, CSV/Excel export, persistent login, audit logs. User requested professional eye-comforting CRM, Railway deployment.

## User Personas
1. **Super Admin** — full access; manages teams, staff, permissions; sees audit logs.
2. **Staff** — team-scoped access; permissions configurable (addConcern, updateStatus, resolve, addBonus, viewReports, export).

## Core Requirements (Static)
- Auth: userId + password, JWT (7-day access, 30-day refresh), persistent localStorage session, no auto logout.
- Multi-team RBAC: staff blocked if no teams assigned.
- Concern dedup: userId + withdrawTime unique. Bonus dedup: userId + UTC date.
- Real-time: 5s polling on concerns/bonuses, 8s on notifications.
- Filter cards with live counts on both Concern and Bonus dashboards.
- Audit trail on all create/update actions.

## Architecture
- **Backend**: FastAPI + Motor (MongoDB) + PyJWT + bcrypt + openpyxl. All routes prefixed `/api`.
- **Frontend**: React 19 + Shadcn UI + Tailwind + Recharts + Sonner toasts. Manrope (headings) + IBM Plex Sans (body).
- **DB**: Collections: users, teams, concerns, bonuses, notifications, audit_logs.

## Implemented (2026-02)
- ✅ Auth: login, refresh, me, logout. Admin auto-seeded on startup.
- ✅ Teams CRUD (admin only).
- ✅ Staff CRUD with team assignment + 6 granular permissions.
- ✅ Concerns: create, status update with mandatory remark, status history, live & final delay calculations, search/filter by status/team/userId/remark.
- ✅ Bonuses: create with auto-calc (10%/5%), daily duplicate prevention, mark DONE/CANCEL.
- ✅ Notifications: in-app, team-scoped, unread count, mark read/all-read, real-time poll.
- ✅ Analytics: today summary, status pie, bonus bar chart, N-day trend area chart, avg resolve delay.
- ✅ Export: CSV + Excel for concerns and bonuses with date/team/status filters.
- ✅ Global search dropdown in header (concerns + bonuses).
- ✅ Audit log table (admin).
- ✅ Filter cards with counts on Concern (7 cards) and Bonus (4 cards) dashboards.
- ✅ Railway deployment guide (`/app/RAILWAY_DEPLOY.md`).

## Backlog
- **P1** Inline status transition buttons (skip dialog for common transitions).
- **P1** Bulk operations (multi-select to resolve/decline).
- **P2** WebSocket real-time replacing polling.
- **P2** Per-team timezone for bonus daily-key calculation.
- **P2** Refresh-token blacklist on logout for harder revocation.
- **P2** Email/SMS digest summaries.
- **P2** Server-side pagination for very large datasets.
