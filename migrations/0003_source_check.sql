-- OCR text is marked on the version, and an image-sourced version needs the submitter's check before it is accepted.
ALTER TABLE versions ADD COLUMN source_kind TEXT NOT NULL DEFAULT '';
ALTER TABLE versions ADD COLUMN source_checked INTEGER NOT NULL DEFAULT 0;
