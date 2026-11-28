CREATE TABLE artifact_versions (
  project_id uuid NOT NULL,
  artifact_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  file_ids uuid[] NOT NULL CHECK (cardinality(file_ids) <= 6),
  github_url text,
  superseded_at timestamptz NOT NULL DEFAULT now(),
  superseded_by text NOT NULL,
  PRIMARY KEY (project_id,artifact_id,version),
  FOREIGN KEY (project_id,artifact_id) REFERENCES project_artifacts(project_id,id) ON DELETE CASCADE,
  CHECK (cardinality(file_ids)>0 OR github_url IS NOT NULL)
);
CREATE TABLE artifact_retired_files (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL,
  artifact_id uuid NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 180),
  media_type artifact_media_type NOT NULL,
  data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 2097152),
  size integer GENERATED ALWAYS AS (octet_length(data)) STORED,
  created_at timestamptz NOT NULL,
  created_by text NOT NULL,
  FOREIGN KEY (project_id,artifact_id) REFERENCES project_artifacts(project_id,id) ON DELETE CASCADE
);
CREATE INDEX artifact_retired_files_by_artifact ON artifact_retired_files(project_id,artifact_id);
