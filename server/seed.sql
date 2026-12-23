DELETE FROM sales;
DELETE FROM receipts;
DELETE FROM listings;
DELETE FROM products;

INSERT INTO products (id, name) VALUES (1, 'Товар А'), (2, 'Товар Б');

INSERT INTO listings (market, external_id, product_id) VALUES
  ('Ozon', 'OZ-A', 1), ('WB', '101', 1),
  ('Ozon', 'OZ-B', 2), ('WB', '102', 2);

INSERT INTO receipts (date, product_id, quantity, price) VALUES
  ('2026-12-01', 1, 1, 80000),
  ('2026-12-03', 1, 3, 100000),
  ('2026-12-04', 2, 5, 60000);

INSERT INTO sales (id, date, market, product_id, quantity, price) VALUES
  (1, '2026-12-05', 'Ozon', 1, 2, 150000),
  (2, '2026-12-06', 'WB',   1, 1, 150000),
  (3, '2026-12-07', 'Ozon', 2, 2, 120000);

INSERT INTO expenses (sale_id, commission, logistics, ads) VALUES
  (1, 30000, 10000, 15000),
  (2, 15000,  5000, 10000),
  (3, 24000, 12000,  8000);
