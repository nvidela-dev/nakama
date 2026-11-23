CREATE TABLE question_evidence (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL,
  node_id text NOT NULL,
  revision integer NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 180),
  media_type artifact_media_type NOT NULL,
  data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 2097152),
  size integer GENERATED ALWAYS AS (octet_length(data)) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL,
  FOREIGN KEY (project_id,node_id,revision)
    REFERENCES answer_revisions(project_id,node_id,revision) ON DELETE CASCADE,
  UNIQUE (project_id,node_id,revision),
  CHECK (media_type <> 'text/markdown' OR octet_length(data) <= 512000)
);
