import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const sql = name => readFileSync(new URL(name, import.meta.url), 'utf8')

// Одна очередь партий на товар для всех площадок. С начала дня доступны
// все поступления этого дня. При одинаковых датах порядок задаёт id.
function rebuildFifo(db) {
  db.exec('DELETE FROM fifo_allocations')
  const receipts = db.prepare('SELECT * FROM receipts ORDER BY date DESC, id DESC').all()
  const queues = Map.groupBy(receipts, r => r.product_id)
  const allocate = db.prepare('INSERT INTO fifo_allocations (sale_id, receipt_id, quantity) VALUES (?, ?, ?)')
  const sales = db.prepare(`
    SELECT s.*, p.name FROM sales s
    JOIN products p ON p.id = s.product_id
    ORDER BY s.date, s.id
  `).all()

  for (const sale of sales) {
    const lots = queues.get(sale.product_id) ?? []
    let needed = sale.quantity
    while (needed > 0) {
      const lot = lots.at(-1)
      if (!lot || lot.date > sale.date) {
        const date = sale.date.split('-').reverse().join('.')
        const error = new Error(`На ${date} для продажи №${sale.id} («${sale.name}») не хватает ${needed} шт.`)
        error.status = 409
        throw error
      }
      const quantity = Math.min(lot.quantity, needed)
      allocate.run(sale.id, lot.id, quantity)
      needed -= quantity
      lot.quantity -= quantity
      if (!lot.quantity) lots.pop()
    }
  }
}

function stockAt(db, products, to) {
  const lots = db.prepare(`
    WITH used AS (
      SELECT a.receipt_id, SUM(a.quantity) AS quantity
      FROM fifo_allocations a JOIN sales s ON s.id = a.sale_id
      WHERE s.date <= ?
      GROUP BY a.receipt_id
    )
    SELECT r.product_id, r.id, r.date, r.price, r.quantity - COALESCE(u.quantity, 0) AS quantity
    FROM receipts r LEFT JOIN used u ON u.receipt_id = r.id
    WHERE r.date <= ? AND r.quantity > COALESCE(u.quantity, 0)
    ORDER BY r.date, r.id
  `).all(to, to)

  const stock = new Map(products.map(({ id }) => [id, { productId: id, quantity: 0, cost: 0, lots: [] }]))
  for (const { product_id, ...lot } of lots) {
    const item = stock.get(product_id)
    item.quantity += lot.quantity
    item.cost += lot.quantity * lot.price
    item.lots.push(lot)
  }
  return [...stock.values()]
}

export function openLedger(path) {
  const db = new DatabaseSync(path)
  db.exec(sql('schema.sql'))
  const reportSales = db.prepare(sql('report.sql'))

  // Вставка задним числом может изменить распределение по всем следующим продажам.
  function update(write) {
    db.exec('BEGIN IMMEDIATE')
    try {
      write()
      rebuildFifo(db)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function reset() {
    update(() => db.exec(sql('seed.sql')))
  }

  if (!db.prepare('SELECT 1 FROM products LIMIT 1').get()) reset()

  function add({ type, productId, date, quantity, price, market, commission = 0, logistics = 0, ads = 0 }) {
    update(() => {
      if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(productId)) {
        throw Object.assign(new Error('Товар не найден'), { status: 400 })
      }
      if (type === 'receipt') {
        db.prepare('INSERT INTO receipts (date, product_id, quantity, price) VALUES (?, ?, ?, ?)')
          .run(date, productId, quantity, price)
        return
      }
      if (!db.prepare('SELECT 1 FROM listings WHERE product_id = ? AND market = ?').get(productId, market)) {
        throw Object.assign(new Error('Товар не привязан к этой площадке'), { status: 400 })
      }
      const sale = db.prepare('INSERT INTO sales (date, product_id, quantity, price, market) VALUES (?, ?, ?, ?, ?)')
        .run(date, productId, quantity, price, market)
      db.prepare('INSERT INTO expenses (sale_id, commission, logistics, ads) VALUES (?, ?, ?, ?)')
        .run(sale.lastInsertRowid, commission, logistics, ads)
    })
  }

  function report(from = '0001-01-01', to = '9999-12-31') {
    const products = db.prepare('SELECT * FROM products ORDER BY id').all()
    const range = db.prepare(`
      SELECT MIN(date) AS minDate, MAX(date) AS maxDate
      FROM (SELECT date FROM receipts UNION ALL SELECT date FROM sales)
    `).get()
    const receipts = db.prepare(`
      SELECT id, date, product_id AS productId, quantity, price
      FROM receipts WHERE date BETWEEN ? AND ? ORDER BY date, id
    `).all(from, to)
    const sales = reportSales.all(from, to).map(sale => ({ ...sale, lots: JSON.parse(sale.lots) }))
    return { products, receipts, sales, stock: stockAt(db, products, to), ...range }
  }

  return { add, report, reset, close: () => db.close() }
}
