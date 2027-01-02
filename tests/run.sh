#!/usr/bin/env bash
# Оба набора: node-тесты логики + Playwright-смоук страницы. Код возврата != 0 при любом падении.
set -u
cd "$(dirname "$0")/.."
rc=0
echo "== node:test =="
timeout 120 node --test tests/*.test.js 2>&1 | grep -E "^# (tests|pass|fail)|^not ok" || true
timeout 120 node --test tests/*.test.js >/dev/null 2>&1 || rc=1
echo "== pages_wait =="
if python3 tests/test_pages_wait.py 2>&1 | tail -1 | grep -qx OK; then echo "pages_wait: OK"; else echo "FAIL pages_wait"; rc=1; fi
echo "== playwright smoke =="
PY="${PY:-$HOME/.venv/playwright/bin/python}"
out=$(timeout 240 "$PY" tests/smoke_physics_test.py 2>&1); src=$?
echo "$out" | grep -E "^FAIL|^smoke:|Error|Traceback" || true
echo "smoke: pass=$(echo "$out" | grep -c '^PASS') fail=$(echo "$out" | grep -c '^FAIL')"
[ $src -eq 0 ] || rc=1
echo "== playwright smoke: calc C1 =="
out=$(timeout 600 "$PY" tests/smoke_calc_c1.py 2>&1); src=$?
echo "$out" | grep -E "^FAIL|^smoke:|^note-sweep|Error|Traceback" || true
echo "calc: pass=$(echo "$out" | grep -c '^PASS') fail=$(echo "$out" | grep -c '^FAIL')"
[ $src -eq 0 ] || rc=1
echo "== playwright smoke: calc C1 r5-7 =="
out=$(timeout 240 "$PY" tests/smoke_calc_c1_r57.py 2>&1); src=$?
echo "$out" | grep -E "^FAIL|^smoke:|Error|Traceback" || true
echo "calc r57: pass=$(echo "$out" | grep -c '^PASS') fail=$(echo "$out" | grep -c '^FAIL')"
[ $src -eq 0 ] || rc=1
echo "== playwright smoke: calc C1 r9-10 =="
out=$(timeout 300 "$PY" tests/smoke_calc_c1_r910.py 2>&1); src=$?
echo "$out" | grep -E "^FAIL|^smoke:|Error|Traceback" || true
echo "calc r910: pass=$(echo "$out" | grep -c '^PASS') fail=$(echo "$out" | grep -c '^FAIL')"
[ $src -eq 0 ] || rc=1
[ $rc -eq 0 ] && echo "ALL GREEN" || echo "RED"
exit $rc
