export const fees = {
  commission: 'Комиссия',
  logistics: 'Логистика',
  ads: 'Реклама',
}

export function total(rows, field) {
  return rows.reduce((sum, row) => sum + row[field], 0)
}

export function summary(sales) {
  const revenue = total(sales, 'revenue')
  const profit = total(sales, 'profit')
  const expenses = Object.keys(fees).reduce((sum, key) => sum + total(sales, key), 0)
  return {
    quantity: total(sales, 'quantity'),
    revenue,
    cost: total(sales, 'cost'),
    expenses,
    profit,
    margin: revenue ? profit / revenue : null,
  }
}

export function breakdown(sales, field) {
  return Array.from(Map.groupBy(sales, sale => sale[field]), ([key, rows]) => ({
    key, rows, ...summary(rows),
  }))
}
