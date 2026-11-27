-- Menu management: dish photos, and station names that can be used again after a station is removed.

-- Pictures of any kind (QR codes, dish photos) use the same two places.
ALTER TYPE "QrImageStorage" RENAME TO "ImageStorage";

DROP INDEX uq_stations_restaurant_name;
CREATE UNIQUE INDEX uq_stations_restaurant_name ON stations (restaurant_id, name) WHERE archived_at IS NULL;
CREATE INDEX ix_stations_restaurant ON stations (restaurant_id);

-- One photo per dish. The address guests load it from is dishes.image_path. The id changes with every new photo,
-- so a database photo can be cached forever under its address.
CREATE TABLE dish_photos (
  id         UUID PRIMARY KEY,
  dish_id    UUID NOT NULL REFERENCES dishes (id) ON DELETE CASCADE ON UPDATE CASCADE,
  storage    "ImageStorage" NOT NULL,
  mime_type  TEXT NOT NULL,
  content    BYTEA,
  public_id  TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT ck_dish_photo_content CHECK ((storage = 'DATABASE') = (content IS NOT NULL)),
  CONSTRAINT ck_dish_photo_public_id CHECK ((storage = 'CLOUDINARY') = (public_id IS NOT NULL)),
  CONSTRAINT ck_dish_photo_mime CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp'))
);
CREATE UNIQUE INDEX dish_photos_dish_id_key ON dish_photos (dish_id);
