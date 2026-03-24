CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE orders (
    order_id        UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id     VARCHAR(100)    NOT NULL,
    status          VARCHAR(20)     NOT NULL CHECK (status IN ('PENDING','CONFIRMED','CANCELLED')),
    total_amount    DECIMAL(10, 2)  NOT NULL CHECK (total_amount > 0),
    transaction_id  VARCHAR(100),
    cancel_reason   TEXT,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    version         BIGINT          NOT NULL DEFAULT 0
);

CREATE TABLE order_items (
    id          BIGSERIAL       PRIMARY KEY,
    order_id    UUID            NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id  VARCHAR(100)    NOT NULL,
    quantity    INT             NOT NULL CHECK (quantity > 0),
    unit_price  DECIMAL(10, 2)  NOT NULL CHECK (unit_price >= 0)
);

CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_orders_customer_id   ON orders(customer_id);
CREATE INDEX idx_orders_status        ON orders(status);

CREATE TABLE outbox_events (
    event_id        UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_id    VARCHAR(100) NOT NULL,
    aggregate_type  VARCHAR(50)  NOT NULL,
    event_type      VARCHAR(100) NOT NULL,
    payload         TEXT         NOT NULL,
    status          VARCHAR(20)  NOT NULL CHECK (status IN ('PENDING','PUBLISHED','FAILED')) DEFAULT 'PENDING',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    published_at    TIMESTAMPTZ
);

CREATE INDEX idx_outbox_status_created ON outbox_events(status, created_at)
    WHERE status = 'PENDING';
