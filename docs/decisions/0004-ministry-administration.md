# ADR 0004 — Ministry Administration (Evangelism, Baptism & Foundation School)

- **Status:** Accepted
- **Date:** 2026-12-30
- **Stage:** Stage 4 — Ministry Administration (Weeks 10–12 / Sprints 5–6)
- **Supersedes:** none (extends ADR 0001–0003)

## Context

Stage 4 delivers the three ministry administration modules from Blueprint sections 3.2 D–F, 4.6–4.8 and 6.3–6.5:

1. **Evangelism & Follow-up** (`evangelism_activities`, `evangelism_contacts`, `follow_up_assignments`, `follow_up_records`).
2. **Baptism Administration** (`baptism_candidates`, `baptism_sessions`, `baptism_registrations`, `baptism_records`).
3. **Loveworld Foundation School** (`foundation_school_classes`, `foundation_school_students`, `foundation_school_lessons`, `foundation_school_attendance`, `foundation_school_assessments`, `foundation_school_completions`, `foundation_school_graduates`).

All three modules link to the central `persons` register and enforce Stage 1 role permissions via PostgreSQL RLS and server actions.

## Decisions

### D1. Permission-gated verification and completion in PostgreSQL

- **Baptism**: `baptism_registrations` confirmation (`confirmed`/`declined`) and `baptism_records` verification (`verified`) are enforced in `SECURITY DEFINER` triggers requiring `baptism.verify`, which also stamp `confirmed_by`/`confirmed_at` and `verified_by`/`verified_at`. Recording completion requires `baptism.complete` and syncs the candidate's `administrative_status` to `baptised`.
- **Foundation School**: `foundation_school_completions` verification requires `foundation_school.verify_completion` via trigger, stamping `approved_by`/`approved_at` and syncing the student's status to `completed` once verified. Graduate records require `foundation_school.verify_completion`.

### D2. Preserving historical cohorts in Foundation School

`foundation_school_students` enforces `UNIQUE (person_id, class_id)` rather than `UNIQUE (person_id)` so a person can be enrolled in future cohorts or levels without overwriting earlier enrolment, attendance, assessment, or completion history. Enrolment numbers are generated server-side via PostgreSQL sequence (`FS-YYYY-NNNN`).

### D3. Administrative boundaries

All three modules record administrative tracking data only. None of them automatically alter `membership_records` or make pastoral/spiritual eligibility decisions.
