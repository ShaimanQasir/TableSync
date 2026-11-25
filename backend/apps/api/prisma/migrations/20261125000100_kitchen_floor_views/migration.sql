-- The floor view needs the branch id for realtime rooms; the kitchen view must also list READY (not yet served)
-- items so waiters see what to collect. Views are replaced, never edited in place.
DROP VIEW v_kds_open_items;
DROP VIEW v_table_status;
DROP INDEX ix_items_open;
CREATE INDEX ix_items_open ON "order_items" (order_id) WHERE served_at IS NULL AND voided_at IS NULL;

CREATE VIEW v_table_status AS
SELECT t.id AS dining_table_id,
       t.floor_area_id,
       fa.branch_id,
       s.id AS session_id,
       CASE
         WHEN s.id IS NULL                   THEN 'FREE'
         WHEN COALESCE(c.bill_call, false)   THEN 'BILL_REQUESTED'
         WHEN COALESCE(p.has_open, false)    THEN 'PAYING'
         WHEN COALESCE(c.other_call, false)  THEN 'NEEDS_HELP'
         WHEN COALESCE(i.has_ready, false)   THEN 'FOOD_READY'
         WHEN COALESCE(i.has_pending, false) THEN 'ORDERED'
         ELSE 'SEATED'
       END AS status
FROM dining_tables t
JOIN floor_areas fa ON fa.id = t.floor_area_id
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

CREATE VIEW v_kds_open_items AS
SELECT oi.id AS order_item_id, o.id AS order_id, b.id AS branch_id,
       d.id AS dish_id, d.station_id, d.prep_minutes, dt.name AS dish_name,
       oi.quantity, oi.note, oi.started_at, oi.ready_at, o.note AS order_note, o.submitted_at,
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
WHERE o.decision = 'APPROVED' AND o.cancelled_at IS NULL AND oi.voided_at IS NULL AND oi.served_at IS NULL;
