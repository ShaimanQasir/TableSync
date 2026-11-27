ALTER TABLE staff_calls
  ADD COLUMN item_key TEXT,
  ADD COLUMN item_name TEXT,
  ADD COLUMN quoted_unit_price_minor INTEGER,
  ADD CONSTRAINT ck_call_quote CHECK (
    (item_key IS NULL AND item_name IS NULL AND quoted_unit_price_minor IS NULL)
    OR (item_key IS NOT NULL AND item_name IS NOT NULL AND quoted_unit_price_minor IS NOT NULL
      AND quoted_unit_price_minor >= 0 AND quantity::bigint * quoted_unit_price_minor <= 1000000000
      AND (unit_price_minor IS NULL OR unit_price_minor = quoted_unit_price_minor))
  );
