-- File intake (docs/05-architecture.md): the uploaded file is read in the browser and never stored.
-- Only its name is kept, on the version it produced.
ALTER TABLE versions ADD COLUMN source_file TEXT NOT NULL DEFAULT '';
