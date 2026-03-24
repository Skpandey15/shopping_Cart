#!/usr/bin/env bash
# deploy.sh — Build images, import into micro-lab k3d cluster, and deploy the stack.
# Run from the project root inside WSL: bash scripts/deploy.sh
#
# Assumes:
#   - k3d cluster "micro-lab" is already running
#   - Kafka is already deployed in the "kafka" namespace
#   - Traefik is the ingress controller (port 8090 → 80)

set -euo pipefail

CLUSTER_NAME="micro-lab"
NAMESPACE="ecommerce"

RED='\\033[0;31m'; GREEN='\\033[0;32m'; YELLOW='\\033[1;33m'; NC='\\033[0m'
log()  { echo -e "${GREEN}[deploy]${NC} $*"; }
warn() { echo -e "${YELLOW}[deploy]${NC} $*"; }
err()  { echo -e "${RED}[deploy]${NC} $*" >&2; }

# ── Prerequisite checks ────────────────────────────────────────────────
for cmd in k3d kubectl docker mvn; do
  if ! command -v "$cmd" &>/dev/null; then
    err "Required tool not found: $cmd"
    exit 1
  fi
done

# ── Verify cluster is running ──────────────────────────────────────────
if ! k3d cluster list 2>/dev/null | grep -q "$CLUSTER_NAME"; then
  err "Cluster '$CLUSTER_NAME' is not running. Start it first."
  exit 1
fi
log "Using existing cluster: $CLUSTER_NAME"

# ── 1. Build Docker images ─────────────────────────────────────────────
for SERVICE in auth-service api-gateway order-service inventory-service payment-service; do
  log "Building $SERVICE..."
  docker build \
    --build-arg SERVICE_NAME="$SERVICE" \
    -t "${SERVICE}:latest" \
    .
done

# ── 2. Import images into k3d cluster ─────────────────────────────────
log "Importing images into k3d cluster '$CLUSTER_NAME'..."
k3d image import \
  auth-service:latest \
  api-gateway:latest \
  order-service:latest \
  inventory-service:latest \
  payment-service:latest \
  -c "$CLUSTER_NAME"

# ── 3. Apply namespace ─────────────────────────────────────────────────
log "Applying namespace..."
kubectl apply -f k8s/namespace.yaml

# ── 4. Create Kafka topics on existing Kafka cluster ──────────────────
log "Creating Kafka topics (using existing Kafka in 'kafka' namespace)..."
# Delete existing job if re-running
kubectl delete job kafka-topic-init -n kafka --ignore-not-found
kubectl apply -f k8s/kafka/kafka-topic-init-job.yaml
kubectl wait --for=condition=complete job/kafka-topic-init \
  -n kafka --timeout=120s
log "Kafka topics created."

# ── 5. Deploy Redis ────────────────────────────────────────────────────
log "Deploying Redis..."
kubectl apply -f k8s/redis/redis.yaml
kubectl rollout status deployment/redis -n "$NAMESPACE" --timeout=60s

# ── 6. Deploy PostgreSQL instances ────────────────────────────────────
log "Deploying PostgreSQL instances..."
kubectl apply -f k8s/postgres/postgres-auth.yaml
kubectl apply -f k8s/postgres/postgres-order.yaml
kubectl apply -f k8s/postgres/postgres-inventory.yaml
kubectl apply -f k8s/postgres/postgres-payment.yaml

log "Waiting for PostgreSQL deployments..."
for db in postgres-auth postgres-order postgres-inventory postgres-payment; do
  kubectl rollout status deployment/"$db" -n "$NAMESPACE" --timeout=120s
done

# ── 7. Deploy microservices ────────────────────────────────────────────
log "Deploying microservices..."
kubectl apply -f k8s/auth-service/auth-service.yaml
kubectl apply -f k8s/order-service/order-service.yaml
kubectl apply -f k8s/inventory-service/inventory-service.yaml
kubectl apply -f k8s/payment-service/payment-service.yaml

log "Deploying API Gateway..."
kubectl apply -f k8s/api-gateway/api-gateway.yaml

log "Waiting for microservices to be ready..."
for svc in auth-service order-service inventory-service payment-service api-gateway; do
  kubectl rollout status deployment/"$svc" -n "$NAMESPACE" --timeout=180s
done

# ── 8. Apply Traefik IngressRoute ──────────────────────────────────────
log "Applying Traefik IngressRoute..."
kubectl apply -f k8s/ingress.yaml

# ── 9. Summary ──────────────────────────────────────────────────────────
echo ""
log "Deployment complete!"
echo ""
echo "  API endpoints (via Traefik on localhost:8090):"
echo "    POST http://localhost:8090/auth/register     — register"
echo "    POST http://localhost:8090/auth/login        — login"
echo "    POST http://localhost:8090/orders            — place an order"
echo "    GET  http://localhost:8090/orders/{id}       — check order status"
echo "    GET  http://localhost:8090/inventory/{id}    — view stock"
echo "    GET  http://localhost:8090/payments/order/{id} — view payment"
echo ""
echo "  Kafka UI: http://localhost:8090/kafka-ui"
echo "  Namespace: $NAMESPACE"
echo ""
kubectl get pods -n "$NAMESPACE"
