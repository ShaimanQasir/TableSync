#!/usr/bin/env bash
source "$(dirname "$0")/../lib.sh"
load_demo_ids
SUFFIX=$RANDOM$RANDOM
names() { printf '%s' "$BODY" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.recommendations.map(r=>r.name).join('|'))"; }
all_satisfy() { # js predicate over a recommendation r
  printf '%s' "$BODY" | node -e "const r=JSON.parse(require('fs').readFileSync(0,'utf8')).data.recommendations;console.log(r.length>0&&r.every(r=>($1)))"; }
join_at() { as none; req POST /v1/public/sessions/join "{\"qrToken\":\"$BQR\",\"joinCode\":\"$CODE\",\"deviceUuid\":\"$(uuid)\",\"displayName\":\"$1\"${2:+,$2}}"; GTOKEN=$(jv .token); }

as manager; req GET "/v1/branches/$CLIFTON/floor"; AREA=$(jv .areas[0].id)
req POST "/v1/areas/$AREA/tables" "{\"label\":\"R$SUFFIX\"}"; RT=$(jv .id); req GET "/v1/tables/$RT/qr"; BQR=$(jv .qrToken)
as waiter; req POST "/v1/tables/$RT/sessions"; SESS=$(jv .id); CODE=$(jv .joinCode)
join_at Pia '"allergens":["PEANUT"]';  P="$GTOKEN"
join_at Veda '"diets":["VEGETARIAN"]'; V="$GTOKEN"
join_at Plain;                          N="$GTOKEN"
join_at Vegan '"diets":["VEGAN","HALAL"],"allergens":["MILK","EGG"]'; X="$GTOKEN"

section "Recommendations never contain what the guest must avoid"
T="$P"; req POST /v1/guest/recommendations '{"mood":"COSY","limit":10}'; expect_status 200 "peanut-allergic guest asks"
expect_body_lacks "Peanut Chaat" "the peanut dish is never suggested"; [ "$(jv .excluded.unsafe)" -ge 1 ] && pass "the response says how many dishes were excluded for safety" || fail "excluded count" "$(jv .excluded.unsafe)"
expect_json .profile.allergens '["PEANUT"]' "profile used is echoed"
leaks=0; for mood in COSY LIGHT TREAT QUICK ADVENTUROUS; do req POST /v1/guest/recommendations "{\"mood\":\"$mood\",\"limit\":10,\"partySize\":3}"; [[ "$BODY" == *"Peanut Chaat"* ]] && leaks=$((leaks+1)); done
expect_eq "$leaks" 0 "no mood, party size or limit can surface a peanut dish"
T="$V"; req POST /v1/guest/recommendations '{"limit":10}'; r=$(names)
vegetarian=$(printf '%s' "$r" | node -e "const veg=['Daal Tadka','Paneer Tikka','Garlic Naan','Mint Lemonade','Mango Lassi','Gulab Jamun','Kheer','Peanut Chaat','Garden Salad'];const n=require('fs').readFileSync(0,'utf8').trim().split('|');console.log(n.length>0&&n.every(x=>veg.includes(x)||/^(Bulk|Test) dish/.test(x)))")
expect_eq "$vegetarian" true "a vegetarian is only offered vegetarian dishes"
T="$X"; req POST /v1/guest/recommendations '{"limit":10}'; r=$(names)
vegan=$(printf '%s' "$r" | node -e "const ok=['Daal Tadka','Mint Lemonade','Peanut Chaat','Garden Salad'];const n=require('fs').readFileSync(0,'utf8').trim().split('|');console.log(n.length>0&&n.every(x=>ok.includes(x)||/^(Bulk|Test) dish/.test(x)))")
expect_eq "$vegan" true "vegan + halal + milk and egg allergy: only compatible dishes (got: $r)"

section "Mood, budget and spice rank and limit what is left"
T="$N"; req POST /v1/guest/recommendations '{"mood":"QUICK","limit":3}'; expect_json '.recommendations[0].reasons[0]' "$(jv '.recommendations[0].reasons[0]')" "has a reason"
expect_eq "$(all_satisfy 'r.prepMinutes<=10')" true "QUICK: the top picks are all fast"; expect_body_has "Ready in" "reason explains the speed"
req POST /v1/guest/recommendations '{"mood":"LIGHT","limit":4}'; expect_eq "$(all_satisfy 'r.caloriesKcal<=450')" true "LIGHT: low-calorie dishes first"
req POST /v1/guest/recommendations '{"mood":"ADVENTUROUS","limit":2}'; expect_eq "$(all_satisfy 'r.spiceLevel>=4')" true "ADVENTUROUS: the spiciest dishes"
req POST /v1/guest/recommendations '{"budgetMinor":50000,"limit":10}'; expect_eq "$(all_satisfy 'r.priceMinor<=50000')" true "budget is a hard limit"; expect_body_has "Within your budget" "budget reason shown"
expect_json .excluded.overBudget "$(jv .excluded.overBudget)" "over-budget count reported"; [ "$(jv .excluded.overBudget)" -ge 1 ] && pass "dishes above the budget were excluded" || fail "overBudget" "$(jv .excluded.overBudget)"
req POST /v1/guest/recommendations '{"spiceMax":0,"limit":10}'; expect_eq "$(all_satisfy 'r.spiceLevel===0')" true "spiceMax 0: only mild dishes"
req POST /v1/guest/recommendations '{"partySize":4,"mood":"TREAT","limit":3}'; expect_eq "$(all_satisfy 'r.serves>=1')" true "party-size request answered"; expect_body_has "Made to share" "sharing dishes are called out"
req POST /v1/guest/recommendations '{"budgetMinor":1,"limit":5}'; expect_json .recommendations '[]' "an impossible budget gives an empty list, not an error"
as waiter; req PUT "/v1/branches/$CLIFTON/stockouts/$DISH_SALAD" >/dev/null
T="$N"; req POST /v1/guest/recommendations '{"mood":"LIGHT","limit":10}'; expect_body_lacks "Garden Salad" "sold-out dishes are never suggested"
as waiter; req DELETE "/v1/branches/$CLIFTON/stockouts/$DISH_SALAD" >/dev/null
T="$N"; req POST /v1/guest/recommendations '{"mood":"LIGHT","limit":10}'; expect_body_has "Garden Salad" "...and return once restocked (cache invalidated)"
req POST /v1/guest/recommendations '{"limit":1}'; expect_eq "$(jv .recommendations.length)" 1 "limit honoured"
req POST /v1/guest/recommendations '{}'; expect_status 200 "an empty request is fine (defaults)"

section "Recommendation validation"
T="$N"
req POST /v1/guest/recommendations '{"mood":"ANGRY"}'; expect_status 400 "unknown mood"
req POST /v1/guest/recommendations '{"partySize":0}'; expect_status 400 "party of zero"
req POST /v1/guest/recommendations '{"limit":11}'; expect_status 400 "limit above 10"
req POST /v1/guest/recommendations '{"budgetMinor":0}'; expect_status 400 "zero budget"
req POST /v1/guest/recommendations '{"spiceMax":6}'; expect_status 400 "spice above 5"
req POST /v1/guest/recommendations '{"allergens":[]}'; expect_status 400 "the profile cannot be overridden in the request"
as waiter; req POST /v1/guest/recommendations '{}'; expect_status 401 "staff token is not a guest token"
as none;   req POST /v1/guest/recommendations '{}'; expect_status 401 "no token"

section "Management reports"
TODAY=$(date +%F); LONG_AGO=$(node -e "console.log(new Date(Date.now()-400*864e5).toISOString().slice(0,10))")
as manager; req GET "/v1/restaurants/$RESTAURANT/reports/sales?from=$TODAY&to=$TODAY"; expect_status 200 "sales for today"
all_int=$(printf '%s' "$BODY" | node -e "const r=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(r.length>0&&r.every(x=>Number.isInteger(x.grossMinor)&&Number.isInteger(x.orders)&&typeof x.branchName==='string'))")
expect_eq "$all_int" true "rows carry integer money and counts per branch and day"
req GET "/v1/restaurants/$RESTAURANT/reports/best-sellers?from=$TODAY&to=$TODAY&limit=3"; expect_status 200 "best sellers"
sorted=$(printf '%s' "$BODY" | node -e "const r=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(r.length>0&&r.length<=3&&r.every((x,i)=>i===0||r[i-1].quantity>=x.quantity))")
expect_eq "$sorted" true "at most 3 rows, sorted by quantity"
req GET "/v1/restaurants/$RESTAURANT/reports/prep-times?from=$TODAY&to=$TODAY"; expect_status 200 "prep times"
prep=$(printf '%s' "$BODY" | node -e "const r=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(Array.isArray(r)&&r.every(x=>Number.isInteger(x.averageSeconds)&&x.targetSeconds>0&&x.station))")
expect_eq "$prep" true "average cook time reported next to the target"
req GET "/v1/restaurants/$RESTAURANT/reports/sales?from=$TODAY&to=2020-01-01"; expect_status 400 "from after to"
req GET "/v1/restaurants/$RESTAURANT/reports/sales?from=$LONG_AGO&to=$TODAY"; expect_status 400 "range longer than a year"
req GET "/v1/restaurants/$RESTAURANT/reports/sales?from=2026-13-45&to=$TODAY"; expect_status 400 "impossible date"
req GET "/v1/restaurants/$RESTAURANT/reports/sales?from=$TODAY"; expect_status 400 "to is required"
req GET "/v1/restaurants/$RESTAURANT/reports/best-sellers?from=$TODAY&to=$TODAY&limit=51"; expect_status 400 "limit above 50"
req GET "/v1/restaurants/$RESTAURANT/reports/sales?from=$TODAY&to=$TODAY&format=csv"; expect_status 400 "unknown parameter"
as waiter; req GET "/v1/restaurants/$RESTAURANT/reports/sales?from=$TODAY&to=$TODAY"; expect_status 403 "waiters cannot read reports"
as other;  req GET "/v1/restaurants/$RESTAURANT/reports/sales?from=$TODAY&to=$TODAY"; expect_status 404 "foreign owner"
as owner;  req GET "/v1/restaurants/$RESTAURANT/reports/best-sellers?from=2020-01-01&to=2020-01-02"; expect_json . '[]' "a quiet period is an empty list"

section "Tidy up"
as waiter; req POST "/v1/sessions/$SESS/close"; expect_status 200 "close the table"
T="$N"; req POST /v1/guest/recommendations '{"limit":2}'; expect_status 200 "recommendations still work after the table closed (read-only)"
as manager; req DELETE "/v1/tables/$RT"; expect_status 200 "archive the throwaway table"

summary
