#!/usr/bin/env bash
# vault-inject.sh — Install Vault Agent Injector and patch deployments.
# Run after vault-setup.sh completes.
#   bash scripts/vault-inject.sh

set -euo pipefail

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
log()  { echo -e "${GREEN}[vault-inject]${NC} $*"; }
warn() { echo -e "${YELLOW}[vault-inject]${NC} $*"; }

# ── Install Vault Agent Injector via Helm ─────────────────────────────
log "Adding HashiCorp Helm repo..."
helm repo add hashicorp https://helm.releases.hashicorp.com 2>/dev/null || true
helm repo update

log "Installing Vault Agent Injector (injector only, no server)..."
helm upgrade --install vault-injector hashicorp/vault \
  --namespace vault \
  --set "server.enabled=false" \
  --set "injector.enabled=true" \
  --set "injector.externalVaultAddr=http://vault-svc.vault.svc.cluster.local:8200" \
  --wait

log "Vault Agent Injector installed."

# ── Apply Service Accounts ────────────────────────────────────────────
log "Applying service accounts..."
kubectl apply -f k8s/vault/service-accounts.yaml

# ── Patch deployments with Vault annotations ──────────────────────────
log "Patching deployments with Vault agent annotations..."
for svc in auth-service api-gateway order-service inventory-service payment-service; do
  kubectl patch deployment "$svc" -n ecommerce \
    --patch-file "k8s/vault/patches/${svc}-patch.yaml"
  log "  Patched: $svc"
done

# ── Wait for rollout ──────────────────────────────────────────────────
log "Waiting for deployments to roll out with Vault sidecars..."
for svc in auth-service api-gateway order-service inventory-service payment-service; do
  kubectl rollout status deployment/"$svc" -n ecommerce --timeout=180s
done

echo ""
log "Vault injection complete!"
echo ""
echo "  Each pod now has a vault-agent init container that:"
echo "    1. Authenticates with Vault using its k8s service account"
echo "    2. Fetches secrets from Vault"
echo "    3. Writes /vault/secrets/application.properties"
echo "    4. Spring Boot reads the file via spring.config.import"
echo ""
echo "  Verify:"
echo "    kubectl exec -n ecommerce deploy/order-service -c order-service -- cat /vault/secrets/application.properties"
