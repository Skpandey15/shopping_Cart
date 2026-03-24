#!/usr/bin/env bash
# teardown-log-agent.sh — Remove log-agent, log-dashboard, and postgres-loginsights
#                          from the k3d cluster WITHOUT touching the rest of the stack.
#
# Usage:
#   bash scripts/teardown-log-agent.sh
#
# Run from the project root directory.

set -euo pipefail

NAMESPACE="ecommerce"

# ── Colour helpers ────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[teardown-log-agent]${NC} $*"; }
warn() { echo -e "${YELLOW}[teardown-log-agent]${NC} $*"; }
err()  { echo -e "${RED}[teardown-log-agent]${NC} $*" >&2; }

# ── Prerequisite check ────────────────────────────────────────────────────────
if ! command -v kubectl &>/dev/null; then
  err "kubectl not found in PATH."
  exit 1
fi

warn "This will delete log-agent, log-dashboard, and postgres-loginsights"
warn "from namespace '$NAMESPACE'. The PVC (postgres-loginsights-pvc) will"
warn "also be deleted. Press Ctrl-C within 5 seconds to abort."
sleep 5

# ── 1. Remove Traefik IngressRoute ────────────────────────────────────────────
log "Removing log-dashboard IngressRoute and strip-logs-prefix Middleware ..."
kubectl delete -f k8s/log-agent/log-agent-ingress.yaml \
  --ignore-not-found=true

# ── 2. Remove log-dashboard ───────────────────────────────────────────────────
log "Removing log-dashboard Deployment and Service ..."
kubectl delete -f k8s/log-dashboard/log-dashboard.yaml \
  --ignore-not-found=true

# ── 3. Remove log-agent ───────────────────────────────────────────────────────
log "Removing log-agent Deployment, Service, ConfigMap and Secret ..."
kubectl delete -f k8s/log-agent/log-agent.yaml \
  --ignore-not-found=true

# ── 4. Remove postgres-loginsights ───────────────────────────────────────────
log "Removing postgres-loginsights Deployment, Service, PVC and Secret ..."
kubectl delete -f k8s/postgres/postgres-loginsights.yaml \
  --ignore-not-found=true

# ── 5. Summary ────────────────────────────────────────────────────────────────
echo ""
log "Teardown complete. Remaining pods in namespace '$NAMESPACE':"
echo ""
kubectl get pods -n "$NAMESPACE" 2>/dev/null || true
