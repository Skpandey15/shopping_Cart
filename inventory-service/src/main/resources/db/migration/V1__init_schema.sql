CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE products (
    product_id    VARCHAR(100)  PRIMARY KEY,
    name          VARCHAR(200)  NOT NULL,
    available_qty INT           NOT NULL DEFAULT 0 CHECK (available_qty >= 0),
    reserved_qty  INT           NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    version       BIGINT        NOT NULL DEFAULT 0
);

CREATE TABLE reservations (
    reservation_id  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID        NOT NULL UNIQUE,
    status          VARCHAR(20) NOT NULL CHECK (status IN ('HELD','RELEASED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version         BIGINT      NOT NULL DEFAULT 0
);

CREATE INDEX idx_reservations_order_id ON reservations(order_id);

CREATE TABLE reservation_items (
    id              BIGSERIAL    PRIMARY KEY,
    reservation_id  UUID         NOT NULL REFERENCES reservations(reservation_id) ON DELETE CASCADE,
    product_id      VARCHAR(100) NOT NULL,
    quantity        INT          NOT NULL CHECK (quantity > 0)
);

CREATE INDEX idx_reservation_items_reservation_id ON reservation_items(reservation_id);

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
