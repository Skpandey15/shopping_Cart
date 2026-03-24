#!/usr/bin/env bash
# test-saga.sh — Exercises all three saga scenarios end-to-end.
# Usage: bash scripts/test-saga.sh [BASE_URL]
# Default BASE_URL: http://localhost:8080

set -euo pipefail

BASE="${1:-http://localhost:8080}"

# ── Register a test user and get a JWT from the Auth Service ──────────
REGISTER=$(curl -sf -X POST "${BASE}/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"email":"testuser@example.com","password":"Test1234!","fullName":"Test User"}' \
  2>/dev/null || true)

# Fall back to login if email already registered (re-run scenario)
if echo "$REGISTER" | python3 -c "import sys,json; json.load(sys.stdin)['accessToken']" &>/dev/null; then
  TOKEN=$(echo "$REGISTER" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])")
else
  TOKEN=$(curl -sf -X POST "${BASE}/auth/login" \
    -H "Content-Type: application/json" \
    -d '{"email":"testuser@example.com","password":"Test1234!"}' \
    | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])")
fi

AUTH_HEADER="Authorization: Bearer ${TOKEN}"
echo -e "\n${CYAN}  ----${NC}  JWT acquired (auth-service → api-gateway)"
GREEN='\033[0;32m'; RED='\033[0;31m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

pass() { echo -e "${GREEN}  PASS${NC}  $*"; }
fail() { echo -e "${RED}  FAIL${NC}  $*"; }
info() { echo -e "${CYAN}  ----${NC}  $*"; }
head() { echo -e "\n${YELLOW}=== $* ===${NC}"; }

wait_for_order() {
  local ORDER_ID="$1"
  local EXPECTED_STATUS="$2"
  local MAX_ATTEMPTS=20

  for i in $(seq 1 $MAX_ATTEMPTS); do
    STATUS=$(curl -sf -H "${AUTH_HEADER}" "${BASE}/orders/${ORDER_ID}" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])" 2>/dev/null || echo "")
    if [[ "$STATUS" == "$EXPECTED_STATUS" ]]; then
      return 0
    fi
    sleep 1
  done
  echo "TIMEOUT"
  return 1
}

# ────────────────────────────────────────────────────────────────────────
head "Scenario 1: Happy Path"
# ────────────────────────────────────────────────────────────────────────

RESPONSE=$(curl -sf -X POST "${BASE}/orders" \
  -H "Content-Type: application/json" \
  -H "${AUTH_HEADER}" \
  -d '{
    "customerId":  "CUST-001",
    "totalAmount": 99.98,
    "items": [
      {"productId": "PROD-001", "quantity": 2, "unitPrice": 49.99}
    ]
  }')

ORDER_ID=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['orderId'])")
info "Order created: $ORDER_ID"

FINAL_STATUS=$(wait_for_order "$ORDER_ID" "CONFIRMED" || echo "TIMEOUT")
if [[ "$FINAL_STATUS" == "TIMEOUT" ]]; then
  ACTUAL=$(curl -sf -H "${AUTH_HEADER}" "${BASE}/orders/${ORDER_ID}" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
  fail "Order expected CONFIRMED, got $ACTUAL"
else
  pass "Order $ORDER_ID is CONFIRMED"
fi

PAYMENT=$(curl -sf -H "${AUTH_HEADER}" "${BASE}/payments/order/${ORDER_ID}" 2>/dev/null || echo '{"status":"NOT_FOUND"}')
PAYMENT_STATUS=$(echo "$PAYMENT" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
if [[ "$PAYMENT_STATUS" == "SUCCESS" ]]; then
  pass "Payment status: SUCCESS"
else
  fail "Payment status: $PAYMENT_STATUS (expected SUCCESS)"
fi

# ────────────────────────────────────────────────────────────────────────
head "Scenario 2: Payment Fails (FAIL_PAYMENT customer)"
# ────────────────────────────────────────────────────────────────────────

RESPONSE=$(curl -sf -X POST "${BASE}/orders" \
  -H "Content-Type: application/json" \
  -d '{
    "customerId":  "FAIL_PAYMENT",
    "totalAmount": 200.00,
    "items": [
      {"productId": "PROD-002", "quantity": 1, "unitPrice": 200.00}
    ]
  }')

ORDER_ID=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['orderId'])")
info "Order created: $ORDER_ID"

FINAL_STATUS=$(wait_for_order "$ORDER_ID" "CANCELLED" || echo "TIMEOUT")
if [[ "$FINAL_STATUS" == "TIMEOUT" ]]; then
  ACTUAL=$(curl -sf -H "${AUTH_HEADER}" "${BASE}/orders/${ORDER_ID}" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
  fail "Order expected CANCELLED, got $ACTUAL"
else
  pass "Order $ORDER_ID is CANCELLED (payment failed path)"
fi

PAYMENT=$(curl -sf -H "${AUTH_HEADER}" "${BASE}/payments/order/${ORDER_ID}" 2>/dev/null || echo '{"status":"NOT_FOUND"}')
PAYMENT_STATUS=$(echo "$PAYMENT" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
if [[ "$PAYMENT_STATUS" == "FAILED" ]]; then
  pass "Payment status: FAILED (as expected)"
else
  fail "Payment status: $PAYMENT_STATUS (expected FAILED)"
fi

# ────────────────────────────────────────────────────────────────────────
head "Scenario 3: Inventory Reservation Fails (insufficient stock)"
# ────────────────────────────────────────────────────────────────────────

RESPONSE=$(curl -sf -X POST "${BASE}/orders" \
  -H "Content-Type: application/json" \
  -d '{
    "customerId":  "CUST-003",
    "totalAmount": 9999.00,
    "items": [
      {"productId": "PROD-002", "quantity": 999, "unitPrice": 10.00}
    ]
  }')

ORDER_ID=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['orderId'])")
info "Order created: $ORDER_ID (requesting 999 of PROD-002, only 10 in stock)"

FINAL_STATUS=$(wait_for_order "$ORDER_ID" "CANCELLED" || echo "TIMEOUT")
if [[ "$FINAL_STATUS" == "TIMEOUT" ]]; then
  ACTUAL=$(curl -sf -H "${AUTH_HEADER}" "${BASE}/orders/${ORDER_ID}" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
  fail "Order expected CANCELLED, got $ACTUAL"
else
  pass "Order $ORDER_ID is CANCELLED (inventory failed path)"
fi

PAYMENT_CODE=$(curl -o /dev/null -s -w "%{http_code}" "${BASE}/payments/order/${ORDER_ID}")
if [[ "$PAYMENT_CODE" == "404" ]]; then
  pass "No payment record created (payment service was never invoked)"
else
  fail "Expected 404 for payment, got HTTP $PAYMENT_CODE"
fi

# ────────────────────────────────────────────────────────────────────────
head "Scenario 4: Payment Fails (amount > 1000)"
# ────────────────────────────────────────────────────────────────────────

RESPONSE=$(curl -sf -X POST "${BASE}/orders" \
  -H "Content-Type: application/json" \
  -d '{
    "customerId":  "CUST-RICH",
    "totalAmount": 1500.00,
    "items": [
      {"productId": "PROD-003", "quantity": 1, "unitPrice": 1500.00}
    ]
  }')

ORDER_ID=$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['orderId'])")
info "Order created: $ORDER_ID (amount=1500, threshold=1000)"

FINAL_STATUS=$(wait_for_order "$ORDER_ID" "CANCELLED" || echo "TIMEOUT")
if [[ "$FINAL_STATUS" == "TIMEOUT" ]]; then
  ACTUAL=$(curl -sf -H "${AUTH_HEADER}" "${BASE}/orders/${ORDER_ID}" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
  fail "Order expected CANCELLED, got $ACTUAL"
else
  pass "Order $ORDER_ID is CANCELLED (amount exceeded threshold)"
fi

# ── Inventory check after compensation ──
STOCK=$(curl -sf "${BASE}/inventory/PROD-003" | python3 -c "import sys,json; print(json.load(sys.stdin)['availableQty'])")
info "PROD-003 available stock after compensation: $STOCK (should be >= 100)"
if [[ "$STOCK" -ge 100 ]]; then
  pass "Stock correctly restored after compensation"
else
  fail "Stock NOT fully restored: $STOCK"
fi

echo ""
echo -e "${GREEN}All scenario tests complete.${NC}"
