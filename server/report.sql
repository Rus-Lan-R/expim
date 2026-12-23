-- Сначала собираем себестоимость, чтобы не умножать расходы на число партий.
WITH sold AS (
  SELECT s.id, s.date, s.market, s.product_id AS productId, s.quantity, s.price,
         s.quantity * s.price AS revenue,
         SUM(a.quantity * r.price) AS cost,
         json_group_array(json_object(
           'id', r.id, 'date', r.date, 'quantity', a.quantity, 'price', r.price
         ) ORDER BY r.date, r.id) AS lots
  FROM sales s
  JOIN fifo_allocations a ON a.sale_id = s.id
  JOIN receipts r ON r.id = a.receipt_id
  WHERE s.date BETWEEN ? AND ?
  GROUP BY s.id
)
SELECT sold.*, e.commission, e.logistics, e.ads,
       revenue - cost - e.commission - e.logistics - e.ads AS profit
FROM sold
JOIN expenses e ON e.sale_id = sold.id
ORDER BY date, id;
