PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE IF NOT EXISTS listings (
  market TEXT NOT NULL,
  external_id TEXT NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id),
  PRIMARY KEY (market, external_id),
  UNIQUE (market, product_id)
) STRICT;

-- Все суммы в копейках. Цена указана за единицу, расходы за всю продажу.
CREATE TABLE IF NOT EXISTS receipts (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price INTEGER NOT NULL CHECK (price >= 0)
) STRICT;

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  market TEXT NOT NULL,
  product_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price INTEGER NOT NULL CHECK (price >= 0),
  FOREIGN KEY (market, product_id) REFERENCES listings(market, product_id)
) STRICT;

CREATE TABLE IF NOT EXISTS expenses (
  sale_id INTEGER PRIMARY KEY REFERENCES sales(id) ON DELETE CASCADE,
  commission INTEGER NOT NULL CHECK (commission >= 0),
  logistics INTEGER NOT NULL CHECK (logistics >= 0),
  ads INTEGER NOT NULL CHECK (ads >= 0)
) STRICT;

CREATE TABLE IF NOT EXISTS fifo_allocations (
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  receipt_id INTEGER NOT NULL REFERENCES receipts(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (sale_id, receipt_id)
) STRICT;

CREATE INDEX IF NOT EXISTS sales_date ON sales(date);
CREATE INDEX IF NOT EXISTS receipts_date ON receipts(date);
