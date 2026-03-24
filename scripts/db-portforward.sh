#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────
# db-portforward.sh
# Forwards all 4 PostgreSQL databases to localhost (Windows-friendly).
# Run this in a terminal and leave it open while using DB tools.
#
# Usage:  bash scripts/db-portforward.sh
#
# Connections after running:
#   authdb        localhost:5432   user: authuser      / pass: authpassword
#   orderdb       localhost:5433   user: orderuser     / pass: orderpassword
#   inventorydb   localhost:5434   user: inventoryuser / pass: inventorypassword
#   paymentdb     localhost:5435   user: paymentuser   / pass: paymentpassword
# ─────────────────────────────────────────────────────────────────────────

set -e

cleanup() {
  echo ""
  echo "Stopping port-forwards..."
  kill $(jobs -p) 2>/dev/null
  exit 0
}
trap cleanup SIGINT SIGTERM

echo "Starting PostgreSQL port-forwards..."

kubectl port-forward -n ecommerce svc/postgres-auth-svc      5432:5432 &
kubectl port-forward -n ecommerce svc/postgres-order-svc     5433:5432 &
kubectl port-forward -n ecommerce svc/postgres-inventory-svc 5434:5432 &
kubectl port-forward -n ecommerce svc/postgres-payment-svc   5435:5432 &

echo ""
echo "✓ authdb        → localhost:5432  (user: authuser      / pass: authpassword)"
echo "✓ orderdb       → localhost:5433  (user: orderuser     / pass: orderpassword)"
echo "✓ inventorydb   → localhost:5434  (user: inventoryuser / pass: inventorypassword)"
echo "✓ paymentdb     → localhost:5435  (user: paymentuser   / pass: paymentpassword)"
echo ""
echo "Press Ctrl+C to stop all port-forwards."

wait
