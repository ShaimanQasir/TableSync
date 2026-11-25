-- Rules that Prisma cannot express: CHECK constraints, partial indexes, integrity triggers, views.
-- Forward-only: never edit this file after it has been applied anywhere.

-- ───────────── CHECK constraints ─────────────
ALTER TABLE "users" ADD CONSTRAINT ck_users_email_lower CHECK (email = lower(email));
ALTER TABLE "currencies" ADD CONSTRAINT ck_currencies_minor CHECK (minor_unit BETWEEN 0 AND 4);
ALTER TABLE "branches" ADD CONSTRAINT ck_branches_rates
  CHECK (tax_rate_bp BETWEEN 0 AND 10000 AND service_charge_bp BETWEEN 0 AND 10000);
ALTER TABLE "branches" ADD CONSTRAINT ck_branches_wifi CHECK ((wifi_ssid IS NULL) = (wifi_password IS NULL));
ALTER TABLE "dining_tables" ADD CONSTRAINT ck_tables_dims CHECK (seats > 0 AND width > 0 AND height > 0);
ALTER TABLE "table_sessions" ADD CONSTRAINT ck_session_times CHECK (closed_at IS NULL OR closed_at >= opened_at);
ALTER TABLE "dishes" ADD CONSTRAINT ck_dishes_values CHECK (
  price_minor >= 0 AND spice_level BETWEEN 0 AND 5 AND serves >= 1
  AND (calories_kcal IS NULL OR calories_kcal >= 0) AND prep_minutes > 0);
ALTER TABLE "dish_ingredients" ADD CONSTRAINT ck_dish_ingredients_qty CHECK (quantity > 0);
ALTER TABLE "recipe_steps" ADD CONSTRAINT ck_recipe_steps CHECK (step_no > 0 AND (duration_seconds IS NULL OR duration_seconds > 0));
ALTER TABLE "orders" ADD CONSTRAINT ck_order_decision CHECK (
  ((decision IS NULL) = (decided_at IS NULL)) AND ((decision = 'REJECTED') = (rejection_reason IS NOT NULL)));
ALTER TABLE "order_items" ADD CONSTRAINT ck_item_values CHECK (quantity BETWEEN 1 AND 50 AND unit_price_minor >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT ck_item_void CHECK ((voided_at IS NULL) = (void_reason IS NULL));
-- Each later kitchen timestamp requires the earlier one, and times never go backwards.
ALTER TABLE "order_items" ADD CONSTRAINT ck_item_times CHECK (
  (ready_at  IS NULL OR started_at IS NOT NULL) AND
  (served_at IS NULL OR ready_at   IS NOT NULL) AND
  (started_at IS NULL OR ready_at  IS NULL OR started_at <= ready_at) AND
  (ready_at   IS NULL OR served_at IS NULL OR ready_at   <= served_at));
ALTER TABLE "staff_calls" ADD CONSTRAINT ck_call_claim CHECK ((claimed_by_user_id IS NULL) = (claimed_at IS NULL));
ALTER TABLE "bills" ADD CONSTRAINT ck_bill_rates
  CHECK (tax_rate_bp BETWEEN 0 AND 10000 AND service_charge_bp BETWEEN 0 AND 10000);
ALTER TABLE "bill_item_shares" ADD CONSTRAINT ck_share_weight CHECK (weight > 0);
ALTER TABLE "payments" ADD CONSTRAINT ck_payment_amounts CHECK (amount_minor > 0 AND tip_minor >= 0);
ALTER TABLE "payments" ADD CONSTRAINT ck_payment_state CHECK (NOT (confirmed_at IS NOT NULL AND failed_at IS NOT NULL));
ALTER TABLE "reviews" ADD CONSTRAINT ck_review CHECK (rating BETWEEN 1 AND 5 AND (comment IS NULL OR char_length(comment) <= 1000));

-- ───────────── Partial unique and hot-path indexes ─────────────
CREATE UNIQUE INDEX uq_one_open_session_per_table ON "table_sessions" (dining_table_id) WHERE closed_at IS NULL;
CREATE UNIQUE INDEX uq_one_open_bill_per_session ON "bills" (session_id) WHERE locked_at IS NULL;
CREATE INDEX ix_items_open ON "order_items" (order_id) WHERE ready_at IS NULL AND voided_at IS NULL;
CREATE INDEX ix_calls_open ON "staff_calls" (guest_id) WHERE resolved_at IS NULL;
CREATE INDEX ix_payments_open ON "payments" (bill_id) WHERE confirmed_at IS NULL AND failed_at IS NULL;

-- ───────────── Cross-table integrity (constraint triggers) ─────────────
-- T2: a dish's category and station belong to the same restaurant.
CREATE FUNCTION fn_dish_same_restaurant() RETURNS trigger AS $$
BEGIN
  IF (SELECT restaurant_id FROM menu_categories WHERE id = NEW.category_id)
     IS DISTINCT FROM (SELECT restaurant_id FROM stations WHERE id = NEW.station_id) THEN
    RAISE EXCEPTION 'dish category and station must belong to the same restaurant' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER trg_dish_same_restaurant AFTER INSERT OR UPDATE OF category_id, station_id ON "dishes"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_dish_same_restaurant();

-- T2b: every ingredient of a dish belongs to the dish's restaurant.
CREATE FUNCTION fn_dish_ingredient_same_restaurant() RETURNS trigger AS $$
BEGIN
  IF (SELECT c.restaurant_id FROM dishes d JOIN menu_categories c ON c.id = d.category_id WHERE d.id = NEW.dish_id)
     IS DISTINCT FROM (SELECT restaurant_id FROM ingredients WHERE id = NEW.ingredient_id) THEN
    RAISE EXCEPTION 'dish and ingredient must belong to the same restaurant' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER trg_dish_ingredient_same_restaurant AFTER INSERT OR UPDATE ON "dish_ingredients"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_dish_ingredient_same_restaurant();

-- T3: a stockout's branch and dish belong to the same restaurant.
CREATE FUNCTION fn_stockout_same_restaurant() RETURNS trigger AS $$
BEGIN
  IF (SELECT restaurant_id FROM branches WHERE id = NEW.branch_id)
     IS DISTINCT FROM (SELECT c.restaurant_id FROM dishes d JOIN menu_categories c ON c.id = d.category_id WHERE d.id = NEW.dish_id) THEN
    RAISE EXCEPTION 'branch and dish must belong to the same restaurant' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER trg_stockout_same_restaurant AFTER INSERT OR UPDATE ON "branch_dish_stockouts"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_stockout_same_restaurant();

-- T4: an omission must be a removable ingredient of the ordered dish.
CREATE FUNCTION fn_omission_removable() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM order_items oi JOIN dish_ingredients di ON di.dish_id = oi.dish_id
    WHERE oi.id = NEW.order_item_id AND di.ingredient_id = NEW.ingredient_id AND di.is_removable) THEN
    RAISE EXCEPTION 'ingredient is not removable for this dish' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER trg_omission_removable AFTER INSERT OR UPDATE ON "order_item_omissions"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_omission_removable();

-- T5: a bill item belongs to the bill's session, is approved, not cancelled and not voided.
CREATE FUNCTION fn_bill_item_valid() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN guests g ON g.id = o.guest_id
    JOIN bills b ON b.id = NEW.bill_id
    WHERE oi.id = NEW.order_item_id AND g.session_id = b.session_id
      AND oi.voided_at IS NULL AND o.decision = 'APPROVED' AND o.cancelled_at IS NULL) THEN
    RAISE EXCEPTION 'item cannot be billed in this session' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER trg_bill_item_valid AFTER INSERT OR UPDATE ON "bill_items"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_bill_item_valid();

-- T6: a share's guest belongs to the bill's session.
CREATE FUNCTION fn_share_guest_in_session() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM bill_items bi JOIN bills b ON b.id = bi.bill_id JOIN guests g ON g.id = NEW.guest_id
    WHERE bi.order_item_id = NEW.order_item_id AND g.session_id = b.session_id) THEN
    RAISE EXCEPTION 'guest is not part of the bill session' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER trg_share_guest_in_session AFTER INSERT OR UPDATE ON "bill_item_shares"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_share_guest_in_session();

-- ───────────── Views (derived state, never stored) ─────────────
-- Colour of every table on the floor map. Precedence: BILL_REQUESTED, PAYING, NEEDS_HELP, FOOD_READY, ORDERED, SEATED.
CREATE VIEW v_table_status AS
SELECT t.id AS dining_table_id,
       t.floor_area_id,
       s.id AS session_id,
       CASE
         WHEN s.id IS NULL                  THEN 'FREE'
         WHEN COALESCE(c.bill_call, false)  THEN 'BILL_REQUESTED'
         WHEN COALESCE(p.has_open, false)   THEN 'PAYING'
         WHEN COALESCE(c.other_call, false) THEN 'NEEDS_HELP'
         WHEN COALESCE(i.has_ready, false)  THEN 'FOOD_READY'
         WHEN COALESCE(i.has_pending, false) THEN 'ORDERED'
         ELSE 'SEATED'
       END AS status
FROM dining_tables t
LEFT JOIN table_sessions s ON s.dining_table_id = t.id AND s.closed_at IS NULL
LEFT JOIN LATERAL (
  SELECT bool_or(sc.kind = 'BILL') AS bill_call, bool_or(sc.kind <> 'BILL') AS other_call
  FROM staff_calls sc JOIN guests g ON g.id = sc.guest_id
  WHERE g.session_id = s.id AND sc.resolved_at IS NULL) c ON true
LEFT JOIN LATERAL (
  SELECT true AS has_open
  FROM payments pm JOIN bills b ON b.id = pm.bill_id
  WHERE b.session_id = s.id AND pm.confirmed_at IS NULL AND pm.failed_at IS NULL LIMIT 1) p ON true
LEFT JOIN LATERAL (
  SELECT bool_or(oi.ready_at IS NOT NULL AND oi.served_at IS NULL) AS has_ready,
         bool_or(oi.served_at IS NULL) AS has_pending
  FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN guests g ON g.id = o.guest_id
  WHERE g.session_id = s.id AND o.decision = 'APPROVED' AND o.cancelled_at IS NULL AND oi.voided_at IS NULL) i ON true
WHERE t.archived_at IS NULL;

-- One flat row per approved, unfinished item for the kitchen display. Dish names use the restaurant's default locale.
CREATE VIEW v_kds_open_items AS
SELECT oi.id AS order_item_id, o.id AS order_id, b.id AS branch_id,
       d.id AS dish_id, d.station_id, d.prep_minutes, dt.name AS dish_name,
       oi.quantity, oi.note, oi.started_at, o.note AS order_note, o.submitted_at,
       t.label AS table_label, g.id AS guest_id, g.display_name AS guest_name
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
JOIN guests g ON g.id = o.guest_id
JOIN table_sessions s ON s.id = g.session_id
JOIN dining_tables t ON t.id = s.dining_table_id
JOIN floor_areas a ON a.id = t.floor_area_id
JOIN branches b ON b.id = a.branch_id
JOIN restaurants r ON r.id = b.restaurant_id
JOIN dishes d ON d.id = oi.dish_id
JOIN dish_translations dt ON dt.dish_id = d.id AND dt.locale_code = r.default_locale_code
WHERE o.decision = 'APPROVED' AND o.cancelled_at IS NULL AND oi.voided_at IS NULL AND oi.ready_at IS NULL;
