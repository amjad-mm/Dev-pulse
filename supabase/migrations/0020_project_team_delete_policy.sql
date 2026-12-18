-- Allow project owners (and super admins) to delete their own project teams.
-- `project_members.project_id` already cascades on delete.
DROP POLICY IF EXISTS "projects_delete" ON public.project_teams;
CREATE POLICY "projects_delete" ON public.project_teams
  FOR DELETE USING (auth.uid() = owner_id OR private.is_super_admin());
