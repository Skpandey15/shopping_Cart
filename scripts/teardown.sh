#!/usr/bin/env bash
# teardown.sh — Deletes the k3d cluster and local registry.
set -euo pipefail

CLUSTER_NAME="ecommerce-saga"
REGISTRY_NAME="myregistry.localhost"

echo "Deleting cluster '$CLUSTER_NAME'..."
k3d cluster delete "$CLUSTER_NAME" 2>/dev/null || echo "Cluster not found"

echo "Deleting registry '$REGISTRY_NAME'..."
k3d registry delete "$REGISTRY_NAME" 2>/dev/null || echo "Registry not found"

echo "Teardown complete."
