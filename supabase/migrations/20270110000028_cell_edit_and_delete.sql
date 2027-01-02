-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0028: Cell editing and deletion
--
-- Cells could be created and updated by their owner (Cell Leader) or Cell
-- Ministry oversight, but DELETE was revoked from every authenticated role so
-- neither Cell Leaders nor the Cell Ministry Manager / Super Administrator
-- could remove a cell. This migration grants delete with the same ownership
-- rules as update. Deleting a cell cascades to its members, member attendance,
-- member ministry progress and legacy attendance summaries; evangelism links
-- are kept with pushed_cell_id set to null.
-- ============================================================================

grant delete on public.cells to authenticated;

drop policy if exists cells_delete_own_or_all on public.cells;
create policy cells_delete_own_or_all
  on public.cells for delete to authenticated
  using (
    public.current_user_has_permission('cells.manage_all')
    or (
      leader_user_id = public.current_app_user_id()
      and public.current_user_has_permission('cells.manage')
    )
  );
