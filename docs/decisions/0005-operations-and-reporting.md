# ADR 0005 — Operations, Private Documents, Notifications & Reporting

- **Status:** Accepted
- **Date:** 2026-12-30
- **Stage:** Stage 5 — Operations & Reporting (Weeks 13–14 / Sprint 7)
- **Supersedes:** none (extends ADR 0001–0004)

## Context

Sprint 7 delivers Programmes & Calendar, Tasks & Action Management, Private Documents, In-app Notifications, and Reports & Analytics (Blueprint sections 3.2 H, 4.9–4.11, 4.13, 4.15).

## Decisions

### D1. Private document storage

Documents are uploaded to a private Supabase Storage bucket (`admin-documents`, `public = false`). The database stores metadata and version history (`documents`, `document_versions`). Downloads generate short-lived signed URLs (120s) server-side only after checking `documents.download`.

### D2. Task assignment notifications

A PostgreSQL trigger (`tasks_notify_assignment`) automatically inserts an in-app notification row when a task is assigned or reassigned, ensuring administrators see new assignments immediately in `/notifications`.

### D3. Permission-scoped reporting

`/reports` evaluates each module's summary only if the signed-in user holds that module's `.view` permission, using RLS-scoped queries and `get_attendance_overview` for verified attendance metrics. Reports can be saved as snapshots (`reports.generate`), exported to CSV/Excel (`reports.export`), or printed/saved as PDF.
