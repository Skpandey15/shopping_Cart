/**
 * k6 Performance Test — eCommerce (HTTPS / HTTP2)
 *
 * Compares performance over HTTPS+HTTP/2 vs the previous HTTP/1.1 baseline.
 *
 * Run:
 *   docker run --rm -i --network host grafana/k6 run - < scripts/perf-test-https.js
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// ── Custom metrics ─────────────────────────────────────────────────────────
const errorRate     = new Rate('error_rate');
const authDuration  = new Trend('auth_duration',      true);
const inventoryDur  = new Trend('inventory_duration', true);
const ordersDur     = new Trend('orders_duration',    true);
const sagaDur       = new Trend('saga_duration',      true);
const totalRequests = new Counter('total_requests');

// ── Load profile — same as HTTP/1.1 baseline for fair comparison ───────────
export const options = {
  scenarios: {
    load_test: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 10  },
        { duration: '60s', target: 10  },
        { duration: '30s', target: 25  },
        { duration: '60s', target: 25  },
        { duration: '20s', target: 0   },
      ],
    },
  },
  thresholds: {
    http_req_duration:  ['p(95)<2000', 'p(99)<5000'],
    http_req_failed:    ['rate<0.05'],
    error_rate:         ['rate<0.05'],
    auth_duration:      ['p(95)<1500'],
    inventory_duration: ['p(95)<500'],
    orders_duration:    ['p(95)<1000'],
    saga_duration:      ['p(95)<3000'],
  },
  // Accept self-signed TLS certificate
  insecureSkipTLSVerify: true,
};

const BASE = 'https://localhost:8443';

// ── Setup — register one user, get token ──────────────────────────────────
export function setup() {
  const ts = Date.now();
  const res = http.post(`${BASE}/auth/register`, JSON.stringify({
    username:  `setup_https_${ts}`,
    password:  'password123',
    fullName:  'HTTPS Setup User',
    email:     `setup_https_${ts}@test.com`,
  }), { headers: { 'Content-Type': 'application/json' }, insecureSkipTLSVerify: true });

  const body = JSON.parse(res.body);
  return { token: body.accessToken, userId: body.userId };
}

// ── Main VU loop ───────────────────────────────────────────────────────────
export default function (data) {
  const authHeaders = {
    'Content-Type':  'application/json',
    'Authorization': `Bearer ${data.token}`,
  };

  // 1. Auth — register a new user
  group('auth', () => {
    const ts = Date.now();
    const res = http.post(`${BASE}/auth/register`, JSON.stringify({
      username: `vu_${__VU}_${ts}`,
      password: 'password123',
      fullName: 'Load Test User',
      email:    `vu_${__VU}_${ts}@test.com`,
    }), { headers: { 'Content-Type': 'application/json' }, insecureSkipTLSVerify: true });

    authDuration.add(res.timings.duration);
    totalRequests.add(1);
    const ok = check(res, {
      'register: 200/201':       (r) => r.status === 200 || r.status === 201,
      'register: has token':     (r) => r.json('accessToken') !== null,
    });
    errorRate.add(!ok);
  });

  sleep(0.5);

  // 2. Inventory — list all products
  group('inventory', () => {
    const res = http.get(`${BASE}/inventory`, { headers: authHeaders, insecureSkipTLSVerify: true });
    inventoryDur.add(res.timings.duration);
    totalRequests.add(1);
    const ok = check(res, {
      'inventory: 200':     (r) => r.status === 200,
      'inventory: array':   (r) => Array.isArray(r.json()),
    });
    errorRate.add(!ok);
  });

  sleep(0.3);

  // 3. Orders list
  group('orders_list', () => {
    const res = http.get(`${BASE}/orders`, { headers: authHeaders, insecureSkipTLSVerify: true });
    ordersDur.add(res.timings.duration);
    totalRequests.add(1);
    const ok = check(res, { 'orders list: 200': (r) => r.status === 200 });
    errorRate.add(!ok);
  });

  sleep(0.3);

  // 4. Place order saga — 30% of iterations
  if (Math.random() < 0.3) {
    group('place_order_saga', () => {
      const res = http.post(`${BASE}/orders`, JSON.stringify({
        customerId:      data.userId,
        items:           [{ productId: 'prod-002', quantity: 1, unitPrice: 29.99 }],
        totalAmount:     29.99,
        shippingAddress: '123 HTTPS Test Street',
      }), { headers: authHeaders, insecureSkipTLSVerify: true });

      sagaDur.add(res.timings.duration);
      totalRequests.add(1);
      const ok = check(res, {
        'place order: 200/201/202': (r) => [200, 201, 202].includes(r.status),
        'place order: has orderId':  (r) => r.json('orderId') !== null,
      });
      errorRate.add(!ok);
    });
  }

  sleep(1);
}

export function teardown(data) {
  console.log(`\n✅ HTTPS Performance test complete — userId: ${data.userId}`);
}
