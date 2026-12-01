ALTER TYPE iteration_stage ADD VALUE 'todo' BEFORE 'plan';

CREATE TABLE experiment_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  experiment_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 300),
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, experiment_id) REFERENCES experiments(project_id, id) ON DELETE CASCADE
);
CREATE INDEX experiment_items_card_idx ON experiment_items(project_id, experiment_id, created_at, id);
