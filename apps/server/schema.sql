CREATE TABLE IF NOT EXISTS matches(id uuid PRIMARY KEY, mode text NOT NULL, stages jsonb NOT NULL, created timestamp DEFAULT now());
