-- Scanning a table's QR code is enough to start ordering: no waiter has to open the table and no code is typed.
-- A branch that wants the waiter's 6-character code again can switch it back on (Tables & QR page, or PATCH /v1/branches/:id).
ALTER TABLE branches ALTER COLUMN self_open_sessions SET DEFAULT true;
UPDATE branches SET self_open_sessions = true;
