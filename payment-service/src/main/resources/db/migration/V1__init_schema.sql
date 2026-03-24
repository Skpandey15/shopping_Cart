CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE payment_transactions (
    transaction_id  UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID            NOT NULL UNIQUE,
    reservation_id  UUID            NOT NULL,
    customer_id     VARCHAR(100)    NOT NULL,
    amount          DECIMAL(10, 2)  NOT NULL CHECK (amount > 0),
    status          VARCHAR(20)     NOT NULL CHECK (status IN ('SUCCESS','FAILED')),
    fail_reason     TEXT,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    version         BIGINT          NOT NULL DEFAULT 0
);

CREATE INDEX idx_payment_transactions_order_id    ON payment_transactions(order_id);
CREATE INDEX idx_payment_transactions_customer_id ON payment_transactions(customer_id);
CREATE INDEX idx_payment_transactions_status      ON payment_transactions(status);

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
