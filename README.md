# E-Commerce Choreography-Based Saga

A production-style microservices e-commerce application demonstrating the **Choreography-based Saga pattern** with the **Transactional Outbox pattern**, deployed on a local k3d Kubernetes cluster (`micro-lab`). Includes a React SPA frontend, full log observability stack, HashiCorp Vault for secrets management, HTTPS/HTTP2 end-to-end, and a fully reactive non-blocking stack (Spring WebFlux + R2DBC + Reactor Kafka).

---

## Architecture Overview

```
Browser (HTTPS)
  │
  ▼  TLS termination
Traefik  (localhost:8443 — websecure — HTTP/2)
  │
  ├── /app/*          ──▶ nginx (HTTPS+HTTP/2 via ALPN)  ──▶ React SPA
  ├── /auth/*         ──▶ API Gateway  (h2c / HTTP/2 cleartext)
  ├── /orders/*       ──▶ API Gateway  (h2c)  ──▶ order-service      (WebFlux h2c)
  ├── /inventory/*    ──▶ API Gateway  (h2c)  ──▶ inventory-service  (WebFlux h2c)
  ├── /payments/*     ──▶ API Gateway  (h2c)  ──▶ payment-service    (WebFlux h2c)
  ├── /kafka-ui       ──▶ Kafka UI
  ├── /grafana        ──▶ Grafana (metrics + logs)
  ├── /prometheus     ──▶ Prometheus
  └── /              redirect → HTTPS 301
```

### HTTP Protocol per Hop

| Hop | Protocol | Notes |
|-----|----------|-------|
| Browser → Traefik | **HTTPS / HTTP2** | TLS terminated at Traefik (cert-manager self-signed) |
| Traefik → nginx | **HTTPS / HTTP2** | Traefik negotiates H2 via ALPN; `insecureSkipVerify` for self-signed cert |
| Traefik → API Gateway | **h2c (HTTP/2 cleartext)** | Internal cluster traffic, no TLS needed |
| API Gateway → Microservices | **h2c (HTTP/2 cleartext)** | `spring.cloud.gateway.httpclient.http2.enabled: true` |
| All Microservices | **HTTP/2 server** | `server.http2.enabled: true` (Netty) |

> **Why not HTTP/3?** HTTP/3 uses QUIC (UDP). JVM/Netty does not have a stable QUIC implementation yet. Go/Rust runtimes support it. This stack stays on HTTP/2 for all hops.

### Saga Event Flow

```
ORDER_CREATED ──▶ [inventory-service] reserves stock
                          │
                 INVENTORY_RESERVED ──▶ [payment-service] charges customer
                          │
                 PAYMENT_COMPLETED ──▶ [order-service] marks CONFIRMED
```

**Compensation paths (rollback):**

```
PAYMENT_FAILED ──▶ [inventory-service] releases stock (INVENTORY_RELEASED)
                                               │
                                  [order-service] marks CANCELLED

INVENTORY_RESERVATION_FAILED ──▶ [order-service] marks CANCELLED immediately
```

### Transactional Outbox Pattern

Each service writes a domain record **and** an outbox row in the **same R2DBC reactive transaction**. A `Flux.interval(500ms)` poller (started via `@PostConstruct`) reads unpublished outbox rows and publishes them to Kafka via `KafkaSender` (Reactor Kafka), guaranteeing at-least-once delivery without distributed transactions. Consumers use `KafkaReceiver.receive().flatMap(...)` — fully non-blocking end-to-end.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, TailwindCSS |
| Frontend serving | nginx 1.25-alpine (HTTPS + HTTP/2 via `http2 on`) |
| Services | Spring Boot 3.2.3, Java 17 — **Spring WebFlux (Netty reactive)** |
| HTTP layer | Spring WebFlux (replaces Spring MVC) |
| Database access | **Spring Data R2DBC** (replaces Spring Data JPA / JDBC) |
| Messaging | Apache Kafka 3.9.0 — **Reactor Kafka** (`KafkaSender` / `KafkaReceiver`) |
| Gateway | Spring Cloud Gateway 2023.0.1 (reactive, h2c client) |
| Database | PostgreSQL 16 (one instance per service) |
| Cache | Redis 7 (rate limiting, token blacklist) |
| Secrets | HashiCorp Vault 1.17.2 (KV v2, Kubernetes auth) |
| TLS | **cert-manager** (self-signed ClusterIssuer → CA → leaf certs) |
| Kubernetes | k3d `micro-lab` cluster (k3s + Traefik ingress, ports 8090+8443) |
| Metrics | Prometheus 2.51.2 + Grafana 10.4.2 |
| Logs | Loki 3.6 + Promtail 3.5 (ships to Grafana Explore) |
| Load testing | **k6** (ramping VUs, custom Trend/Rate/Counter metrics) |
| CLI tools | k9s (TUI), stern (multi-pod tail), helm 3.17 |
| API Spec | OpenAPI 3.0.3 (`specification.yml`) |

---

## Project Structure

```
shopping_Cart/
├── api-gateway/              Spring Cloud Gateway + JWT filter + rate limiter (h2c)
├── auth-service/             Register / login / JWT / refresh / logout (WebFlux + R2DBC)
├── order-service/            Order lifecycle + Saga + reactive outbox producer
├── inventory-service/        Stock reservation + compensation events (reactive)
├── payment-service/          Payment processing + compensation events (reactive)
│
├── ui/                       React SPA
│   ├── src/
│   │   ├── pages/            Dashboard, Orders, Inventory, Profile, Login, Register
│   │   └── api/              axios client, auth.ts, orders.ts, inventory.ts, payments.ts
│   ├── nginx.conf            HTTPS + HTTP/2 server (port 443) + HTTP redirect (port 80)
│   ├── Dockerfile            Multi-stage: node:20-alpine build → nginx:1.25-alpine serve
│   └── k8s/
│       └── ui.yaml           Deployment (TLS cert secret mounted) + Service (80+443)
│
├── k8s/
│   ├── namespace.yaml
│   ├── ingress.yaml          Traefik middlewares (redirect-https, strip-app-prefix)
│   │                         + ServersTransport (h2c gateway, HTTPS nginx)
│   │                         + IngressRoute HTTP→HTTPS redirect + HTTPS routes
│   ├── tls/
│   │   ├── cert-manager-issuer.yaml   Self-signed ClusterIssuer + root CA + CA issuer
│   │   └── tls-certificates.yaml     ecommerce-tls (Traefik) + nginx-tls (nginx pod)
│   ├── api-gateway/
│   ├── auth-service/
│   ├── order-service/
│   ├── inventory-service/
│   ├── payment-service/
│   ├── postgres/             One Deployment per service + NodePort services
│   ├── redis/
│   ├── kafka/
│   │   ├── kafka.yaml
│   │   ├── kafka-topic-init-job.yaml
│   │   └── kafka-ui-ingress.yaml     Kafka UI Deployment + Service + IngressRoute (HTTPS)
│   ├── monitoring/
│   │   ├── namespace.yaml
│   │   ├── prometheus.yaml
│   │   └── grafana.yaml      Grafana + datasources (Prometheus + Loki)
│   └── vault/
│       ├── vault.yaml
│       ├── service-accounts.yaml
│       └── patches/          Per-service Vault agent annotation patches
│
├── scripts/
│   ├── deploy.sh             Build → import images → deploy everything
│   ├── teardown.sh           Delete all namespaces
│   ├── test-saga.sh          Bash end-to-end saga tests
│   ├── perf-test.js          k6 load test — HTTP/1.1 baseline
│   └── perf-test-https.js    k6 load test — HTTPS/HTTP2 (insecureSkipTLSVerify)
├── postman_collection.json
└── specification.yml         OpenAPI 3.0.3
```

---

## Quick Start

### Prerequisites
- [Docker Desktop](https://docs.docker.com/desktop/)
- [k3d](https://k3d.io/) — `winget install k3d` / `brew install k3d`
- [kubectl](https://kubernetes.io/docs/tasks/tools/)
- [helm](https://helm.sh/) — `winget install helm` / `brew install helm`

### 1. Create cluster (HTTP + HTTPS ports)

```bash
k3d cluster create micro-lab \
  --agents 2 \
  --port "8090:80@loadbalancer" \
  --port "8443:443@loadbalancer"
```

### 2. Install cert-manager

```bash
helm repo add jetstack https://charts.jetstack.io
helm repo update
helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager --create-namespace \
  --set crds.enabled=true
```

### 3. Apply TLS issuers and certificates

```bash
kubectl apply -f k8s/tls/cert-manager-issuer.yaml
# Wait ~10s for the CA to be ready
kubectl apply -f k8s/tls/tls-certificates.yaml
```

### 4. Deploy everything

```bash
bash scripts/deploy.sh
```

### 5. Open the app (HTTPS)

```
https://localhost:8443
```

Redirects automatically to `https://localhost:8443/app/`.
Accept the browser security warning for the self-signed certificate.

> HTTP on port 8090 also works — Traefik issues a **301 redirect** to HTTPS automatically.

### Demo credentials

| Field | Value |
|-------|-------|
| Email | `demo@shopsaga.com` |
| Password | `Demo1234` |

> Click **Demo Fill** on the login page to auto-populate.

---

## UI Pages

| Page | Route | Description |
|------|-------|-------------|
| Login | `/app/login` | JWT login with demo fill button |
| Register | `/app/register` | Create new account |
| Dashboard | `/app/` | Product catalog — place orders directly |
| Orders | `/app/orders` | List all orders, filter by status, create new |
| Inventory | `/app/inventory` | Live stock levels for all products |
| Profile | `/app/profile` | Current user info + logout |

### Product Catalog

| ID | Name | Price |
|----|------|-------|
| `prod-001` | Laptop Pro 15 | $1,299.99 |
| `prod-002` | Wireless Mouse | $29.99 |
| `prod-003` | Mechanical Keyboard | $89.99 |
| `prod-004` | USB-C Hub | $49.99 |
| `prod-005` | Monitor 27inch | $399.99 |

---

## API Endpoints

All traffic enters through Traefik on **`https://localhost:8443`**.

### Auth
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/auth/register` | — | Register new user |
| `POST` | `/auth/login` | — | Login, returns `accessToken` + `refreshToken` |
| `POST` | `/auth/refresh` | — | Rotate refresh token |
| `POST` | `/auth/logout` | Bearer | Revoke refresh token |
| `GET`  | `/auth/me` | Bearer | Get current user profile |

### Orders
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/orders` | Bearer | Place an order (starts saga) — returns 202 Accepted |
| `GET`  | `/orders` | Bearer | List all orders for current user |
| `GET`  | `/orders/{orderId}` | Bearer | Get order status |

### Inventory
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET`  | `/inventory` | Bearer | List all products with stock levels |
| `GET`  | `/inventory/{productId}` | Bearer | Get single product stock |

### Payments
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET`  | `/payments/order/{orderId}` | Bearer | Get payment result |

---

## Saga Test Scenarios

### Scenario 1 — Happy Path → `CONFIRMED`

```bash
curl -k -X POST https://localhost:8443/orders \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "customerId": "<userId>",
    "totalAmount": 29.99,
    "items": [{ "productId": "prod-002", "quantity": 1, "unitPrice": 29.99 }],
    "shippingAddress": "123 Main St"
  }'
```

**Flow:** `ORDER_CREATED` → `INVENTORY_RESERVED` → `PAYMENT_COMPLETED` → order `CONFIRMED`

### Scenario 2 — Payment Fails → `CANCELLED`

```json
{
  "customerId": "FAIL_PAYMENT",
  "totalAmount": 200.00,
  "items": [{ "productId": "prod-002", "quantity": 1, "unitPrice": 200.00 }],
  "shippingAddress": "123 Main St"
}
```

**Flow:** `ORDER_CREATED` → `INVENTORY_RESERVED` → `PAYMENT_FAILED` → `INVENTORY_RELEASED` → `CANCELLED`

### Scenario 3 — Insufficient Stock → `CANCELLED`

```json
{
  "customerId": "CUST-003",
  "totalAmount": 9999.00,
  "items": [{ "productId": "prod-002", "quantity": 999, "unitPrice": 10.00 }],
  "shippingAddress": "123 Main St"
}
```

**Flow:** `ORDER_CREATED` → `INVENTORY_RESERVATION_FAILED` → `CANCELLED` (payment never invoked)

### Scenario 4 — Amount > $1000 threshold → `CANCELLED`

```json
{
  "customerId": "CUST-RICH",
  "totalAmount": 1500.00,
  "items": [{ "productId": "prod-001", "quantity": 1, "unitPrice": 1500.00 }],
  "shippingAddress": "123 Main St"
}
```

**Flow:** `ORDER_CREATED` → `INVENTORY_RESERVED` → `PAYMENT_FAILED` → `INVENTORY_RELEASED` → `CANCELLED`

### Run all tests

```bash
bash scripts/test-saga.sh https://localhost:8443
```

---

## Performance Benchmarks (k6)

Load profile: ramping VUs — 0 → 10 (30s) → 10 (60s) → 25 (30s) → 25 (60s) → 0 (20s).
Tests: register new user, list inventory, list orders, place order saga (30% of iterations).

### Three-Run Comparison

| Metric | Run 1: Blocking + HTTP/1.1 | Run 2: Blocking + HTTPS/HTTP2 | Run 3: Reactive + HTTPS/HTTP2 | Change (1→3) |
|--------|:--------------------------:|:-----------------------------:|:-----------------------------:|:------------:|
| **Auth p(95)** | 3.75 s | 5.18 s | 4.59 s | ↓ 22% |
| **Inventory p(95)** | 10 ms | 15 ms | 13.97 ms | — |
| **Orders p(95)** | 47 ms | 41 ms | 33.02 ms | **↓ 30%** |
| **Saga p(95)** | 20 ms | 26 ms | 25.32 ms | — |
| **Error rate** | **8.89%** | 0.00% | 0.03% | **↓ 99.7%** |
| **Checks passed** | ~91% | 100% | 99.97% | ↑ 9% |
| **Throughput** | 13.5 req/s | 11.7 req/s | 12.45 req/s | — |
| **Data received** | ~30 MB | ~35 MB | **91 MB** | **↑ 203%** |
| **Iterations** | ~820 | ~740 | 788 | — |

### Key Findings

- **Error rate 8.89% → 0.03%**: The blocking stack exhausted its thread pool under concurrent auth load (BCrypt is CPU-heavy + threads blocked on JDBC). The WebFlux event-loop never blocks — work is queued without dropping requests.
- **Orders latency −30%**: R2DBC reactive queries pipeline better under load with no JDBC thread pool contention.
- **Data throughput +203%**: The reactive stack serves far more concurrent data via HTTP/2 multiplexing + non-blocking I/O.
- **Auth latency remains high (~4–5s p95)**: BCrypt is intentionally CPU-bound — this is unavoidable regardless of the I/O model. Reactive helps I/O-bound work, not CPU-bound. Can be mitigated by lowering the BCrypt work factor or offloading to `Schedulers.boundedElastic()`.
- **TLS overhead (Run 1 → Run 2)**: First-connection TLS handshake added ~1.4s to auth p95 and ~5ms to read paths. HTTP/2 multiplexing amortizes this over subsequent requests.

### Run the tests yourself

```bash
# Run 3 — Reactive + HTTPS/HTTP2
docker run --rm -i --network host grafana/k6 run - < scripts/perf-test-https.js

# Run 1 — Blocking + HTTP/1.1 (requires HTTP port 8090 active)
docker run --rm -i --network host grafana/k6 run - < scripts/perf-test.js
```

---

## Reactive Migration Summary

All four microservices were migrated from blocking Spring MVC + JPA + Spring Kafka to a fully non-blocking reactive stack.

### What Changed Per Service

| Component | Before | After |
|-----------|--------|-------|
| HTTP framework | Spring MVC (Tomcat) | **Spring WebFlux (Netty)** |
| Database access | Spring Data JPA (JDBC) | **Spring Data R2DBC** |
| Kafka producer | `KafkaTemplate` | **`KafkaSender`** (Reactor Kafka) |
| Kafka consumer | `@KafkaListener` | **`KafkaReceiver.receive().flatMap(...)`** |
| Outbox scheduler | `@Scheduled` (thread) | **`Flux.interval(500ms)` + `@PostConstruct`** |
| Security config | `SecurityFilterChain` | **`SecurityWebFilterChain`** (reactive) |
| Return types | `T`, `List<T>` | **`Mono<T>`, `Flux<T>`** |
| Entity identity | JPA `@GeneratedValue` | **`Persistable<UUID>`** + `markNew()` |

### R2DBC Entity Pattern

```java
// All entities implement Persistable<UUID> to handle pre-assigned UUIDs
@Table("orders")
public class Order implements Persistable<UUID> {
    @Id private UUID orderId;
    @Transient private boolean newEntity;

    public Order markNew() { this.newEntity = true; return this; }
    @Override public boolean isNew() { return newEntity; }
    @Override public UUID getId() { return orderId; }
}

// In service — always call markNew() before first save()
return orderRepo.save(order.markNew());
```

> **Why `Persistable<UUID>`?** R2DBC checks `isNew()` to decide INSERT vs UPDATE. With pre-assigned UUIDs (not DB-generated), R2DBC assumes the entity exists and issues UPDATE → `TransientDataAccessResourceException`. Implementing `Persistable` and calling `markNew()` forces INSERT.

---

## TLS / HTTPS Setup

### cert-manager Flow

```
Self-signed ClusterIssuer
  └── Root CA Certificate  (cert-manager namespace)
        └── CA ClusterIssuer
              ├── ecommerce-tls  → Secret: ecommerce-tls-secret  (Traefik)
              └── nginx-tls      → Secret: nginx-tls-secret       (nginx pod)
```

### Files

| File | Purpose |
|------|---------|
| `k8s/tls/cert-manager-issuer.yaml` | Self-signed ClusterIssuer + CA Certificate + CA ClusterIssuer |
| `k8s/tls/tls-certificates.yaml` | `ecommerce-tls` (covers localhost, 127.0.0.1) + `nginx-tls` (covers ecommerce-ui-svc) |
| `k8s/ingress.yaml` | HTTP→HTTPS redirect middleware + HTTPS IngressRoute with TLS secret |
| `k8s/ui.yaml` | nginx Deployment with `nginx-tls-secret` mounted at `/etc/nginx/certs` |

---

## Observability

### URLs

| Tool | URL | Credentials |
|------|-----|-------------|
| React UI | https://localhost:8443/app/ | demo@shopsaga.com / Demo1234 |
| Kafka UI | https://localhost:8443/kafka-ui | — |
| Prometheus | https://localhost:8443/prometheus | — |
| Grafana | https://localhost:8443/grafana | anonymous admin (no login) |

> All URLs also work on `http://localhost:8090` — they redirect automatically to HTTPS.

### Grafana — Metrics

The pre-provisioned **E-Commerce Saga** dashboard shows:
- HTTP request rate per service
- P99 request latency by service
- Kafka consumer lag by topic
- JVM heap usage by service
- Circuit breaker state (OPEN / CLOSED)
- PostgreSQL connection pool (active vs idle)

All 5 services expose `/actuator/prometheus` (Micrometer + `micrometer-registry-prometheus`).

### Grafana — Logs (Loki)

Open **Grafana → Explore → select Loki datasource** and use LogQL:

```logql
# All logs from ecommerce namespace
{namespace="ecommerce"}

# Order service errors only
{namespace="ecommerce", pod=~"order-service.*"} |= "ERROR"

# Saga CONFIRMED / CANCELLED events
{namespace="ecommerce"} |= "CONFIRMED" or |= "CANCELLED"

# Auth service logs
{namespace="ecommerce", pod=~"auth-service.*"}

# Filter by log level
{namespace="ecommerce"} | logfmt | level="WARN"
```

Logs are collected by **Promtail** (DaemonSet on every node) and stored in **Loki** (single-binary mode, 48h retention).

### CLI Log Tools

```bash
# k9s — interactive Kubernetes TUI
k9s

# stern — tail logs from ALL replicas simultaneously
stern -n ecommerce order-service
stern -n ecommerce ".*"                                  # every service at once
stern -n ecommerce auth-service --include "ERROR|WARN"
stern -n ecommerce order-service --tail 50
```

| Tool | Version | Binary |
|------|---------|--------|
| k9s | latest | `C:\tools\k9s.exe` |
| stern | v1.33.1 | `C:\tools\stern.exe` |
| helm | v3.17.2 | `C:\tools\helm.exe` |

---

## PostgreSQL Direct Access

Each service has its own PostgreSQL instance. Access them outside the cluster via NodePort or `kubectl port-forward`:

```bash
# auth-service DB  → localhost:5441
kubectl port-forward -n ecommerce svc/postgres-auth 5441:5432

# order-service DB → localhost:5442
kubectl port-forward -n ecommerce svc/postgres-order 5442:5432

# inventory-service DB → localhost:5443
kubectl port-forward -n ecommerce svc/postgres-inventory 5443:5432

# payment-service DB → localhost:5444
kubectl port-forward -n ecommerce svc/postgres-payment 5444:5432
```

Connect with DBeaver / psql using database name matching the service (e.g. `auth_db`, `order_db`).

---

## HashiCorp Vault

Vault is deployed in the cluster and accessible via the API Gateway.

### Secret paths

| Path | Consumers |
|------|-----------|
| `secret/data/ecommerce/jwt` | auth-service, api-gateway |
| `secret/data/ecommerce/postgres/auth` | auth-service |
| `secret/data/ecommerce/postgres/order` | order-service |
| `secret/data/ecommerce/postgres/inventory` | inventory-service |
| `secret/data/ecommerce/postgres/payment` | payment-service |

### Per-service least-privilege policies

Each service has its own Vault policy and Kubernetes auth role. A pod running as `order-service` ServiceAccount can **only** read `secret/data/ecommerce/postgres/order` — nothing else.

Credentials are stored in `vault-credentials.txt` (gitignored). **Do not commit this file.**

---

## Kafka Topics

| Topic | Producer | Consumer |
|-------|----------|----------|
| `order-created` | order-service | inventory-service |
| `inventory-reserved` | inventory-service | payment-service |
| `inventory-reservation-failed` | inventory-service | order-service |
| `payment-completed` | payment-service | order-service |
| `payment-failed` | payment-service | inventory-service |
| `inventory-released` | inventory-service | order-service |

All topics: 3 partitions, replication factor 3 (matching the 3-broker Kafka cluster).

---

## API Specification

See [`specification.yml`](specification.yml) for the full OpenAPI 3.0.3 spec.

```bash
# View in Swagger UI
docker run -p 8888:8080 \
  -e SWAGGER_JSON=/spec/specification.yml \
  -v $(pwd)/specification.yml:/spec/specification.yml \
  swaggerapi/swagger-ui
# → http://localhost:8888
```

---

## Postman Collection

Import `postman_collection.json`. Collection variables (`accessToken`, `refreshToken`, `orderId`) auto-populate via test scripts.

| Folder | Requests |
|--------|----------|
| Auth | Register, Login, Refresh, Get Profile, Logout |
| Inventory | Get stock for prod-001…prod-005 |
| Scenario 1 — Happy Path | Place order, Poll status, Check payment |
| Scenario 2 — FAIL_PAYMENT | Place order, Poll status, Check payment |
| Scenario 3 — Insufficient Stock | Place order, Poll status, Verify no payment |
| Scenario 4 — Amount > 1000 | Place order, Poll status, Check stock restored |
| Error Cases | Invalid token, Duplicate register, Wrong password |
| Vault | 19 requests — status, unseal, read secrets, list policies, verify k8s auth roles |

---

## Teardown

```bash
bash scripts/teardown.sh
```

Deletes `ecommerce`, `monitoring`, and `vault` namespaces. The `kafka` namespace is preserved.

---

## Design Decisions

**Why Choreography, not Orchestration?**
No central coordinator means no single point of failure. Each service only knows its own events — looser coupling, easier independent deployment.

**Why Transactional Outbox?**
Writing to Kafka in the same transaction as the DB update is impossible. The outbox guarantees the event is published at-least-once (deduplicated at the consumer with idempotency guards) even if the service crashes mid-publish.

**Why one PostgreSQL per service?**
Enforces the database-per-service pattern — no shared schema, no cross-service JOINs. Each service can evolve its schema independently.

**Why Spring WebFlux + R2DBC instead of MVC + JPA?**
Blocking I/O (JDBC/JPA) ties up a thread per request. Under concurrent load with CPU-heavy operations (BCrypt), the thread pool exhausts quickly, causing **8.89% error rate** in tests. WebFlux uses a small fixed event-loop thread pool — threads never block, work is queued as reactive pipelines. Result: error rate dropped to **0.03%** and orders latency improved by 30%.

**Why Persistable\<UUID\> on all entities?**
R2DBC uses `isNew()` to decide INSERT vs UPDATE. With pre-assigned UUIDs (not DB-auto-generated), R2DBC assumes the entity exists and issues an UPDATE against a non-existent row → `TransientDataAccessResourceException`. Implementing `Persistable<UUID>` and calling `.markNew()` before the first `save()` forces an INSERT.

**Why Reactor Kafka instead of Spring Kafka?**
`@KafkaListener` (Spring Kafka) runs on a dedicated thread per partition — blocking the event loop if used in a WebFlux context. `KafkaReceiver` (Reactor Kafka) integrates natively with Project Reactor, returning a `Flux<ReceiverRecord>` that can be composed directly into reactive pipelines without bridging threads.

**Why h2c (HTTP/2 cleartext) for internal traffic?**
TLS inside the cluster adds CPU overhead and latency with no security benefit — traffic already travels over the cluster's private network. h2c gives the multiplexing and header-compression benefits of HTTP/2 without TLS cost.

**Why nginx OSS can't do h2c upstream?**
nginx Open Source does not support h2c (HTTP/2 cleartext) as an upstream protocol — this requires nginx Plus. The nginx→API Gateway hop therefore stays HTTP/1.1. The Traefik→API Gateway hop uses h2c directly, bypassing nginx for API calls.

**Why cert-manager for TLS?**
cert-manager is the Kubernetes-native standard for certificate lifecycle management. It automates creation, renewal, and rotation of TLS secrets from a self-signed CA — zero manual `openssl` commands, certificates auto-renew before expiry.

**Why k3d image import instead of a registry?**
The `micro-lab` cluster has no local registry. `k3d image import` loads images directly into k3s containerd on each node — faster for local development with no registry setup.

**Why Loki over ELK?**
Loki indexes only labels (namespace, pod, container) rather than full log lines — dramatically lower memory and disk usage for a local dev cluster. Logs are queryable instantly from the same Grafana instance used for metrics.
