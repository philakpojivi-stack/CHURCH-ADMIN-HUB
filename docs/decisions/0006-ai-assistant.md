# ADR 0006 — Permission-Aware AI Administrative Assistant

- **Status:** Accepted
- **Date:** 2026-12-30
- **Stage:** Stage 6 — AI Intelligence (Weeks 15–16 / Sprint 8)
- **Supersedes:** none (extends ADR 0001–0005)

## Context

Sprint 8 delivers the AI Administrative Assistant (Blueprint sections 3.2 I, 4.12, 7; Implementation Plan Section 10).

## Decisions

### D1. Approved query tools and permission resolver

The AI assistant never executes unrestricted SQL and never receives database admin credentials. Every request is routed through `runPermissionAwareAiQuery()` which:
1. Classifies the intent and maps it to a required `.view` permission.
2. Rejects any module query if the signed-in user lacks that permission.
3. Executes allow-listed, user-scoped Supabase queries/RPCs (including `get_attendance_overview` for verified attendance).

### D2. Verified facts vs. recommendations and human-approved drafts

Responses separate verified facts from advisory recommendations, attach clickable source links with reporting periods and record counts, and state limitations (e.g., missing attendance records are never treated as absences). Draft reports saved to `ai_generated_reports` start in `draft` status and require explicit human approval (`reports.generate`) enforced by PostgreSQL trigger `enforce_ai_report_approval()`.

### D3. Optional LLM synthesis with deterministic fallback

When `OPENAI_API_KEY` is configured on the server, only aggregated non-PII facts are sent for synthesis. Without an API key, the assistant returns deterministic verified summaries from the approved reporting tools.
