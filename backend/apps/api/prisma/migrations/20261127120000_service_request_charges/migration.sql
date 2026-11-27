ALTER TABLE staff_calls
  ADD COLUMN quantity SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN unit_price_minor INTEGER,
  ADD COLUMN bill_id UUID REFERENCES bills(id) ON DELETE RESTRICT,
  ADD CONSTRAINT ck_call_quantity CHECK (quantity BETWEEN 1 AND 100),
  ADD CONSTRAINT ck_call_price CHECK (unit_price_minor IS NULL OR
    (unit_price_minor >= 0 AND quantity::bigint * unit_price_minor <= 1000000000
     AND resolved_at IS NOT NULL AND kind IN ('WATER', 'CUTLERY', 'OTHER')));
CREATE INDEX ix_calls_bill ON staff_calls(bill_id);

CREATE FUNCTION fn_service_request_bill_valid() RETURNS trigger AS $$
BEGIN
  IF NEW.bill_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM bills b JOIN guests g ON g.session_id = b.session_id
    WHERE b.id = NEW.bill_id AND g.id = NEW.guest_id
      AND NEW.resolved_at IS NOT NULL AND NEW.unit_price_minor > 0
  ) THEN
    RAISE EXCEPTION 'service request cannot be billed in this session' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER trg_service_request_bill_valid AFTER INSERT OR UPDATE ON staff_calls
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_service_request_bill_valid();
