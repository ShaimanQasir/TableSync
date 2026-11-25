#!/usr/bin/env bash
# Runs every curl suite against a running API (default http://localhost:3001).
# Usage: bash scripts/curl/run-all.sh [suite-number-prefix ...]     e.g.  bash scripts/curl/run-all.sh 05 06
cd "$(dirname "$0")" || exit 2
export CURL_RUN_DIR="$(mktemp -d)"
source ./lib.sh
bash ./reset-demo.sh                                                   # start every run from the seeded baseline
for user in owner manager waiter kitchen other; do as "$user"; done   # one login each, cached for every suite
status=0
for suite in tests/*.sh; do
  name=$(basename "$suite")
  if [ "$#" -gt 0 ]; then case " $* " in *" ${name%%_*} "*) ;; *) continue ;; esac; fi
  printf '\n\033[1;36m=== %s\033[0m\n' "$name"
  bash "$suite" || status=1
done
exit $status
