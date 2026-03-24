INSERT INTO products (product_id, name, available_qty, reserved_qty)
VALUES
    ('prod-001', 'Laptop Pro 15',       50,  0),
    ('prod-002', 'Wireless Mouse',     100,  0),
    ('prod-003', 'Mechanical Keyboard', 75,  0),
    ('prod-004', 'USB-C Hub',           60,  0),
    ('prod-005', 'Monitor 27inch',      30,  0)
ON CONFLICT (product_id) DO NOTHING;
