-- CreateIndex
CREATE INDEX "ix_stockouts_dish" ON "branch_dish_stockouts"("dish_id");

-- CreateIndex
CREATE INDEX "ix_dishes_station" ON "dishes"("station_id");

-- CreateIndex
CREATE INDEX "ix_omissions_ingredient" ON "order_item_omissions"("ingredient_id");

-- CreateIndex
CREATE INDEX "ix_payments_guest" ON "payments"("guest_id");

-- Free text is limited in the database as well as in the API: a second line of defence against oversized or empty values.
ALTER TABLE "restaurants" ADD CONSTRAINT ck_restaurants_text
  CHECK (char_length(name) BETWEEN 1 AND 120 AND char_length(slug) <= 60 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "branches" ADD CONSTRAINT ck_branches_text CHECK (char_length(name) BETWEEN 1 AND 120);
ALTER TABLE "users" ADD CONSTRAINT ck_users_text CHECK (char_length(full_name) BETWEEN 1 AND 120);
ALTER TABLE "auth_refresh_tokens" ADD CONSTRAINT ck_refresh_user_agent CHECK (user_agent IS NULL OR char_length(user_agent) <= 512);
ALTER TABLE "floor_areas" ADD CONSTRAINT ck_areas_text CHECK (char_length(name) BETWEEN 1 AND 120);
ALTER TABLE "dining_tables" ADD CONSTRAINT ck_tables_text CHECK (char_length(label) BETWEEN 1 AND 20 AND char_length(qr_token) BETWEEN 8 AND 64);
ALTER TABLE "guests" ADD CONSTRAINT ck_guests_text CHECK (char_length(display_name) BETWEEN 1 AND 40);
ALTER TABLE "stations" ADD CONSTRAINT ck_stations_text CHECK (char_length(name) BETWEEN 1 AND 120);
ALTER TABLE "menu_category_translations" ADD CONSTRAINT ck_category_text CHECK (char_length(name) BETWEEN 1 AND 120);
ALTER TABLE "ingredient_translations" ADD CONSTRAINT ck_ingredient_text CHECK (char_length(name) BETWEEN 1 AND 120);
ALTER TABLE "dish_translations" ADD CONSTRAINT ck_dish_text
  CHECK (char_length(name) BETWEEN 1 AND 120 AND (description IS NULL OR char_length(description) BETWEEN 1 AND 500));
ALTER TABLE "dishes" ADD CONSTRAINT ck_dishes_image CHECK (image_path IS NULL OR char_length(image_path) <= 500);
ALTER TABLE "recipe_steps" ADD CONSTRAINT ck_recipe_text CHECK (char_length(instruction) BETWEEN 3 AND 500);
ALTER TABLE "orders" ADD CONSTRAINT ck_orders_text
  CHECK ((note IS NULL OR char_length(note) <= 300) AND (rejection_reason IS NULL OR char_length(rejection_reason) <= 300));
ALTER TABLE "order_items" ADD CONSTRAINT ck_items_text
  CHECK ((note IS NULL OR char_length(note) <= 300) AND (void_reason IS NULL OR char_length(void_reason) <= 300));
ALTER TABLE "staff_calls" ADD CONSTRAINT ck_calls_text CHECK (note IS NULL OR char_length(note) <= 300);
ALTER TABLE "payments" ADD CONSTRAINT ck_payments_text
  CHECK ((failure_reason IS NULL OR char_length(failure_reason) <= 200) AND (provider_reference IS NULL OR char_length(provider_reference) <= 100));
ALTER TABLE "receipt_deliveries" ADD CONSTRAINT ck_receipts_email CHECK (char_length(email) <= 254 AND email = lower(email));
ALTER TABLE "audit_logs" ADD CONSTRAINT ck_audit_text CHECK (char_length(action) <= 60 AND char_length(entity_type) <= 40);
