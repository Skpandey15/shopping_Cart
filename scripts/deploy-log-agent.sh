#!/usr/bin/env bash
# deploy-log-agent.sh — Build and deploy log-agent + log-dashboard to k3d cluster.
#
# Usage:
#   bash scripts/deploy-log-agent.sh
#
# Prerequisites:
#   - k3d cluster "micro-lab" must already be running
#   - kubectl context must point at the micro-lab cluster
#   - ./log-agent/Dockerfile and ./log-dashboard/Dockerfile must exist
#   - OPENAI_API_KEY must be set in environment (or edit the Secret manually)
#
# Run from the project root directory.

set -euo pipefail

CLUSTER_NAME="micro-lab"
NAMESPACE="ecommerce"

# ── Colour helpers ────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[deploy-log-agent]${NC} $*"; }
warn() { echo -e "${YELLOW}[deploy-log-agent]${NC} $*"; }
err()  { echo -e "${RED}[deploy-log-agent]${NC} $*" >&2; }

# ── Prerequisite checks ───────────────────────────────────────────────────────
for cmd in k3d kubectl docker; do
  if ! command -v "$cmd" &>/dev/null; then
    err "Required tool not found: $cmd"
    exit 1
  fi
done

if ! k3d cluster list 2>/dev/null | grep -q "$CLUSTER_NAME"; then
  err "Cluster '$CLUSTER_NAME' is not running. Start it first."
  exit 1
fi
log "Using existing cluster: $CLUSTER_NAME"

if [[ -z "${OPENAI_API_KEY:-}" ]]; then
  warn "OPENAI_API_KEY is not set. The log-agent Secret will contain 'changeme'."
  warn "Update the Secret manually: kubectl edit secret log-agent-secret -n $NAMESPACE"
fi

# ── 1. Build Docker images ────────────────────────────────────────────────────
log "Building log-agent:1.0.0 ..."
docker build \
  --file ./log-agent/Dockerfile \
  --tag log-agent:1.0.0 \
  ./log-agent

log "Building log-dashboard:1.0.0 ..."
docker build \
  --file ./log-dashboard/Dockerfile \
  --tag log-dashboard:1.0.0 \
  ./log-dashboard

# ── 2. Import images into k3d cluster ────────────────────────────────────────
log "Importing images into k3d cluster '$CLUSTER_NAME' ..."
k3d image import \
  log-agent:1.0.0 \
  log-dashboard:1.0.0 \
  -c "$CLUSTER_NAME"

# ── 3. Ensure namespace exists ────────────────────────────────────────────────
log "Ensuring namespace '$NAMESPACE' exists ..."
kubectl apply -f k8s/namespace.yaml

# ── 4. Deploy postgres-loginsights ───────────────────────────────────────────
log "Deploying postgres-loginsights ..."
kubectl apply -f k8s/postgres/postgres-loginsights.yaml

log "Waiting for postgres-loginsights to be ready ..."
kubectl rollout status deployment/postgres-loginsights \
  -n "$NAMESPACE" --timeout=120s

# ── 5. Patch log-agent Secret with real OPENAI_API_KEY (if provided) ─────────
if [[ -n "${OPENAI_API_KEY:-}" ]]; then
  log "Patching log-agent-secret with OPENAI_API_KEY from environment ..."
  kubectl create secret generic log-agent-secret \
    --namespace "$NAMESPACE" \
    --from-literal=OPENAI_API_KEY="${OPENAI_API_KEY}" \
    --from-literal=DB_USER="loginsights_user" \
    --from-literal=DB_PASSWORD="loginsights_password" \
    --from-literal=DB_NAME="loginsightsdb" \
    --save-config \
    --dry-run=client \
    -o yaml | kubectl apply -f -
fi

# ── 6. Apply log-agent manifests ──────────────────────────────────────────────
log "Applying log-agent ConfigMap, Secret, Deployment and Service ..."
kubectl apply -f k8s/log-agent/log-agent.yaml

log "Waiting for log-agent to be ready ..."
kubectl rollout status deployment/log-agent \
  -n "$NAMESPACE" --timeout=180s

# ── 7. Apply log-dashboard manifests ─────────────────────────────────────────
log "Applying log-dashboard Deployment and Service ..."
kubectl apply -f k8s/log-dashboard/log-dashboard.yaml

log "Waiting for log-dashboard to be ready ..."
kubectl rollout status deployment/log-dashboard \
  -n "$NAMESPACE" --timeout=120s

# ── 8. Apply Traefik IngressRoute for /logs ───────────────────────────────────
log "Applying log-dashboard IngressRoute (/logs) ..."
kubectl apply -f k8s/log-agent/log-agent-ingress.yaml

# ── 9. Summary ────────────────────────────────────────────────────────────────
echo ""
log "Deployment complete!"
echo ""
echo "  Log Dashboard:  https://ecommerce.local/logs"
echo "  Log Agent API:  ClusterIP log-agent-svc:8000 (internal)"
echo "  Namespace:      $NAMESPACE"
echo ""
kubectl get pods -n "$NAMESPACE" -l 'app in (log-agent,log-dashboard,postgres-loginsights)'
