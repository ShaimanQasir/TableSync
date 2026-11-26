-- Dynamic floor management and stored QR code images.

-- Areas can now be removed even when they once held tables: they are archived, like tables, so history stays intact.
ALTER TABLE floor_areas ADD COLUMN archived_at TIMESTAMPTZ(6);

-- A name or label only has to be unique among the ones still in use, so a removed "T4" can be added again.
DROP INDEX uq_areas_branch_name;
CREATE UNIQUE INDEX uq_areas_branch_name ON floor_areas (branch_id, name) WHERE archived_at IS NULL;
DROP INDEX uq_tables_area_label;
CREATE UNIQUE INDEX uq_tables_area_label ON dining_tables (floor_area_id, label) WHERE archived_at IS NULL;
-- The partial indexes no longer cover foreign key lookups over all rows.
CREATE INDEX ix_areas_branch ON floor_areas (branch_id);
CREATE INDEX ix_tables_area ON dining_tables (floor_area_id);

ALTER TABLE dining_tables ALTER COLUMN seats SET DEFAULT 5;

-- The printable image of a table's QR code. One per table, replaced when the code or the public address changes.
CREATE TYPE "QrImageStorage" AS ENUM ('CLOUDINARY', 'DATABASE');

CREATE TABLE table_qr_images (
  dining_table_id UUID PRIMARY KEY REFERENCES dining_tables (id) ON DELETE CASCADE ON UPDATE CASCADE,
  target_url      TEXT NOT NULL,
  image_url       TEXT NOT NULL,
  storage         "QrImageStorage" NOT NULL,
  public_id       TEXT,
  created_at      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  -- A Cloudinary image always has the id needed to delete it; an image kept in the database never does.
  CONSTRAINT ck_qr_image_public_id CHECK ((storage = 'CLOUDINARY') = (public_id IS NOT NULL))
);
