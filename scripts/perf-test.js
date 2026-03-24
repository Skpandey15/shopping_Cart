/**
 * k6 Performance Test — eCommerce Microservices
 *
 * Tests 4 scenarios:
 *  1. Auth      — POST /auth/register + /auth/login
 *  2. Inventory — GET  /inventory (list all products)
 *  3. Orders    — GET  /orders    (list user orders)
 *  4. Full saga — POST /orders    (place an order end-to-end)
 *
 * Run:
 *   docker run --rm -i --network host grafana/k6 run - < scripts/perf-test.js
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// ── Custom metrics ─────────────────────────────────────────────────────────
const errorRate      = new Rate('error_rate');
const authDuration   = new Trend('auth_duration',      true);
const inventoryDur   = new Trend('inventory_duration', true);
const ordersDur      = new Trend('orders_duration',    true);
const sagaDur        = new Trend('saga_duration',      true);
const totalRequests  = new Counter('total_requests');

// ── Load profile ───────────────────────────────────────────────────────────
export const options = {
  scenarios: {
    // Ramp up → sustain → ramp down
    load_test: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 10  },  // ramp up   to 10 VUs
        { duration: '60s', target: 10  },  // hold      at 10 VUs
        { duration: '30s', target: 25  },  // ramp up   to 25 VUs
        { duration: '60s', target: 25  },  // hold      at 25 VUs
        { duration: '20s', target: 0   },  // ramp down to 0
      ],
    },
  },
  thresholds: {
    // Overall HTTP
    http_req_duration:  ['p(95)<2000', 'p(99)<5000'],  // 95% under 2s, 99% under 5s
    http_req_failed:    ['rate<0.05'],                  // < 5% failures
    error_rate:         ['rate<0.05'],

    // Per-endpoint
    auth_duration:      ['p(95)<1500'],
    inventory_duration: ['p(95)<500'],
    orders_duration:    ['p(95)<1000'],
    saga_duration:      ['p(95)<3000'],
  },
};

const BASE = 'http://localhost:8090';

// ── Setup: create one shared user and get a long-lived token ───────────────
export function setup() {
  const payload = JSON.stringify({
    username:  `setup_user_${Date.now()}`,
    password:  'password123',
    fullName:  'Setup User',
    email:     `setup_${Date.now()}@test.com`,
  });
  const res = http.post(`${BASE}/auth/register`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });
  const body = JSON.parse(res.body);
  return {
    token:      body.accessToken,
    userId:     body.userId,
  };
}

// ── Main VU function ───────────────────────────────────────────────────────
export default function (data) {
  const authHeaders = {
    'Content-Type':  'application/json',
    'Authorization': `Bearer ${data.token}`,
  };

  // 1. Auth — register a new user per VU iteration
  group('auth', () => {
    const ts = Date.now();
    const payload = JSON.stringify({
      username: `user_${__VU}_${ts}`,
      password: 'password123',
      fullName: 'Load Test User',
      email:    `user_${__VU}_${ts}@test.com`,
    });
    const res = http.post(`${BASE}/auth/register`, payload, {
      headers: { 'Content-Type': 'application/json' },
      tags:    { endpoint: 'register' },
    });
    authDuration.add(res.timings.duration);
    totalRequests.add(1);
    const ok = check(res, {
      'register: status 200 or 201': (r) => r.status === 200 || r.status === 201,
      'register: has accessToken':   (r) => r.json('accessToken') !== null,
    });
    errorRate.add(!ok);
  });

  sleep(0.5);

  // 2. Inventory — list all products
  group('inventory', () => {
    const res = http.get(`${BASE}/inventory`, {
      headers: authHeaders,
      tags:    { endpoint: 'inventory_list' },
    });
    inventoryDur.add(res.timings.duration);
    totalRequests.add(1);
    const ok = check(res, {
      'inventory: status 200': (r) => r.status === 200,
      'inventory: is array':   (r) => Array.isArray(r.json()),
    });
    errorRate.add(!ok);
  });

  sleep(0.3);

  // 3. Orders — list user's orders
  group('orders_list', () => {
    const res = http.get(`${BASE}/orders`, {
      headers: authHeaders,
      tags:    { endpoint: 'orders_list' },
    });
    ordersDur.add(res.timings.duration);
    totalRequests.add(1);
    const ok = check(res, {
      'orders list: status 200': (r) => r.status === 200,
    });
    errorRate.add(!ok);
  });

  sleep(0.3);

  // 4. Full saga — place a new order (only 30% of iterations to avoid overloading inventory)
  if (Math.random() < 0.3) {
    group('place_order_saga', () => {
      const payload = JSON.stringify({
        customerId:      data.userId,
        items: [
          { productId: 'prod-002', quantity: 1, unitPrice: 29.99 },
        ],
        totalAmount:     29.99,
        shippingAddress: '123 Load Test Street',
      });
      const res = http.post(`${BASE}/orders`, payload, {
        headers: authHeaders,
        tags:    { endpoint: 'place_order' },
      });
      sagaDur.add(res.timings.duration);
      totalRequests.add(1);
      const ok = check(res, {
        'place order: status 200 or 201': (r) => r.status === 200 || r.status === 201,
        'place order: has orderId':        (r) => r.json('orderId') !== null,
      });
      errorRate.add(!ok);
    });
  }

  sleep(1);
}

// ── Teardown: print summary ────────────────────────────────────────────────
export function teardown(data) {
  console.log(`\n✅ Performance test complete`);
  console.log(`   Setup userId: ${data.userId}`);
}
