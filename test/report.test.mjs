import test from 'node:test'
import assert from 'node:assert/strict'
import { openLedger } from '../server/ledger.mjs'
import { breakdown, summary } from '../public/metrics.js'

function demo(t) {
  const ledger = openLedger(':memory:')
  t.after(() => ledger.close())
  return ledger
}

const start = '2026-12-01'
const end = '2026-12-07'

test('Одна продажа списывает две партии, расходы учитываются один раз', t => {
  const { sales, stock } = demo(t).report(start, end)
  assert.deepEqual(sales[0].lots.map(lot => [lot.quantity, lot.price]), [[1, 80000], [1, 100000]])
  assert.deepEqual(summary(sales), {
    quantity: 5, revenue: 690000, cost: 400000, expenses: 129000,
    profit: 161000, margin: 161000 / 690000,
  })
  assert.deepEqual(breakdown(sales, 'productId').map(p => p.profit), [85000, 76000])
  assert.deepEqual(breakdown(sales, 'market').map(p => p.profit), [141000, 20000])
  assert.deepEqual(stock.map(p => [p.productId, p.quantity, p.cost]), [[1, 1, 100000], [2, 3, 180000]])
})

test('Фильтр не обнуляет FIFO и не включает будущие продажи в остатки', t => {
  const ledger = demo(t)
  const day = '2026-12-06'
  const { receipts, sales, stock } = ledger.report(day, day)
  assert.equal(receipts.length, 0)
  assert.equal(sales.length, 1)
  assert.equal(sales[0].cost, 100000)
  assert.deepEqual(stock.map(p => p.quantity), [1, 5])

  ledger.add({ type: 'receipt', date: '2026-12-02', productId: 1, quantity: 2, price: 90025 })
  const updated = ledger.report(day, day)
  assert.equal(updated.sales[0].cost, 90025)
  assert.equal(updated.sales[0].profit, 29975)
  assert.equal(updated.stock[0].cost, 300000)
})

test('Продажа задним числом не должна лишить товара уже проведённую продажу', t => {
  const ledger = demo(t)
  const before = ledger.report(start, end)
  const sale = {
    type: 'sale', date: '2026-12-04', market: 'WB', productId: 1, quantity: 2,
    price: 99999, commission: 10000, logistics: 2000, ads: 0,
  }
  assert.throws(() => ledger.add({ ...sale, productId: 999 }), { status: 400 })
  assert.throws(() => ledger.add({ ...sale, market: 'Other' }), { status: 400 })
  assert.throws(() => ledger.add(sale), { status: 409 })
  assert.deepEqual(ledger.report(start, end), before)
  ledger.add({ ...sale, quantity: 1 })
  const { sales, stock } = ledger.report(start, end)
  assert.equal(stock[0].quantity, 0)
  assert.equal(sales[0].profit, 7999)
  assert.equal(sales[1].cost, 200000)
})
