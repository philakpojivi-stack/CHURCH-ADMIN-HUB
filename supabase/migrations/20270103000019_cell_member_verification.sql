-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0019: Cell member confirmation/verification
-- Lets the Super Administrator confirm cell members and verify them after a
-- cell leader (or anyone) updates the member record. Updating a member clears
-- the previous verification so the record can be reviewed again.
-- ============================================================================

alter table public.cell_members
  add column confirmed_at timestamptz,
  add column confirmed_by uuid references public.users(id) on delete set null,
  add column verified_at timestamptz,
  add column verified_by uuid references public.users(id) on delete set null;

create index cell_members_confirmed_by_idx on public.cell_members (confirmed_by);
create index cell_members_verified_by_idx on public.cell_members (verified_by);
