#!/usr/bin/env bash
source "$(dirname "$0")/../lib.sh"
load_demo_ids
SUFFIX=$RANDOM$RANDOM
EMAIL="guest-$SUFFIX@example.com"
join_at() { as none; req POST /v1/public/sessions/join "{\"qrToken\":\"$1\",\"joinCode\":\"$CODE\",\"deviceUuid\":\"$(uuid)\",\"displayName\":\"$2\"${3:+,$3}}"; GTOKEN=$(jv .token); GID=$(jv .guest.id); }
one() { echo "[{\"dishId\":\"$1\",\"quantity\":${2:-1}}]"; }
order_as() { T="$1"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":$2}"; OID=$(jv .id); IID=$(jv .items[0].id); }
approve() { as waiter; req POST "/v1/orders/$1/approve" >/dev/null; }
pay_json() { echo "{\"billId\":\"$BILL\",\"method\":\"$1\"${2:+,$2}}"; }
pay() { # token key method [extra]
  T="$1"; req POST /v1/guest/payments "$(pay_json "$3" "${4:-}")" -H "Idempotency-Key: $2"; }
bill_row() { # guestName field
  as waiter; req GET "/v1/bills/$BILL"
  printf '%s' "$BODY" | node -e "const b=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(b.guests.find(g=>g.displayName==='$1').$2)"; }

# A private table per run: a previous failed run can never leave this one occupied.
as manager; req GET "/v1/branches/$CLIFTON/floor"; AREA_INDOOR=$(jv .areas[0].id)
req POST "/v1/areas/$AREA_INDOOR/tables" "{\"label\":\"B$SUFFIX\"}"; BT=$(jv .id); req GET "/v1/tables/$BT/qr"; BQR=$(jv .qrToken)
as waiter; req POST "/v1/tables/$BT/sessions"; SESS=$(jv .id); CODE=$(jv .joinCode)
join_at $BQR Ayesha '"allergens":["PEANUT"]'; A="$GTOKEN"; A_ID="$GID"
join_at $BQR Bilal; B="$GTOKEN"; B_ID="$GID"
join_at $BQR Sara;  C="$GTOKEN"; C_ID="$GID"
join_at $BQR Dev;   D="$GTOKEN"
join_at $BQR Eve;   E="$GTOKEN"

section "Opening a bill"
as waiter; req POST "/v1/sessions/$SESS/bills"; expect_status 422 "nothing approved yet: no bill"; expect_code BILL_EMPTY "empty bill"
order_as "$A" "$(one "$DISH_KARAHI")"; O_A="$OID"; I_A="$IID"
order_as "$B" "$(one "$DISH_KABAB")";  O_B="$OID"; I_B="$IID"
order_as "$C" "$(one "$DISH_NAAN" 4)"; O_N="$OID"; I_N="$IID"
order_as "$C" "$(one "$DISH_LEMONADE")"; O_L="$OID"; I_L="$IID"
as waiter; req POST "/v1/sessions/$SESS/bills"; expect_status 422 "pending (unapproved) orders are not billable"
for o in "$O_A" "$O_B" "$O_N" "$O_L"; do approve "$o"; done
as kitchen; req POST "/v1/order-items/$I_A/start" >/dev/null; req POST "/v1/order-items/$I_A/ready" >/dev/null
as kitchen; req POST "/v1/sessions/$SESS/bills"; expect_status 403 "kitchen cannot open bills"
as other;   req POST "/v1/sessions/$SESS/bills"; expect_status 404 "foreign staff"
as waiter;  req POST "/v1/sessions/$SESS/bills"; expect_status 201 "waiter opens the bill"; BILL=$(jv .id)
expect_json .status OPEN "open"; expect_json .lines.length 4 "four lines"; expect_json .taxRateBp 1600 "tax rate copied from the branch"; expect_json .serviceChargeBp 500 "service rate copied"
expect_json .totals.subtotalMinor 324000 "subtotal"; expect_json .totals.serviceMinor 16200 "5% service charge"; expect_json .totals.taxMinor 54432 "16% tax on subtotal plus service"; expect_json .totals.totalMinor 394632 "total"
req POST "/v1/sessions/$SESS/bills"; expect_status 409 "second open bill"; expect_code BILL_ALREADY_OPEN "second open bill"
req GET "/v1/sessions/$SESS"; expect_json 'bills[0].id' "$BILL" "session detail lists its bill, so a screen can find it again"; expect_json 'bills[0].lockedAt' null "not locked yet"
T="$D"; req GET /v1/guest/bills; expect_status 200 "a guest who ordered nothing can still look"; expect_json .bills[0].mine null "...but owes nothing"

section "Splitting: guests claim their items"
T="$A"; req PUT "/v1/guest/bills/$BILL/shares" "{\"claims\":[{\"orderItemId\":\"$I_A\",\"weight\":1},{\"orderItemId\":\"$I_N\",\"weight\":1}]}"; expect_status 200 "Ayesha claims karahi and a share of the naan"
req PUT "/v1/guest/bills/$BILL/shares" "{\"claims\":[{\"orderItemId\":\"$(uuid)\",\"weight\":1}]}"; expect_status 422 "item not on this bill"; expect_code UNKNOWN_REFERENCE "foreign item"
req PUT "/v1/guest/bills/$BILL/shares" "{\"claims\":[{\"orderItemId\":\"$I_A\",\"weight\":0}]}"; expect_status 400 "weight must be positive"
req PUT "/v1/guest/bills/$BILL/shares" "{\"claims\":[{\"orderItemId\":\"$I_A\",\"weight\":1},{\"orderItemId\":\"$I_A\",\"weight\":2}]}"; expect_status 400 "an item can be claimed once"
req PUT "/v1/guest/bills/$(uuid)/shares" '{"claims":[]}'; expect_status 404 "unknown bill"
( status_of PUT "/v1/guest/bills/$BILL/shares" "$B" "{\"claims\":[{\"orderItemId\":\"$I_B\",\"weight\":1},{\"orderItemId\":\"$I_N\",\"weight\":1}]}" > "$RUN_DIR/s1" ) &
( status_of PUT "/v1/guest/bills/$BILL/shares" "$C" "{\"claims\":[{\"orderItemId\":\"$I_L\",\"weight\":1},{\"orderItemId\":\"$I_N\",\"weight\":1}]}" > "$RUN_DIR/s2" ) &
( status_of PUT "/v1/guest/bills/$BILL/shares" "$A" "{\"claims\":[{\"orderItemId\":\"$I_A\",\"weight\":1},{\"orderItemId\":\"$I_N\",\"weight\":1}]}" > "$RUN_DIR/s3" ) & wait
expect_eq "$(cat "$RUN_DIR/s1")$(cat "$RUN_DIR/s2")$(cat "$RUN_DIR/s3")" 200200200 "three guests edit their shares at the same moment: all succeed"
T="$A"; req GET /v1/guest/bills; expect_json .bills[0].mine.dueMinor 200970 "Ayesha: karahi + a third of the naan + service + tax"
expect_json .bills[0].mine.subtotalMinor 165000 "Ayesha subtotal"
as waiter; req GET "/v1/bills/$BILL"; sum=$(printf '%s' "$BODY" | node -e "const b=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(b.guests.map(g=>g.dueMinor).join('+')+'='+b.guests.reduce((s,g)=>s+g.dueMinor,0))")
expect_eq "$sum" "200970+132762+60900=394632" "dues are Rs 2009.70 + 1327.62 + 609.00 and add up to the total exactly"

section "Paying before the bill is locked"
pay "$A" "$(uuid)" CASH; expect_status 409 "payment before lock"; expect_code BILL_NOT_LOCKED "payment before lock"
as waiter; req POST "/v1/bills/$BILL/lock"; expect_status 200 "waiter locks the bill"; expect_json .status LOCKED "locked"
req POST "/v1/bills/$BILL/lock"; expect_status 409 "lock twice"; expect_code BILL_LOCKED "lock twice"
T="$A"; req PUT "/v1/guest/bills/$BILL/shares" '{"claims":[]}'; expect_status 409 "claims are frozen once locked"
as waiter; req POST "/v1/order-items/$I_N/void" '{"reason":"Guest changed their mind"}' ; as manager; req POST "/v1/order-items/$I_N/void" '{"reason":"Guest changed their mind"}'; expect_status 409 "a billed item cannot be voided after lock"; expect_code BILL_LOCKED "void after lock"

section "Payment validation"
T="$D"; req POST /v1/guest/payments "$(pay_json CASH)"; expect_status 400 "Idempotency-Key header is required"
req POST /v1/guest/payments "$(pay_json CASH)" -H "Idempotency-Key: not-a-uuid"; expect_status 400 "Idempotency-Key must be a UUID"
pay "$D" "$(uuid)" CASH '"cardToken":"tok_success"'; expect_status 400 "cash must not carry a card token"
pay "$D" "$(uuid)" CARD; expect_status 400 "card needs a token"
pay "$D" "$(uuid)" BANK_TRANSFER; expect_status 400 "bank transfer needs a reference"
pay "$D" "$(uuid)" CASH '"amountMinor":0'; expect_status 400 "zero amount"
pay "$D" "$(uuid)" CASH '"amountMinor":12.5'; expect_status 400 "fractional amount"
pay "$D" "$(uuid)" CASH '"tipMinor":-1'; expect_status 400 "negative tip"
pay "$E" "$(uuid)" CASH '"status":"CONFIRMED"'; expect_status 400 "clients cannot set the status"
T="$E"; req POST /v1/guest/payments "{\"billId\":\"$(uuid)\",\"method\":\"CASH\"}" -H "Idempotency-Key: $(uuid)"; expect_status 404 "unknown bill"
T="$E"; pay "$E" "$(uuid)" CASH; expect_status 422 "a guest with nothing due cannot pay"; expect_code AMOUNT_EXCEEDS_DUE "nothing due"

section "Paying: idempotency and amounts"
KA=$(uuid)
pay "$A" "$KA" CASH '"tipMinor":5000'; expect_status 201 "Ayesha pays her whole share in cash"; PAY_A=$(jv .id); expect_json .amountMinor 200970 "amount defaults to what she owes"; expect_json .state PENDING "cash waits for staff"
pay "$A" "$KA" CASH '"tipMinor":5000'; expect_status 200 "same key again: replay"; expect_header idempotent-replayed true "replay flagged"; expect_json .id "$PAY_A" "the first payment is returned"
pay "$B" "$KA" CASH; expect_status 409 "another guest cannot reuse the key"
pay "$A" "$(uuid)" CASH; expect_status 422 "she cannot pay twice (pending counts)"; expect_code AMOUNT_EXCEEDS_DUE "double pay"
result=$(T="$A" parallel 5 POST /v1/guest/payments "$(pay_json CASH)" -H "Idempotency-Key: $KA"); echo "         replay storm: $result"; [[ "$result" == "5x200 " ]] && pass "five more concurrent replays: all return the original" || fail "replay storm" "$result"
pay "$B" "$(uuid)" CARD '"cardToken":"tok_unknown"'; expect_status 422 "unknown sandbox token (amount is checked first, so a gateway is never called speculatively)"; expect_code PAYMENT_METHOD_INVALID "unknown token"
pay "$B" "$(uuid)" CARD '"cardToken":"tok_decline"'; expect_status 201 "declined card is recorded"; expect_json .state FAILED "failed"; expect_json .failureReason card_declined "reason kept"
pay "$B" "$(uuid)" CARD '"amountMinor":999999,"cardToken":"tok_success"'; expect_status 422 "more than owed"; expect_json '[0].outstandingMinor' 132762 "error tells how much is outstanding"
pay "$B" "$(uuid)" CARD '"cardToken":"tok_success"'; expect_status 201 "retry with a good card"; expect_json .state CONFIRMED "card settles at once"; expect_json_match .providerReference '^sandbox_' "provider reference"
pay "$B" "$(uuid)" CARD '"cardToken":"tok_success"'; expect_status 422 "fully paid already"

section "The double-spend race: five simultaneous partial payments against a balance that fits only two"
for i in 1 2 3 4 5; do ( curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/v1/guest/payments" -H "Authorization: Bearer $C" -H "Idempotency-Key: $(uuid)" -H 'Content-Type: application/json' -d "$(pay_json CASH '"amountMinor":30000')" > "$RUN_DIR/r$i" ) & done; wait
race=$(for i in 1 2 3 4 5; do cat "$RUN_DIR/r$i"; echo; done | sort | uniq -c | awk '{printf "%sx%s ", $1, $2}'); echo "         outcomes: $race"
c_pending=$(bill_row Sara pendingMinor); echo "         Sara pending total: $c_pending (due 60900)"
[ "$c_pending" -le 60900 ] && pass "pending payments never exceed what is due" || fail "overspend" "$c_pending"

section "Staff confirm or reject cash"
as waiter; req GET "/v1/bills/$BILL"; expect_status 200 "waiter reads the bill"; expect_json .status LOCKED "not paid yet"
as kitchen; req POST "/v1/payments/$PAY_A/confirm"; expect_status 403 "kitchen cannot confirm"
as other;   req POST "/v1/payments/$PAY_A/confirm"; expect_status 404 "foreign staff"
as waiter;  req POST "/v1/payments/$PAY_A/confirm"; expect_status 200 "waiter confirms the cash"; expect_json .state CONFIRMED "confirmed"
req POST "/v1/payments/$PAY_A/confirm"; expect_status 409 "confirm twice"; expect_code PAYMENT_NOT_PENDING "confirm twice"
req POST "/v1/payments/$PAY_A/fail" '{"reason":"changed"}'; expect_status 409 "cannot reject a confirmed payment"
req POST "/v1/sessions/$SESS/close"; expect_status 409 "table cannot close while Sara's cash is unconfirmed"
req GET "/v1/bills/$BILL"; C_PAYS=$(printf '%s' "$BODY" | node -e "const b=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(b.payments.filter(p=>p.guestId==='$C_ID'&&p.state==='PENDING').map(p=>p.id).join(' '))")
for p in $C_PAYS; do req POST "/v1/payments/$p/fail" '{"reason":"cash never arrived"}'; done; expect_json .state FAILED "rejected cash becomes FAILED"
expect_eq "$(bill_row Sara outstandingMinor)" 60900 "Sara owes the full amount again"
T="$C"; req POST /v1/guest/payments "$(pay_json CARD '"cardToken":"tok_success"')" -H "Idempotency-Key: $(uuid)"; expect_status 201 "Sara pays by card"; expect_json .amountMinor 60900 "exact remaining share"
as waiter; req GET "/v1/bills/$BILL"; expect_json .status PAID "everyone paid: the bill is PAID"; expect_json .paidMinor 394632 "paid equals total"; expect_json .outstandingMinor 0 "nothing outstanding"; expect_json .tipsMinor 5000 "tip tracked separately"

section "Receipt by email (queued, sent through SMTP to Mailpit)"
T="$A"; req POST /v1/guest/receipts "{\"billId\":\"$BILL\",\"email\":\"$EMAIL\"}"; expect_status 202 "receipt requested"; expect_json .status QUEUED "queued"
req POST /v1/guest/receipts "{\"billId\":\"$BILL\",\"email\":\"not-an-email\"}"; expect_status 400 "bad address"
T="$A"; req POST /v1/guest/receipts "{\"billId\":\"$(uuid)\",\"email\":\"$EMAIL\"}"; expect_status 404 "unknown bill"
found=""; for i in $(seq 1 20); do
  found=$(curl -s http://localhost:8025/api/v1/messages | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8'));const x=(m.messages||[]).find(s=>s.To.some(t=>t.Address==='$EMAIL'));console.log(x?x.ID:'')")
  [ -n "$found" ] && break; sleep 0.5; done
if [ -n "$found" ]; then
  text=$(curl -s "http://localhost:8025/api/v1/message/$found" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).Text)")
  [[ "$text" == *"TOTAL"* && "$text" == *"3,946.32"* && "$text" == *"Chicken Karahi"* ]] && pass "email arrived with the lines and the total Rs 3,946.32" || fail "receipt content" "$text"
else fail "receipt email" "no message for $EMAIL in Mailpit"; fi
T="$A"; req POST /v1/guest/receipts "{\"billId\":\"$BILL\",\"email\":\"$EMAIL\"}"; expect_json .status SENT "asking again does not send a second email"

section "Reviews"
T="$D"; req POST /v1/guest/reviews '{"rating":5}'; expect_status 409 "no review before paying (session open)"
T="$A"; req POST /v1/guest/reviews '{"rating":6}'; expect_status 400 "rating above 5"
req POST /v1/guest/reviews '{"rating":0}'; expect_status 400 "rating below 1"
req POST /v1/guest/reviews '{"rating":5,"comment":"Wonderful karahi"}'; expect_status 201 "review after paying"; expect_json .rating 5 "saved"
req POST /v1/guest/reviews '{"rating":4}'; expect_status 409 "one review per guest"

section "Closing and tidying up"
as waiter; req POST "/v1/sessions/$SESS/close"; expect_status 200 "table closes once every payment is settled"
T="$A"; req GET /v1/guest/bills; expect_status 200 "the guest can still read the closed bill"; expect_json .bills[0].status PAID "PAID"
req POST /v1/guest/payments "$(pay_json CASH)" -H "Idempotency-Key: $(uuid)"; expect_status 409 "no payments on a closed session"; expect_code SESSION_CLOSED "closed"
as manager; req GET "/v1/restaurants/$RESTAURANT/audit?entityType=payment&limit=10"; expect_body_has payment.confirm "confirmations audited"; expect_body_has payment.fail "rejections audited"
req DELETE "/v1/tables/$BT"; expect_status 200 "throwaway table archived"

summary
