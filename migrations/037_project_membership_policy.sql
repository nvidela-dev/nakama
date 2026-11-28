ALTER TYPE membership_role ADD VALUE 'viewer';
CREATE TYPE project_invitation_role AS ENUM ('member', 'viewer');
ALTER TABLE project_invitations ADD COLUMN role project_invitation_role NOT NULL DEFAULT 'member';
CREATE UNIQUE INDEX project_memberships_single_owner ON project_memberships(project_id) WHERE role = 'owner';
ALTER TYPE activity_kind ADD VALUE 'member_role_changed';
ALTER TYPE activity_kind ADD VALUE 'ownership_transferred';

CREATE TABLE project_former_members (
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  display_name text NOT NULL,
  PRIMARY KEY (project_id, user_id)
);

-- Preserve recoverable names for contributors who left before this migration.
INSERT INTO project_former_members(project_id,user_id,display_name)
SELECT DISTINCT ON (a.project_id,a.actor_id) a.project_id,a.actor_id,a.actor_name
FROM project_activity a
WHERE NOT EXISTS(SELECT 1 FROM project_memberships m WHERE m.project_id=a.project_id AND m.user_id=a.actor_id)
ORDER BY a.project_id,a.actor_id,a.created_at DESC,a.id DESC;
