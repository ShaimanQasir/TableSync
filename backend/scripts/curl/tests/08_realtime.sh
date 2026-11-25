#!/usr/bin/env bash
# Socket.IO cannot be driven by curl, so this suite hands tokens to a Node client (scripts/curl/realtime.mjs).
source "$(dirname "$0")/../lib.sh"
load_demo_ids
as manager; MANAGER_TOKEN="$T"; req GET "/v1/branches/$CLIFTON/floor"; TABLE_AREA=$(jv .areas[0].id)
as waiter;  WAITER_TOKEN="$T"
as kitchen; KITCHEN_TOKEN="$T"
as other;   OTHER_TOKEN="$T"
export WAITER_TOKEN KITCHEN_TOKEN MANAGER_TOKEN OTHER_TOKEN TABLE_AREA RESTAURANT CLIFTON DISH_KARAHI DISH_LEMONADE BASE
node "$HERE/realtime.mjs"
