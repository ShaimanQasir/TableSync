-- Items of a table whose session is closed (the party left) must not linger on the kitchen board.
CREATE OR REPLACE VIEW v_kds_open_items AS
SELECT oi.id AS order_item_id, o.id AS order_id, b.id AS branch_id,
       d.id AS dish_id, d.station_id, d.prep_minutes, dt.name AS dish_name,
       oi.quantity, oi.note, oi.started_at, oi.ready_at, o.note AS order_note, o.submitted_at,
       t.label AS table_label, g.id AS guest_id, g.display_name AS guest_name
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
JOIN guests g ON g.id = o.guest_id
JOIN table_sessions s ON s.id = g.session_id AND s.closed_at IS NULL
JOIN dining_tables t ON t.id = s.dining_table_id
JOIN floor_areas a ON a.id = t.floor_area_id
JOIN branches b ON b.id = a.branch_id
JOIN restaurants r ON r.id = b.restaurant_id
JOIN dishes d ON d.id = oi.dish_id
JOIN dish_translations dt ON dt.dish_id = d.id AND dt.locale_code = r.default_locale_code
WHERE o.decision = 'APPROVED' AND o.cancelled_at IS NULL AND oi.voided_at IS NULL AND oi.served_at IS NULL;
