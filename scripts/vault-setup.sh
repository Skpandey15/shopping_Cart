#!/usr/bin/env bash
# vault-setup.sh — Initialize Vault and configure all secrets for the e-commerce saga.
# Run from WSL after Vault pod is Running:
#   bash scripts/vault-setup.sh
#
# What this does:
#   1. Initializes Vault (1 key share / 1 threshold for dev simplicity)
#   2. Unseals Vault
#   3. Enables KV v2 secrets engine
#   4. Stores all application secrets
#   5. Enables Kubernetes auth method
#   6. Creates per-service policies and roles
#   7. Saves unseal key + root token to vault-credentials.txt (keep safe!)

set -euo pipefail

VAULT_ADDR="http://localhost:8090"
VAULT_NS="vault"
APP_NS="ecommerce"
CREDS_FILE="vault-credentials.txt"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
log()  { echo -e "${GREEN}[vault-setup]${NC} $*"; }
warn() { echo -e "${YELLOW}[vault-setup]${NC} $*"; }
err()  { echo -e "${RED}[vault-setup]${NC} $*" >&2; exit 1; }

# ── Wait for Vault pod ────────────────────────────────────────────────
log "Waiting for Vault pod to be Running..."
kubectl wait --for=condition=ready pod -l app=vault -n "$VAULT_NS" --timeout=120s

# ── Port-forward in background ────────────────────────────────────────
log "Starting port-forward to Vault (8200)..."
kubectl port-forward svc/vault-svc 8200:8200 -n "$VAULT_NS" &
PF_PID=$!
trap "kill $PF_PID 2>/dev/null || true" EXIT
sleep 3

export VAULT_ADDR="http://127.0.0.1:8200"

# ── Check init status ─────────────────────────────────────────────────
INIT_STATUS=$(vault status -format=json 2>/dev/null | python3 -c "import sys,json; print(json.load(sys.stdin)['initialized'])" 2>/dev/null || echo "false")

if [[ "$INIT_STATUS" == "false" ]]; then
  log "Initializing Vault..."
  INIT_OUTPUT=$(vault operator init -key-shares=1 -key-threshold=1 -format=json)
  UNSEAL_KEY=$(echo "$INIT_OUTPUT" | python3 -c "import sys,json; print(json.load(sys.stdin)['unseal_keys_b64'][0])")
  ROOT_TOKEN=$(echo "$INIT_OUTPUT" | python3 -c "import sys,json; print(json.load(sys.stdin)['root_token'])")

  cat > "$CREDS_FILE" <<EOF
# Vault Credentials — KEEP SAFE, DO NOT COMMIT
Unseal Key: $UNSEAL_KEY
Root Token: $ROOT_TOKEN
EOF
  warn "Credentials saved to $CREDS_FILE"
else
  log "Vault already initialized — reading credentials from $CREDS_FILE"
  [[ -f "$CREDS_FILE" ]] || err "Vault initialized but $CREDS_FILE not found. Provide credentials manually."
  UNSEAL_KEY=$(grep 'Unseal Key' "$CREDS_FILE" | awk '{print $NF}')
  ROOT_TOKEN=$(grep 'Root Token' "$CREDS_FILE" | awk '{print $NF}')
fi

# ── Unseal ────────────────────────────────────────────────────────────
SEALED=$(vault status -format=json 2>/dev/null | python3 -c "import sys,json; print(json.load(sys.stdin)['sealed'])" 2>/dev/null || echo "true")
if [[ "$SEALED" == "true" ]]; then
  log "Unsealing Vault..."
  vault operator unseal "$UNSEAL_KEY"
fi

export VAULT_TOKEN="$ROOT_TOKEN"
log "Authenticated with root token."

# ── Enable KV v2 ─────────────────────────────────────────────────────
log "Enabling KV v2 secrets engine at secret/..."
vault secrets enable -path=secret kv-v2 2>/dev/null || warn "KV v2 already enabled"

# ── Store Secrets ─────────────────────────────────────────────────────
log "Storing application secrets..."

vault kv put secret/ecommerce/jwt \
  secret="bXlTdXBlclNlY3JldEtleUZvckpXVEF1dGhlbnRpY2F0aW9uMTIz"

vault kv put secret/ecommerce/postgres/auth \
  password="authpassword" \
  username="authuser" \
  database="authdb"

vault kv put secret/ecommerce/postgres/order \
  password="orderpassword" \
  username="orderuser" \
  database="orderdb"

vault kv put secret/ecommerce/postgres/inventory \
  password="inventorypassword" \
  username="inventoryuser" \
  database="inventorydb"

vault kv put secret/ecommerce/postgres/payment \
  password="paymentpassword" \
  username="paymentuser" \
  database="paymentdb"

log "All secrets stored."

# ── Policies ─────────────────────────────────────────────────────────
log "Creating per-service policies..."

vault policy write auth-service-policy - <<'EOF'
path "secret/data/ecommerce/jwt" {
  capabilities = ["read"]
}
path "secret/data/ecommerce/postgres/auth" {
  capabilities = ["read"]
}
EOF

vault policy write api-gateway-policy - <<'EOF'
path "secret/data/ecommerce/jwt" {
  capabilities = ["read"]
}
EOF

vault policy write order-service-policy - <<'EOF'
path "secret/data/ecommerce/postgres/order" {
  capabilities = ["read"]
}
EOF

vault policy write inventory-service-policy - <<'EOF'
path "secret/data/ecommerce/postgres/inventory" {
  capabilities = ["read"]
}
EOF

vault policy write payment-service-policy - <<'EOF'
path "secret/data/ecommerce/postgres/payment" {
  capabilities = ["read"]
}
EOF

log "Policies created."

# ── Kubernetes Auth ───────────────────────────────────────────────────
log "Enabling Kubernetes auth method..."
vault auth enable kubernetes 2>/dev/null || warn "Kubernetes auth already enabled"

# Get k8s API host and service account token
K8S_HOST="https://kubernetes.default.svc.cluster.local"
SA_TOKEN=$(kubectl get secret -n "$APP_NS" \
  $(kubectl get serviceaccount -n "$APP_NS" --no-headers 2>/dev/null | head -1 | awk '{print $1}') \
  -o jsonpath='{.secrets[0].name}' 2>/dev/null || echo "")

# Use the vault service account token for k8s auth config
VAULT_SA_TOKEN=$(kubectl exec -n "$VAULT_NS" vault-0 -- \
  cat /var/run/secrets/kubernetes.io/serviceaccount/token 2>/dev/null || echo "")
K8S_CA=$(kubectl exec -n "$VAULT_NS" vault-0 -- \
  cat /var/run/secrets/kubernetes.io/serviceaccount/ca.crt 2>/dev/null || echo "")

vault write auth/kubernetes/config \
  token_reviewer_jwt="$VAULT_SA_TOKEN" \
  kubernetes_host="$K8S_HOST" \
  kubernetes_ca_cert="$K8S_CA" \
  issuer="https://kubernetes.default.svc.cluster.local"

log "Kubernetes auth configured."

# ── Kubernetes Auth Roles ─────────────────────────────────────────────
log "Creating Kubernetes auth roles..."

vault write auth/kubernetes/role/auth-service \
  bound_service_account_names=auth-service \
  bound_service_account_namespaces="$APP_NS" \
  policies=auth-service-policy \
  ttl=1h

vault write auth/kubernetes/role/api-gateway \
  bound_service_account_names=api-gateway \
  bound_service_account_namespaces="$APP_NS" \
  policies=api-gateway-policy \
  ttl=1h

vault write auth/kubernetes/role/order-service \
  bound_service_account_names=order-service \
  bound_service_account_namespaces="$APP_NS" \
  policies=order-service-policy \
  ttl=1h

vault write auth/kubernetes/role/inventory-service \
  bound_service_account_names=inventory-service \
  bound_service_account_namespaces="$APP_NS" \
  policies=inventory-service-policy \
  ttl=1h

vault write auth/kubernetes/role/payment-service \
  bound_service_account_names=payment-service \
  bound_service_account_namespaces="$APP_NS" \
  policies=payment-service-policy \
  ttl=1h

log "Kubernetes auth roles created."

# ── Summary ───────────────────────────────────────────────────────────
echo ""
log "Vault setup complete!"
echo ""
echo "  Secrets stored:"
echo "    secret/ecommerce/jwt"
echo "    secret/ecommerce/postgres/{auth,order,inventory,payment}"
echo ""
echo "  Policies: auth-service, api-gateway, order-service, inventory-service, payment-service"
echo "  Auth method: kubernetes (each service has its own role)"
echo ""
echo "  Vault UI: http://localhost:8090/ui"
echo "  Root token: $ROOT_TOKEN"
echo ""
warn "Next step: run  bash scripts/vault-inject.sh  to patch deployments with Vault agent annotations"
