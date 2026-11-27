#!/usr/bin/env bash
source "$(dirname "$0")/../lib.sh"
load_demo_ids
SUFFIX=$RANDOM$RANDOM
MENU="/v1/public/menu/demo-cafe?branchId=$CLIFTON"
dish_json() { # categoryId stationId ingredientId name
  echo "{\"categoryId\":\"$1\",\"stationId\":\"$2\",\"priceMinor\":50000,\"spiceLevel\":1,\"serves\":1,\"caloriesKcal\":300,\"prepMinutes\":8,\"translations\":[{\"locale\":\"en\",\"name\":\"$4\"},{\"locale\":\"ur\",\"name\":\"ٹیسٹ\"}],\"ingredients\":[{\"ingredientId\":\"$3\",\"quantity\":120,\"unitCode\":\"g\",\"isRemovable\":true}]}"
}

section "Reference data (cached in Redis, validated by ETag)"
as none; req GET /v1/reference; expect_status 200 "public reference list"; expect_body_has PEANUT "allergens present"; expect_body_has VEGAN "diets present"
ETAG=$(header etag); req GET /v1/reference "" -H "If-None-Match: $ETAG"; expect_status 304 "conditional GET returns 304"
req GET /v1/reference; expect_json .currencies[0].code PKR "currencies"; expect_json '.locales[1].isRtl' true "Urdu is right-to-left"; expect_eq "$(header x-db-queries)" 0 "served from Redis (0 queries)"

section "Public menu: the customer view"
req GET "$MENU"; expect_status 200 "menu loads"; expect_json .restaurant.slug demo-cafe "restaurant"; expect_json .locale en "default language"
expect_json .categories.length 5 "five categories"; COLD_QUERIES=$(header x-db-queries); echo "         cold build used $COLD_QUERIES queries"
MENU_BODY="$BODY"
expect_body_lacks '"steps"' "customer view has no recipe steps"; expect_body_lacks '"quantity"' "customer view has no ingredient quantities"
karahi=$(printf '%s' "$BODY" | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8')).data;const d=m.categories.flatMap(c=>c.dishes).find(x=>x.name==='Chicken Karahi');console.log(JSON.stringify({a:d.allergens.map(x=>x.code),dc:d.dietConflicts.map(x=>x.code),s:d.suitableDiets,ing:d.ingredients.length,av:d.available}))")
expect_eq "$karahi" '{"a":["MILK"],"dc":["VEGAN","VEGETARIAN"],"s":["HALAL"],"ing":6,"av":true}' "karahi: allergen derived from ghee, halal only, six ingredients"
peanut=$(printf '%s' "$BODY" | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8')).data;const d=m.categories.flatMap(c=>c.dishes).find(x=>x.name==='Peanut Chaat');console.log(JSON.stringify(d.allergens))")
expect_eq "$peanut" '[{"code":"PEANUT","avoidable":false}]' "peanut chaat carries PEANUT (not avoidable)"
kabab=$(printf '%s' "$BODY" | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8')).data;const d=m.categories.flatMap(c=>c.dishes).find(x=>x.name==='Seekh Kabab');console.log(JSON.stringify(d.allergens))")
expect_eq "$kabab" '[{"code":"SESAME","avoidable":true}]' "sesame on the kabab can be removed (avoidable)"
req GET "$MENU"; expect_eq "$(header x-db-queries)" 0 "repeat request: slug and menu both served from Redis (0 queries)"
expect_header cache-control "public, max-age=0" "phones check for changes every time"; ETAG=$(header etag)
req GET "$MENU" "" -H "If-None-Match: $ETAG"; expect_status 304 "phones revalidate with ETag"
req GET "$MENU&locale=ur"; expect_status 200 "Urdu menu"; expect_json .locale ur "locale"; expect_body_has "چکن کڑاہی" "Urdu dish name"
req GET "$MENU&locale=fr"; expect_json .locale en "unsupported language falls back to the default"
req GET "/v1/public/menu/demo-cafe"; expect_status 400 "branchId is required"
req GET "/v1/public/menu/no-such-place?branchId=$CLIFTON"; expect_status 404 "unknown restaurant"
as other; OTHER_BRANCH=$(jv_of "$(curl -s "$BASE/v1/auth/me" -H "Authorization: Bearer $T")" .memberships[0].restaurant.id)
req GET "/v1/public/menu/demo-cafe?branchId=$OTHER_BRANCH"; expect_status 404 "a branch of another restaurant is not served"
req GET "$MENU&locale=XX"; expect_status 400 "malformed locale"

section "Stockouts (86): per-branch and instant"
as waiter; req PUT "/v1/branches/$CLIFTON/stockouts/$DISH_KARAHI"; expect_status 200 "waiter marks karahi sold out"
as none; req GET "$MENU"; k=$(printf '%s' "$BODY" | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(m.categories.flatMap(c=>c.dishes).find(x=>x.name==='Chicken Karahi').available)"); expect_eq "$k" false "menu shows karahi unavailable at once (cache invalidated)"
req GET "/v1/public/menu/demo-cafe?branchId=$EXPRESS"; k=$(printf '%s' "$BODY" | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(m.categories.flatMap(c=>c.dishes).find(x=>x.name==='Chicken Karahi').available)"); expect_eq "$k" true "other branch unaffected"
as waiter; req PUT "/v1/branches/$CLIFTON/stockouts/$DISH_KARAHI"; expect_status 200 "marking twice is idempotent"
req GET "/v1/branches/$CLIFTON/stockouts"; expect_status 200 "list stockouts"; expect_body_has "$DISH_KARAHI" "listed"
req DELETE "/v1/branches/$CLIFTON/stockouts/$DISH_KARAHI"; expect_status 200 "restock"
as other; req PUT "/v1/branches/$CLIFTON/stockouts/$DISH_KARAHI"; expect_status 404 "foreign staff cannot touch stockouts"
as manager; req PUT "/v1/branches/$EXPRESS/stockouts/$(uuid)"; expect_status 404 "unknown dish"

section "RBAC on the back office"
as waiter;  req POST "/v1/restaurants/$RESTAURANT/stations" '{"name":"Nope"}'; expect_status 403 "waiter cannot create stations"
as kitchen; req GET "/v1/restaurants/$RESTAURANT/dishes"; expect_status 403 "kitchen cannot list the admin dish list"
as other;   req GET "/v1/dishes/$DISH_KARAHI"; expect_status 404 "foreign owner cannot read a dish"
as other;   req PATCH "/v1/dishes/$DISH_KARAHI" '{"priceMinor":1}'; expect_status 404 "foreign owner cannot edit a dish"

section "Menu administration: allergens are derived, never typed"
as manager
req POST "/v1/restaurants/$RESTAURANT/ingredients" "{\"translations\":[{\"locale\":\"en\",\"name\":\"Test oil $SUFFIX\"},{\"locale\":\"ur\",\"name\":\"تیل\"}],\"allergens\":[\"PEANUT\"],\"dietConflicts\":[]}"
expect_status 201 "create an ingredient with a peanut allergen"; ING=$(jv .id)
req POST "/v1/restaurants/$RESTAURANT/ingredients" '{"translations":[{"locale":"ur","name":"x"}]}'; expect_status 422 "default-language translation is required"
req POST "/v1/restaurants/$RESTAURANT/ingredients" '{"translations":[{"locale":"en","name":"x"}],"allergens":["UNICORN"]}'; expect_status 422 "unknown allergen code"
req POST "/v1/restaurants/$RESTAURANT/ingredients" '{"translations":[{"locale":"zz","name":"x"}]}'; expect_status 422 "unknown locale"
req GET "/v1/restaurants/$RESTAURANT/categories"; CAT=$(jv '[0].id'); req GET "/v1/restaurants/$RESTAURANT/stations"; STA=$(jv '[0].id')
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(dish_json "$CAT" "$STA" "$ING" "Test dish $SUFFIX")"; expect_status 201 "create a dish"; NEWDISH=$(jv .id); V1=$(jv .version)
expect_json '.allergens[0].code' PEANUT "dish allergen derived from its ingredient"; expect_json .version 1 "starts at version 1"
as none; req GET "$MENU"; expect_body_has "Test dish $SUFFIX" "new dish is on the guest menu immediately"
as manager; req PATCH "/v1/ingredients/$ING" '{"allergens":[]}'; expect_status 200 "remove the allergen from the ingredient"
req GET "/v1/dishes/$NEWDISH"; expect_json .allergens '[]' "dish allergens follow the ingredient"
as none; req GET "$MENU"; peanutless=$(printf '%s' "$BODY" | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(JSON.stringify(m.categories.flatMap(c=>c.dishes).find(x=>x.name==='Test dish $SUFFIX').allergens))"); expect_eq "$peanutless" "[]" "guest menu follows the change at once"

section "Dish validation"
as manager
bad() { echo "$(dish_json "$CAT" "$STA" "$ING" "Bad")" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));Object.assign(d,$1);console.log(JSON.stringify(d))"; }
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad '{priceMinor:-5}')"; expect_status 400 "negative price"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad '{priceMinor:12.5}')"; expect_status 400 "fractional price"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad '{spiceLevel:6}')"; expect_status 400 "spice above 5"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad '{translations:[]}')"; expect_status 400 "no translations"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad '{translations:[{locale:"ur",name:"x"}]}')"; expect_status 422 "missing default-language translation"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad "{ingredients:[]}")"; expect_status 400 "no ingredients"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad "{ingredients:[{ingredientId:'$ING',quantity:1,unitCode:'g'},{ingredientId:'$ING',quantity:2,unitCode:'g'}]}")"; expect_status 400 "duplicate ingredient"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad "{ingredients:[{ingredientId:'$ING',quantity:0,unitCode:'g'}]}")"; expect_status 400 "zero quantity"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad "{ingredients:[{ingredientId:'$ING',quantity:1,unitCode:'parsec'}]}")"; expect_status 422 "unknown unit"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad "{categoryId:'$(uuid)'}")"; expect_status 422 "unknown category"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(bad '{extra:true}')"; expect_status 400 "unknown field"
as other; OT_ING=$(node -e "")
as other; OTHER_R=$(jv_of "$(curl -s "$BASE/v1/auth/me" -H "Authorization: Bearer $T")" .memberships[0].restaurant.id)
req GET "/v1/restaurants/$OTHER_R/categories"; OCAT=$(jv '[0].id'); req GET "/v1/restaurants/$OTHER_R/ingredients"; OING=$(jv '[0].id')
as manager; req POST "/v1/restaurants/$RESTAURANT/dishes" "$(dish_json "$OCAT" "$STA" "$ING" Steal)"; expect_status 422 "another restaurant's category"; expect_code UNKNOWN_REFERENCE "cross-tenant category"
req POST "/v1/restaurants/$RESTAURANT/dishes" "$(dish_json "$CAT" "$STA" "$OING" Steal)"; expect_status 422 "another restaurant's ingredient"

section "Optimistic concurrency (If-Match)"
req GET "/v1/dishes/$NEWDISH"; V=$(jv .version)
req PATCH "/v1/dishes/$NEWDISH" '{"priceMinor":55000}' -H "If-Match: \"$V\""; expect_status 200 "update with current version"; expect_json .priceMinor 55000 "price changed"; expect_json .version $((V+1)) "version incremented"
req PATCH "/v1/dishes/$NEWDISH" '{"priceMinor":99999}' -H "If-Match: \"$V\""; expect_status 409 "stale version rejected"; expect_code VERSION_CONFLICT "stale write"
req PATCH "/v1/dishes/$NEWDISH" '{"priceMinor":1}' -H 'If-Match: abc'; expect_status 400 "malformed If-Match"
req PATCH "/v1/dishes/$NEWDISH" '{"spiceLevel":3}'; expect_status 200 "update without If-Match is allowed"
req PATCH "/v1/dishes/$NEWDISH" '{}'; expect_status 400 "empty update"

section "One dish, two views: cook and customer"
req PUT "/v1/dishes/$NEWDISH/recipe" '{"steps":[{"instruction":"Heat the oil","durationSeconds":60},{"instruction":"Add the dish ingredients"},{"instruction":"Plate and serve"}]}'
expect_status 200 "save the recipe"; expect_json .steps.length 3 "three steps"; expect_json '.steps[2].stepNo' 3 "steps are numbered by position"
req PUT "/v1/dishes/$NEWDISH/recipe" '{"steps":[{"instruction":"x"}]}'; expect_status 400 "instruction too short"
as kitchen; req GET "/v1/dishes/$NEWDISH/preview?view=cook&quantity=3"; expect_status 200 "kitchen reads the cook view"
expect_json '.ingredients[0].quantity' 360 "quantities scale with portions (120 g x 3)"; expect_json .steps.length 3 "method included"; expect_json .portions 3 "portions"
expect_json .station.name "$(printf '%s' "$(curl -s "$BASE/v1/restaurants/$RESTAURANT/stations" -H "Authorization: Bearer $T")" | node "$HERE/jq.mjs" '[0].name')" "station shown"
req GET "/v1/dishes/$NEWDISH/preview?view=customer"; expect_status 200 "customer view"; expect_body_lacks '"steps"' "customer view hides the method"; expect_body_lacks '"quantity"' "customer view hides quantities"
req GET "/v1/dishes/$NEWDISH/preview?view=cook&quantity=0"; expect_status 400 "zero portions"
req GET "/v1/dishes/$NEWDISH/preview?view=chef"; expect_status 400 "unknown view"
req GET "/v1/dishes/$NEWDISH/preview"; expect_status 400 "view is required"
as other; req GET "/v1/dishes/$NEWDISH/preview?view=cook"; expect_status 404 "foreign staff cannot preview"

section "Archiving keeps history and protects references"
as manager; req DELETE "/v1/stations/$STA"; expect_status 409 "station still used by dishes"
req DELETE "/v1/ingredients/$ING"; expect_status 409 "ingredient still used by a dish"
req DELETE "/v1/dishes/$NEWDISH"; expect_status 200 "archive the dish"
as none; req GET "$MENU"; expect_body_lacks "Test dish $SUFFIX" "archived dish leaves the guest menu"
as manager; req DELETE "/v1/ingredients/$ING"; expect_status 200 "unused ingredient can be archived"
req POST "/v1/restaurants/$RESTAURANT/stations" "{\"name\":\"Station $SUFFIX\"}"; expect_status 201 "create station"; ST2=$(jv .id)
req POST "/v1/restaurants/$RESTAURANT/stations" "{\"name\":\"Station $SUFFIX\"}"; expect_status 409 "duplicate station name"
req DELETE "/v1/stations/$ST2"; expect_status 200 "unused station archived"

section "Query counts do not grow with the menu (no N+1)"
BULK_DISHES=(); BULK_INGS=()
as manager; for i in 1 2 3 4 5 6 7 8; do
  req POST "/v1/restaurants/$RESTAURANT/ingredients" "{\"translations\":[{\"locale\":\"en\",\"name\":\"Bulk $i $SUFFIX\"}],\"allergens\":[\"SOY\"]}"; I=$(jv .id)
  req POST "/v1/restaurants/$RESTAURANT/dishes" "$(dish_json "$CAT" "$STA" "$I" "Bulk dish $i $SUFFIX")"; BULK_DISHES+=("$(jv .id)"); BULK_INGS+=("$I")
done
as none; req GET "$MENU"; WARM=$(header x-db-queries); echo "         after +8 dishes the cold menu build used $WARM queries (before: $COLD_QUERIES)"
[ "$WARM" -le "$COLD_QUERIES" ] && pass "query count independent of dish count" || fail "N+1 check" "$COLD_QUERIES -> $WARM"
as manager; req GET "/v1/restaurants/$RESTAURANT/dishes"; expect_le "$(header x-db-queries)" 12 "admin dish list stays constant too"

section "Cleanup: leave the demo menu as we found it"
as manager
for d in "${BULK_DISHES[@]}"; do status_of DELETE "/v1/dishes/$d" "$T" >/dev/null; done
for i in "${BULK_INGS[@]}"; do status_of DELETE "/v1/ingredients/$i" "$T" >/dev/null; done
as none; req GET "$MENU"; expect_body_lacks "Bulk dish" "test dishes are gone from the guest menu"

section "Stations and categories: full lifecycle, and one branch read"
as manager
req POST "/v1/restaurants/$RESTAURANT/stations" "{\"name\":\"Lifecycle $SUFFIX\"}"; expect_status 201 "create station"; LSTA=$(jv .id)
req PATCH "/v1/stations/$LSTA" '{"sortOrder":9}'; expect_status 200 "update station"; expect_json .sortOrder 9 "station sort order saved"
req DELETE "/v1/stations/$LSTA"; expect_status 200 "archive station"
req POST "/v1/restaurants/$RESTAURANT/categories" "{\"translations\":[{\"locale\":\"en\",\"name\":\"Cat $SUFFIX\"}]}"; expect_status 201 "create category"; LCAT=$(jv .id)
req PATCH "/v1/categories/$LCAT" '{"sortOrder":7}'; expect_status 200 "update category"
req DELETE "/v1/categories/$LCAT"; expect_status 200 "delete empty category"; expect_json @data "[]" "nothing to return"
req GET "/v1/branches/$CLIFTON"; expect_status 200 "read one branch"; expect_json .name Clifton "branch name"

section "Menu ordering: categories and dishes move as a whole list"
as manager
req GET "/v1/restaurants/$RESTAURANT/categories"
REVERSED=$(printf '%s' "$BODY" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(JSON.stringify({ids:d.map(c=>c.id).reverse()}))")
ORIGINAL=$(printf '%s' "$BODY" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(JSON.stringify({ids:d.map(c=>c.id)}))")
FIRST=$(jv_of "$REVERSED" .ids[0])
req PUT "/v1/restaurants/$RESTAURANT/categories/order" "$REVERSED"; expect_status 200 "reorder categories"; expect_header x-db-queries "^([1-9]|1[0-2])$" "a handful of statements however many categories"
req GET "/v1/restaurants/$RESTAURANT/categories"; expect_json '[0].id' "$FIRST" "the new order is saved"
req GET "$MENU"; expect_json .categories[0].id "$FIRST" "and guests see it at once"
req PUT "/v1/restaurants/$RESTAURANT/categories/order" "{\"ids\":[\"$FIRST\"]}"; expect_status 422 "a partial list is refused"
req PUT "/v1/restaurants/$RESTAURANT/categories/order" "{\"ids\":[\"$FIRST\",\"$FIRST\"]}"; expect_status 400 "duplicates are refused"
req PUT "/v1/restaurants/$RESTAURANT/categories/order" "$ORIGINAL"; expect_status 200 "restore the order"
req GET "/v1/restaurants/$RESTAURANT/dishes"
CAT_ID=$(jv '[0].categoryId')
DISH_ORDER=$(printf '%s' "$BODY" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data;const c=d[0].categoryId;console.log(JSON.stringify({ids:d.filter(x=>x.categoryId===c).map(x=>x.id).reverse()}))")
req PUT "/v1/categories/$CAT_ID/dishes/order" "$DISH_ORDER"; expect_status 200 "reorder the dishes of a category"
req PUT "/v1/categories/$CAT_ID/dishes/order" "{\"ids\":[\"$(uuid)\"]}"; expect_status 422 "unknown dish in the list"
as waiter; req PUT "/v1/categories/$CAT_ID/dishes/order" "$DISH_ORDER"; expect_status 403 "waiters cannot reorder the menu"
as other; req PUT "/v1/categories/$CAT_ID/dishes/order" "$DISH_ORDER"; expect_status 404 "another restaurant cannot"

section "Dish photos"
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
as manager; req PUT "/v1/dishes/$DISH_NAAN/photo" "{\"image\":\"$PNG\"}"; expect_status 200 "add a photo"
expect_json_match .imagePath "^(/v1/public/dish-photos/[0-9a-f-]{36}|https://res.cloudinary.com/)" "the dish points at its picture"; PHOTO=$(jv .imagePath)
req GET "$MENU"; expect_body_has "$PHOTO" "the guest menu carries the picture"
if [[ "$PHOTO" == /v1/* ]]; then
  TYPE=$(curl -s -D "$RUN_DIR/photo.h" -o "$RUN_DIR/photo.png" -w '%{content_type}' "$BASE$PHOTO"); expect_eq "$TYPE" "image/png" "the public address serves the picture"
  expect_eq "$(head -c 4 "$RUN_DIR/photo.png" | od -An -tx1 | tr -d ' \n')" "89504e47" "with the original bytes"
  expect_eq "$(grep -ci '^cache-control: public, max-age=31536000, immutable' "$RUN_DIR/photo.h")" 1 "cacheable forever"
fi
req PUT "/v1/dishes/$DISH_NAAN/photo" "{\"image\":\"$PNG\"}"; [ "$(jv .imagePath)" != "$PHOTO" ] && pass "a new photo gets a new address" || fail "new address" "unchanged"
SECOND=$(jv .imagePath)
if [[ "$PHOTO" == /v1/* ]]; then req GET "$PHOTO"; expect_status 404 "the replaced picture is gone"; fi
req PUT "/v1/dishes/$DISH_NAAN/photo" '{"image":"data:image/svg+xml;base64,PHN2Zy8+"}'; expect_status 400 "SVG is refused (it can carry scripts)"
req PUT "/v1/dishes/$DISH_NAAN/photo" '{"image":"https://example.com/a.png"}'; expect_status 400 "addresses are refused"
req PUT "/v1/dishes/$DISH_NAAN/photo" '{"image":"data:image/jpeg;base64,iVBORw0KGgo="}'; expect_status 422 "a PNG pretending to be a JPEG is refused"
node -e "process.stdout.write(JSON.stringify({image:'data:image/png;base64,'+'A'.repeat(250000)}))" > "$RUN_DIR/big-photo.json"
STATUS=$(curl -s -o "$RUN_DIR/big.out" -w '%{http_code}' -X PUT "$BASE/v1/dishes/$DISH_NAAN/photo" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' --data-binary "@$RUN_DIR/big-photo.json"); expect_status 400 "an oversized picture is refused"
as waiter; req PUT "/v1/dishes/$DISH_NAAN/photo" "{\"image\":\"$PNG\"}"; expect_status 403 "waiters cannot change photos"
as other; req DELETE "/v1/dishes/$DISH_NAAN/photo"; expect_status 404 "another restaurant cannot"
as manager; req DELETE "/v1/dishes/$DISH_NAAN/photo"; expect_status 200 "remove the photo"; expect_json .imagePath null "dish has no picture"
if [[ "$SECOND" == /v1/* ]]; then req GET "$SECOND"; expect_status 404 "removed picture is gone"; fi
req GET "/v1/public/dish-photos/not-an-id"; expect_status 400 "bad photo id"

section "Station names can be used again"
req POST "/v1/restaurants/$RESTAURANT/stations" "{\"name\":\"Grill $SUFFIX\"}"; G1=$(jv .id)
req POST "/v1/restaurants/$RESTAURANT/stations" "{\"name\":\"Grill $SUFFIX\"}"; expect_status 409 "duplicate station"; expect_json @message "A station with this name already exists" "clear message"
req DELETE "/v1/stations/$G1" >/dev/null; req POST "/v1/restaurants/$RESTAURANT/stations" "{\"name\":\"Grill $SUFFIX\"}"; expect_status 201 "the name is free after removal"; req DELETE "/v1/stations/$(jv .id)" >/dev/null

summary
